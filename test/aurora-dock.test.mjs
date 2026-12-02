import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {
  DEFAULT_CONFIG,
  PLUGIN_VERSION,
  createAuroraDockServer,
  sanitizeConfig,
} from '../sidecars/aurora_dock/main.mjs';
import { formatShortModelName, parsePbMap } from '../sidecars/aurora_dock/model-reader.mjs';

const ROOT = resolve(import.meta.dirname, '..');

function createMockHostEnv({ cid = 'conv-1', ariaLabel = '' } = {}) {
  const store = new Map();
  const makeEl = (tag = 'div', attrs = {}) => {
    const attrMap = new Map(Object.entries(attrs));
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      style: { setProperty() {}, removeProperty() {}, cssText: '' },
      dataset: {},
      children,
      parentNode: null,
      textContent: '',
      innerHTML: '',
      className: '',
      getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
      setAttribute: (k, v) => { attrMap.set(k, String(v)); },
      hasAttribute: (k) => attrMap.has(k),
      removeAttribute: (k) => { attrMap.delete(k); },
      appendChild: (child) => { child.parentNode = el; children.push(child); return child; },
      removeChild: (child) => {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      querySelector: (sel) => {
        if (sel === '.agy-ad-model-badge') return children.find((c) => c.className === 'agy-ad-model-badge') || null;
        if (sel === '.agy-ad-model-text') return el._txtEl || null;
        if (sel === '.agy-row-status') return statusWrap;
        if (sel === '.flex.flex-col.items-start') return titleCol;
        if (sel === '[data-testid="status-loading-spinner"]') return spinnerEl;
        if (sel === '[data-testid="input-cancel-button"]') return cancelBtn;
        return null;
      },
      querySelectorAll: () => [],
      closest: () => null,
      getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 30 }),
      addEventListener() {},
      removeEventListener() {},
    };
    return el;
  };

  let isRunning = true;
  const spinnerEl = makeEl('span', { 'data-testid': 'status-loading-spinner' });
  const cancelBtn = makeEl('button', { 'data-testid': 'input-cancel-button' });
  const statusWrap = makeEl('div', { class: 'agy-row-status' });
  const titleCol = makeEl('div', { class: 'flex flex-col items-start' });
  const sidebarRow = makeEl('div', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': cid });
  sidebarRow.appendChild(titleCol);
  sidebarRow.appendChild(statusWrap);
  const origAppend = titleCol.appendChild.bind(titleCol);
  titleCol.appendChild = (child) => {
    if (child.className === 'agy-ad-model-badge') {
      const txtEl = makeEl('span', { class: 'agy-ad-model-text' });
      child._txtEl = txtEl;
    }
    return origAppend(child);
  };
  const origRowQuery = sidebarRow.querySelector.bind(sidebarRow);
  sidebarRow.querySelector = (sel) => {
    if (sel === '[data-testid="status-loading-spinner"]') return isRunning ? spinnerEl : null;
    return origRowQuery(sel);
  };

  const convView = makeEl('div', { 'data-testid': 'conversation-view', 'data-cascade-id': cid });
  const trig = makeEl('button', { 'data-testid': 'model-selector-trigger', 'aria-label': ariaLabel });
  const head = makeEl('head');
  const rootEl = makeEl('html');
  const docElMap = new Map();

  const doc = {
    documentElement: rootEl,
    head,
    body: makeEl('body'),
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => docElMap.get(id) || null,
    addEventListener() {},
    removeEventListener() {},
    querySelector: (sel) => {
      if (sel === '[data-testid="model-selector-trigger"]') return trig;
      if (sel === '[data-testid="conversation-view"][data-cascade-id]') return convView;
      if (sel === '[data-testid="input-cancel-button"]') return isRunning ? cancelBtn : null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes('conversation-row-sidebar')) return [sidebarRow];
      if (sel.includes('conversation-view')) return [convView];
      return [];
    },
  };

  const win = {
    document: doc,
    location: { pathname: `/c/${cid}` },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
    },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    performance: { now: () => Date.now() },
    getComputedStyle: () => ({ position: 'static', opacity: '1', pointerEvents: 'auto', display: 'block', visibility: 'visible' }),
    addEventListener() {},
    removeEventListener() {},
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  win.window = win;
  return { win, trig, titleCol, setRunning: (v) => { isRunning = Boolean(v); } };
}

