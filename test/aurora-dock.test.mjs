import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  DEFAULT_CONFIG,
  PLUGIN_VERSION,
  createAuroraDockServer,
  sanitizeConfig,
} from '../sidecars/aurora_dock/main.mjs';
import { formatShortModelName, parsePbMap } from '../sidecars/aurora_dock/model-reader.mjs';

const ROOT = resolve(import.meta.dirname, '..');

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
