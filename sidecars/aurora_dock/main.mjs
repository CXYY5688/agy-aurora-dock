#!/usr/bin/env node
// Sidecar HTTP Server & Auto-Injector for agy-aurora-dock v0.3.0.
// Zero external dependencies; uses Node.js built-ins only.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateOnTarget,
  injectIntoAllTargets,
  isPluginEnabledInHostConfig,
  listWorkbenchTargets,
  pushConfigToAllTargets,
  stripFromAllTargets,
} from './cdp-bridge.mjs';
import { readAllRecentModels, readModelsForConversations } from './model-reader.mjs';

export const PLUGIN_VERSION = '0.3.0';
const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, '..', '..');
const HOST_SCRIPT_PATH = join(__dirname, 'host-inject.js');
const STUDIO_HTML_PATH = join(__dirname, 'studio.html');

export const VALID_AURA_THEMES = new Set(['comet', 'siri', 'aurora', 'prism']);

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  dockEnabled: true,
  composerAuraEnabled: true,
  prismOrbEnabled: true,
  sidebarRunEnabled: true,
  feel: 'silky',
  auraTheme: 'comet',
  rainbowSpeed: 1.0,
  glowIntensity: 0.45,
});

export function sanitizeConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const feel = src.feel === 'snappy' || src.feel === 'bouncy' ? src.feel : 'silky';
  const auraTheme = VALID_AURA_THEMES.has(src.auraTheme) ? src.auraTheme : DEFAULT_CONFIG.auraTheme;
  let rainbowSpeed = Number(src.rainbowSpeed);
  if (!Number.isFinite(rainbowSpeed)) rainbowSpeed = DEFAULT_CONFIG.rainbowSpeed;
  rainbowSpeed = Math.min(2.5, Math.max(0.5, Number(rainbowSpeed.toFixed(2))));

  let glowIntensity = Number(src.glowIntensity);
  if (!Number.isFinite(glowIntensity)) glowIntensity = DEFAULT_CONFIG.glowIntensity;
  glowIntensity = Math.min(0.85, Math.max(0.15, Number(glowIntensity.toFixed(2))));

  return {
    enabled: src.enabled !== false,
    dockEnabled: src.dockEnabled !== false,
    composerAuraEnabled: src.composerAuraEnabled !== false,
    prismOrbEnabled: src.prismOrbEnabled !== false,
    sidebarRunEnabled: src.sidebarRunEnabled !== false,
    feel,
    auraTheme,
    rainbowSpeed,
    glowIntensity,
  };
}

export function resolveDataDir() {
  if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    return resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR);
  }
  return join(homedir(), '.gemini', 'antigravity', 'sidecar_data', 'agy-aurora-dock', 'aurora_dock', 'data');
}

