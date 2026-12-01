// Passive Zero-Enable Ephemeral CDP bridge for agy-aurora-dock.
// Never touches app.asar or ~/.gemini/config/config.json; connects over loopback,
// evaluates host script or cleanup, and closes the WebSocket immediately.

import { existsSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const DEFAULT_DEBUG_PORT = 9339;
export const PLUGIN_ID = 'agy-aurora-dock';

// Ensure loopback CDP sockets bypass system HTTP_PROXY
for (const key of ['NO_PROXY', 'no_proxy']) {
  const cur = String(process.env[key] || '').trim();
  const needed = ['127.0.0.1', 'localhost', '::1', '[::1]'];
  const parts = cur ? cur.split(',').map((s) => s.trim()).filter(Boolean) : [];
  for (const host of needed) {
    if (!parts.includes(host)) parts.push(host);
  }
  process.env[key] = parts.join(',');
}

export function isPluginEnabledInHostConfig(pluginRoot = '') {
  const fp = join(
    process.env.ANTIGRAVITY_CONFIG_DIR
      ? resolve(process.env.ANTIGRAVITY_CONFIG_DIR)
      : join(homedir(), '.gemini', 'config'),
    'config.json',
  );
  try {
    if (pluginRoot) {
      const mf = join(resolve(pluginRoot), 'plugin.json');
      if (existsSync(mf)) {
        const parsed = JSON.parse(readFileSync(mf, 'utf8').replace(/^\uFEFF/, ''));
        if (parsed?.disabled === true) return false;
      }
    }
    if (!existsSync(fp)) return true;
    const raw = JSON.parse(readFileSync(fp, 'utf8').replace(/^\uFEFF/, ''));
    if (raw?.plugins?.[PLUGIN_ID]?.enabled === false) return false;
    if (raw?.sidecars?.[`${PLUGIN_ID}/aurora_dock`]?.enabled === false) return false;
    return true;
  } catch {
    return true;
  }
}

export function readDevToolsActivePort() {
  let dir;
  if (process.platform === 'darwin') {
    dir = join(homedir(), 'Library', 'Application Support', 'Antigravity');
  } else if (process.platform === 'win32') {
    const roaming = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    dir = join(roaming, 'Antigravity');
  } else {
    dir = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'Antigravity');
  }
  const file = join(dir, 'DevToolsActivePort');
  try {
    if (!existsSync(file)) return null;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    const port = Number(lines[0]);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
    return { port, browserPath: (lines[1] || '').trim(), file };
  } catch {
    return null;
  }
}

function httpGetJson(port, path, timeoutMs = 1500) {
  return new Promise((resolvePromise, rejectPromise) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path, method: 'GET', timeout: timeoutMs },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 400) {
            rejectPromise(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolvePromise(JSON.parse(data));
          } catch (err) {
            rejectPromise(err);
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', rejectPromise);
    req.end();
  });
}

export async function findCdpPort() {
  const candidates = [];
  const active = readDevToolsActivePort();
  if (active?.port) candidates.push(active.port);
  if (!candidates.includes(DEFAULT_DEBUG_PORT)) candidates.push(DEFAULT_DEBUG_PORT);

  for (const port of candidates) {
    try {
      const version = await httpGetJson(port, '/json/version', 900);
      if (version && (version.Browser || version.webSocketDebuggerUrl)) {
        return { port, browser: version.Browser || '' };
      }
    } catch {
      /* try next port */
    }
  }
  return null;
}

export function isWorkbenchTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const rawUrl = String(target.url || '');
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(rawUrl)) return false;
  try {
    const u = new URL(rawUrl);
    if (/sidecar|sandbox|devtools/i.test(u.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function listWorkbenchTargets() {
  const found = await findCdpPort();
  if (!found) return { reachable: false, port: null, browser: '', targets: [] };
  try {
    const list = await httpGetJson(found.port, '/json/list', 1500);
    const targets = Array.isArray(list) ? list.filter(isWorkbenchTarget) : [];
    return { reachable: true, port: found.port, browser: found.browser, targets };
  } catch {
    return { reachable: false, port: found.port, browser: found.browser, targets: [] };
  }
}

export async function evaluateOnTarget(wsUrl, expression, { awaitPromise = false, timeoutMs = 4000 } = {}) {
  const ws = new WebSocket(wsUrl);
  return new Promise((resolvePromise, rejectPromise) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws.close(); } catch {}
      rejectPromise(new Error('CDP evaluate timeout'));
    }, timeoutMs);

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      if (err) rejectPromise(err);
      else resolvePromise(val);
    };

    const reqId = Math.floor(Math.random() * 1e7) + 1;
    ws.addEventListener('open', () => {
      try {
        ws.send(
          JSON.stringify({
            id: reqId,
            method: 'Runtime.evaluate',
            params: {
              expression,
              returnByValue: true,
              awaitPromise: Boolean(awaitPromise),
            },
          }),
        );
      } catch (err) {
        finish(err);
      }
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || ''));
        if (msg.id !== reqId) return;
        if (msg.error) {
          finish(new Error(msg.error.message || 'CDP error'));
          return;
        }
        if (msg.result?.exceptionDetails) {
          const ex = msg.result.exceptionDetails;
          finish(new Error(ex.exception?.description || ex.text || 'Runtime exception'));
          return;
        }
        finish(null, msg.result?.result?.value);
      } catch (err) {
        finish(err);
      }
    });

    ws.addEventListener('error', (ev) => {
      finish(new Error(ev?.message || 'CDP WebSocket error'));
    });
  });
}