test('manifest, agy-market.json, and version constants stay aligned', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'plugin.json'), 'utf8'));
  const market = JSON.parse(readFileSync(join(ROOT, 'agy-market.json'), 'utf8'));
  const hostJs = readFileSync(join(ROOT, 'sidecars', 'aurora_dock', 'host-inject.js'), 'utf8');

  assert.equal(manifest.name, 'agy-aurora-dock');
  assert.equal(manifest.version, PLUGIN_VERSION);
  assert.match(hostJs, new RegExp(`var VERSION = '${PLUGIN_VERSION.replace(/\./g, '\\.')}';`));
  assert.equal(market.schemaVersion, 1);
  assert.equal(market.pluginRoot, '.');
  assert.ok(Array.isArray(market.categories) && market.categories.includes('ui-themes'));
  assert.equal(lstatSync(join(ROOT, 'plugin.json')).isSymbolicLink(), false);
  assert.ok(existsSync(join(ROOT, 'LICENSE')));
  assert.ok(existsSync(join(ROOT, 'README.md')));
  assert.ok(existsSync(join(ROOT, 'README.en.md')));
});

test('host-inject.js parses cleanly with node --check', () => {
  execFileSync(process.execPath, ['--check', join(ROOT, 'sidecars', 'aurora_dock', 'host-inject.js')]);
});

test('host-inject.js preserves decimal model names and prevents stale SQLite overwrite', () => {
  const hostJs = readFileSync(join(ROOT, 'sidecars', 'aurora_dock', 'host-inject.js'), 'utf8');
  const cid = 'a891759d-8031-4ad7-915a-730173402390';
  const env = createMockHostEnv({
    cid,
    ariaLabel: '选择模型，当前：Claude Sonnet 5.5 Medium. Applies to /btw and messages sent after this turn',
  });

  // Boot with stale SQLite turnIdx=101 (Gemini 4 Neon) while foreground already switched to Claude Sonnet 5.5
  env.win.__AGY_AURORA_DOCK_BOOT__ = {
    config: DEFAULT_CONFIG,
    initialModels: {
      [cid]: { rawModel: 'Gemini 4 Neon (High)', model: 'Gemini 4 Neon (High)', turnIdx: 101 },
    },
  };

  vm.runInNewContext(hostJs, env.win);
  const api = env.win.__agyAuroraDock;
  assert.ok(api, 'expected __agyAuroraDock to mount');

  const badge = env.titleCol.querySelector('.agy-ad-model-badge');
  assert.ok(badge, 'expected model badge to be rendered');
  // 1. Must show full dotted model name without truncating at ".5"
  assert.equal(badge.dataset.adModel, 'Claude Sonnet 5.5 (Medium)');

  // 2. Stale SQLite poll with turnIdx <= 101 must NOT overwrite foreground selection
  api.updateModels({
    [cid]: { rawModel: 'Gemini 4 Neon (High)', model: 'Gemini 4 Neon (High)', turnIdx: 101 },
  });
  assert.equal(badge.dataset.adModel, 'Claude Sonnet 5.5 (Medium)');

  // 3. New turn written to SQLite (turnIdx=102 > 101) SHOULD update the badge
  api.updateModels({
    [cid]: { rawModel: 'Claude Sonnet 5.5 (Medium)', model: 'Claude Sonnet 5.5 (Medium)', turnIdx: 102 },
  });
  assert.equal(badge.dataset.adModel, 'Claude Sonnet 5.5 (Medium)');

  // 4. Mid-turn selector change holds current turn's confirmed SQLite model; once idle & next turn starts, Gemini 3.1 Pro (High) applies without truncating at ".1"
  env.trig.setAttribute('aria-label', 'Current: Gemini 3.1 Pro High. Applies to /btw');
  api.applyConfig(DEFAULT_CONFIG);
  assert.equal(badge.dataset.adModel, 'Claude Sonnet 5.5 (Medium)');

  env.setRunning(false);
  api.applyConfig(DEFAULT_CONFIG);
  env.setRunning(true);
  api.applyConfig(DEFAULT_CONFIG);
  const nextBadge = env.titleCol.querySelector('.agy-ad-model-badge');
  assert.ok(nextBadge);
  assert.equal(nextBadge.dataset.adModel, 'Gemini 3.1 Pro (High)');

  api.destroy();
});