function loadConfig(configPath) {
  try {
    if (!existsSync(configPath)) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF/, ''));
    return sanitizeConfig(parsed);
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfigAtomic(configPath, cfg) {
  mkdirSync(dirname(configPath), { recursive: true });
  const tmp = `${configPath}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
    renameSync(tmp, configPath);
  } catch (err) {
    try { rmSync(tmp, { force: true }); } catch {}
    throw err;
  }
}

function installEpipeGuard() {
  for (const stream of [process.stdout, process.stderr]) {
    stream?.on?.('error', (err) => {
      if (err?.code === 'EPIPE') return;
      throw err;
    });
  }
}

function safeTokenEquals(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Sidecar-Token');
}

function sendJson(req, res, statusCode, bodyObj) {
  setCorsHeaders(req, res);
  const json = JSON.stringify(bodyObj);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Body too large');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

export async function createAuroraDockServer(options = {}) {
  const envPort = parseInt(
    process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ||
      process.env.ANTIGRAVITY_SIDECAR_PORT ||
      process.env.PORT ||
      '',
    10,
  );
  const listenPort = options.port !== undefined ? Number(options.port) : Number.isFinite(envPort) ? envPort : 0;
  const authToken = String(
    options.token ??
      (process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ||
        process.env.ANTIGRAVITY_SIDECAR_AUTH_TOKEN ||
        process.env.ANTIGRAVITY_SIDECAR_WEB_TOKEN ||
        randomBytes(24).toString('hex')),
  ).trim();
  const dataDir = options.dataDir ? resolve(options.dataDir) : resolveDataDir();
  const configPath = join(dataDir, 'config.json');
  let config = loadConfig(configPath);
  let actualPort = listenPort;
  let closed = false;

  const isAuthorized = (req, urlObj) => {
    const headerToken = req.headers['x-sidecar-token'];
    const queryToken = urlObj.searchParams.get('token');
    return safeTokenEquals(headerToken, authToken) || safeTokenEquals(queryToken, authToken);
  };

  const getApiOrigin = () => `http://127.0.0.1:${actualPort}`;

  let mountInFlight = null;
  let pendingMountForce = false;

  async function runMountPass(force) {
    if (closed) return { skipped: true, reason: 'closed' };
    if (!isPluginEnabledInHostConfig(PLUGIN_ROOT)) return { skipped: true, reason: 'plugin_disabled' };
    if (!config.enabled && !force) return { skipped: true, reason: 'config_disabled' };
    const info = await listWorkbenchTargets();
    if (!info.reachable || !info.targets.length) return { reachable: info.reachable, targets: 0 };

    const recentModels = readAllRecentModels(25);
    const scriptSource = readFileSync(HOST_SCRIPT_PATH, 'utf8');
    const bootConfig = {
      config,
      apiOrigin: getApiOrigin(),
      token: authToken,
      sidecarVersion: PLUGIN_VERSION,
      initialModels: recentModels,
    };

    if (!force) {
      const check = await pushConfigToAllTargets(config, recentModels, {
        expectedVersion: PLUGIN_VERSION,
        requireApiOrigin: true,
      });
      const allStripped = check.reachable && check.totalTargets > 0 && check.statuses.every((s) => s.userStripped === true);
      if (allStripped) return { skipped: true, reason: 'user_stripped' };
      const allHandled = check.reachable && check.totalTargets > 0 && check.statuses.every((s) => s.userStripped || (s.mounted && !s.needsReinject));
      if (allHandled) return { reachable: true, updated: check.updated, mode: 'sync' };
    }
    return injectIntoAllTargets(scriptSource, bootConfig, { force });
  }

  async function ensureMountedOnWindows({ force = false } = {}) {
    if (mountInFlight) {
      if (force) pendingMountForce = true;
      return mountInFlight;
    }
    mountInFlight = (async () => {
      try {
        let res = await runMountPass(force);
        if (pendingMountForce && !closed) {
          pendingMountForce = false;
          res = await runMountPass(true);
        }
        return res;
      } finally {
        mountInFlight = null;
      }
    })();
    return mountInFlight;
  }

  const server = createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = reqUrl.pathname;

      if (req.method === 'OPTIONS') {
        setCorsHeaders(req, res);
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method === 'GET' && pathname === '/api/healthz') {
        sendJson(req, res, 200, { ok: true, plugin: 'agy-aurora-dock', version: PLUGIN_VERSION, port: actualPort });
        return;
      }

      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        let html = readFileSync(STUDIO_HTML_PATH, 'utf8');
        const bootJson = JSON.stringify({ token: authToken, apiOrigin: getApiOrigin() }).replace(/[\u2028\u2029<]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
        html = html.replace('</head>', `<script>window.__SIDECAR_BOOT__=${bootJson};</script></head>`);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(html);
        return;
      }

      if (!isAuthorized(req, reqUrl)) {
        sendJson(req, res, 401, { ok: false, error: 'Unauthorized' });
        return;
      }

      if (req.method === 'GET' && pathname === '/host/inject.js') {
        setCorsHeaders(req, res);
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(readFileSync(HOST_SCRIPT_PATH, 'utf8'));
        return;
      }

      if (req.method === 'GET' && pathname === '/api/config') {
        const cdp = options.skipCdpProbe ? { reachable: false, port: null, targets: [] } : await listWorkbenchTargets();
        const targetsWithMount = await Promise.all(
          cdp.targets.map(async (t) => {
            let status = null;
            try {
              status = await evaluateOnTarget(
                t.webSocketDebuggerUrl,
                'window.__agyAuroraDock && typeof window.__agyAuroraDock.status === "function" ? window.__agyAuroraDock.status() : null',
                { timeoutMs: 450 },
              );
            } catch {
              status = null;
            }
            return {
              id: t.id,
              title: t.title,
              mounted: Boolean(status?.mounted),
              version: status?.buildVersion || status?.version || null,
              pillPresent: Boolean(status?.pillPresent),
              runningRows: Number(status?.runningRows || 0),
              stopOrbs: Number(status?.stopOrbs || 0),
            };
          }),
        );
        sendJson(req, res, 200, {
          ok: true,
          version: PLUGIN_VERSION,
          config,
          cdp: {
            reachable: cdp.reachable,
            port: cdp.port,
            targets: targetsWithMount,
          },
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/config') {
        const body = await readJsonBody(req);
        config = sanitizeConfig({ ...config, ...(body || {}) });
        saveConfigAtomic(configPath, config);
        if (!options.skipCdpProbe) {
          if (config.enabled) {
            void ensureMountedOnWindows().catch(() => {});
          } else {
            void pushConfigToAllTargets(config, {}).catch(() => {});
          }
        }
        sendJson(req, res, 200, { ok: true, config });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/models') {
        const idsParam = String(reqUrl.searchParams.get('ids') || '').trim();
        const models = idsParam
          ? readModelsForConversations(idsParam.split(',').map((s) => s.trim()).filter(Boolean))
          : readAllRecentModels(20);
        sendJson(req, res, 200, { ok: true, models });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/inject') {
        config = sanitizeConfig({ ...config, enabled: true });
        saveConfigAtomic(configPath, config);
        const result = await ensureMountedOnWindows({ force: true });
        sendJson(req, res, 200, { ok: true, result });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/strip') {
        config = sanitizeConfig({ ...config, enabled: false });
        saveConfigAtomic(configPath, config);
        const result = await stripFromAllTargets();
        sendJson(req, res, 200, { ok: true, result });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/reset') {
        config = sanitizeConfig({ ...DEFAULT_CONFIG });
        saveConfigAtomic(configPath, config);
        if (!options.skipCdpProbe) {
          void ensureMountedOnWindows().catch(() => {});
        }
        sendJson(req, res, 200, { ok: true, config });
        return;
      }

      sendJson(req, res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      sendJson(req, res, 500, { ok: false, error: err?.message || String(err) });
    }
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(listenPort, '127.0.0.1', () => {
      const addr = server.address();
      actualPort = typeof addr === 'object' && addr ? addr.port : listenPort;
      resolveListen();
    });
  });

  let settleTimer = null;
  let watchTimer = null;
  if (options.autoInject !== false) {
    settleTimer = setTimeout(() => {
      void ensureMountedOnWindows().catch(() => {});
    }, 1200);
    settleTimer.unref?.();

    watchTimer = setInterval(() => {
      if (closed) return;
      void ensureMountedOnWindows().catch(() => {});
    }, 5000);
    watchTimer.unref?.();
  }

  async function close() {
    if (closed) return;
    closed = true;
    if (settleTimer) clearTimeout(settleTimer);
    if (watchTimer) clearInterval(watchTimer);
    await new Promise((resClose) => server.close(() => resClose()));
  }

  return {
    port: actualPort,
    origin: getApiOrigin(),
    token: authToken,
    dataDir,
    close,
    ensureMountedOnWindows,
  };
}

function isMainEntry() {
  try {
    return Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainEntry()) {
  installEpipeGuard();
  const instance = await createAuroraDockServer();
  console.log(`[aurora_dock] listening on ${instance.origin} (pid=${process.pid})`);

  const initialPpid = Number(process.ppid);
  let parentWatch = null;
  if (Number.isInteger(initialPpid) && initialPpid > 1 && isPidAlive(initialPpid) && process.env.ANTIGRAVITY_SIDECAR_WEB_PORT) {
    parentWatch = setInterval(() => {
      if (process.ppid !== initialPpid || !isPidAlive(initialPpid)) {
        void instance.close().finally(() => process.exit(0));
      }
    }, 5000);
    parentWatch.unref?.();
  }

  const shutdown = () => {
    if (parentWatch) clearInterval(parentWatch);
    void instance.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