function buildSafeBootPrelude(bootConfig) {
  const json = JSON.stringify(bootConfig || {}).replace(/[\u2028\u2029<]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `window.__AGY_AURORA_DOCK_BOOT__ = ${json};\n`;
}

export async function injectIntoAllTargets(scriptSource, bootConfig = {}, { force = false } = {}) {
  const info = await listWorkbenchTargets();
  if (!info.reachable) {
    return { reachable: false, injectedCount: 0, totalTargets: 0, results: [] };
  }
  const mergedBoot = { ...(bootConfig || {}), force: Boolean(force) };
  const fullExpr = `${buildSafeBootPrelude(mergedBoot)}${scriptSource}`;
  const results = [];
  for (const t of info.targets) {
    try {
      const res = await evaluateOnTarget(t.webSocketDebuggerUrl, fullExpr, { timeoutMs: 4500 });
      results.push({ id: t.id, title: t.title, ok: true, res });
    } catch (err) {
      results.push({ id: t.id, title: t.title, ok: false, error: err?.message || String(err) });
    }
  }
  return {
    reachable: true,
    port: info.port,
    browser: info.browser,
    injectedCount: results.filter((r) => r.ok && r.res?.installed !== false).length,
    totalTargets: info.targets.length,
    results,
  };
}

export async function pushConfigToAllTargets(
  config,
  initialModels = {},
  { expectedVersion = '', requireApiOrigin = false } = {},
) {
  const info = await listWorkbenchTargets();
  if (!info.reachable) return { reachable: false, updated: 0, totalTargets: 0, statuses: [] };
  const payload = JSON.stringify(config || {}).replace(/[\u2028\u2029<]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const modelsPayload = JSON.stringify(initialModels || {}).replace(/[\u2028\u2029<]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const verPayload = JSON.stringify(String(expectedVersion || ''));
  const reqOriginBool = requireApiOrigin ? 'true' : 'false';
  const expr = `(() => {
    var api = window.__agyAuroraDock;
    if (!api) {
      if (window.__agyAuroraDockStripped === true) {
        return { mounted: false, needsReinject: false, userStripped: true };
      }
      return { mounted: false, needsReinject: true };
    }
    var st = typeof api.status === 'function' ? api.status() : null;
    var expectedVer = ${verPayload};
    var needsOrigin = ${reqOriginBool};
    var actualVer = (st && (st.buildVersion || st.shaderVersion || st.version)) || '';
    var isOlderSemver = function (a, b) {
      var pa = String(a || '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
      var pb = String(b || '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
      for (var i = 0; i < 3; i++) {
        var va = pa[i] || 0;
        var vb = pb[i] || 0;
        if (va < vb) return true;
        if (va > vb) return false;
      }
      return false;
    };
    if ((expectedVer && (!actualVer || isOlderSemver(actualVer, expectedVer))) || (needsOrigin && (!st || !st.hasApiOrigin))) {
      return { mounted: true, needsReinject: true, status: st };
    }
    if (typeof api.updateModels === 'function') api.updateModels(${modelsPayload});
    if (typeof api.applyConfig === 'function') api.applyConfig(${payload});
    return { mounted: true, needsReinject: false, status: typeof api.status === 'function' ? api.status() : st };
  })()`;
  let updated = 0;
  let statuses = [];
  for (const t of info.targets) {
    try {
      const r = await evaluateOnTarget(t.webSocketDebuggerUrl, expr, { timeoutMs: 2500 });
      if (r?.mounted && !r?.needsReinject) updated++;
      statuses.push({ id: t.id, title: t.title, ...r });
    } catch (err) {
      statuses.push({ id: t.id, title: t.title, mounted: false, needsReinject: true, error: err?.message });
    }
  }
  return { reachable: true, port: info.port, updated, totalTargets: info.targets.length, statuses };
}

export async function stripFromAllTargets() {
  const info = await listWorkbenchTargets();
  if (!info.reachable) return { reachable: false, stripped: 0 };
  const expr = `(() => {
    window.__agyAuroraDockStripped = true;
    if (window.__agyAuroraDock && typeof window.__agyAuroraDock.destroy === 'function') {
      window.__agyAuroraDock.destroy({ reason: 'cli-strip' });
      return true;
    }
    return false;
  })()`;
  let stripped = 0;
  for (const t of info.targets) {
    try {
      const ok = await evaluateOnTarget(t.webSocketDebuggerUrl, expr, { timeoutMs: 2500 });
      if (ok) stripped++;
    } catch {
      /* ignore */
    }
  }
  return { reachable: true, port: info.port, stripped, totalTargets: info.targets.length };
}