test('sanitizeConfig clamps speed/glow and validates themes and feels', () => {
  assert.deepEqual(sanitizeConfig({}), DEFAULT_CONFIG);
  const custom = sanitizeConfig({
    enabled: false,
    feel: 'bouncy',
    auraTheme: 'prism',
    rainbowSpeed: 99,
    glowIntensity: 0.01,
  });
  assert.equal(custom.enabled, false);
  assert.equal(custom.feel, 'bouncy');
  assert.equal(custom.auraTheme, 'prism');
  assert.equal(custom.rainbowSpeed, 2.5);
  assert.equal(custom.glowIntensity, 0.15);

  const invalid = sanitizeConfig({ feel: 'unknown', auraTheme: 'bad', rainbowSpeed: 'nan' });
  assert.equal(invalid.feel, 'silky');
  assert.equal(invalid.auraTheme, 'comet');
  assert.equal(invalid.rainbowSpeed, 1.0);
});

test('parsePbMap and formatShortModelName handle protobuf fields and slugs', () => {
  const payload = Buffer.from('gemini-4-hydrogen');
  const pb = Buffer.concat([Buffer.from([0x0a, payload.length]), payload]);
  const map = parsePbMap(pb);
  assert.equal(Buffer.from(map.get(1)[0]).toString('utf8'), 'gemini-4-hydrogen');

  assert.equal(formatShortModelName('Orchestrator Gemini 3.1 Pro (High)'), 'Gemini 3.1 Pro (High)');
  assert.equal(formatShortModelName('models/gemini-2.5-flash'), 'Gemini 2.5 Flash');
  assert.equal(formatShortModelName('gemini-4-hydrogen'), 'Gemini 4 Hydrogen');
});

test('createAuroraDockServer enforces auth and handles config/reset lifecycle', async () => {
  const tmpData = mkdtempSync(join(tmpdir(), 'aurora-dock-test-'));
  const srv = await createAuroraDockServer({
    port: 0,
    token: 'test-secret-token',
    dataDir: tmpData,
    autoInject: false,
    skipCdpProbe: true,
  });
  try {
    const hz = await fetch(`${srv.origin}/api/healthz`).then((r) => r.json());
    assert.equal(hz.ok, true);
    assert.equal(hz.version, PLUGIN_VERSION);

    const unauth = await fetch(`${srv.origin}/api/config`);
    assert.equal(unauth.status, 401);

    const headers = { 'X-Sidecar-Token': 'test-secret-token', 'Content-Type': 'application/json' };
    const updated = await fetch(`${srv.origin}/api/config`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ auraTheme: 'aurora', feel: 'bouncy', rainbowSpeed: 1.8 }),
    }).then((r) => r.json());
    assert.equal(updated.ok, true);
    assert.equal(updated.config.auraTheme, 'aurora');
    assert.equal(updated.config.feel, 'bouncy');
    assert.equal(updated.config.rainbowSpeed, 1.8);

    const reset = await fetch(`${srv.origin}/api/reset`, {
      method: 'POST',
      headers,
      body: '{}',
    }).then((r) => r.json());
    assert.equal(reset.ok, true);
    assert.deepEqual(reset.config, DEFAULT_CONFIG);
  } finally {
    await srv.close();
    rmSync(tmpData, { recursive: true, force: true });
  }
});
