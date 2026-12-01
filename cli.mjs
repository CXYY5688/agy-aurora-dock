#!/usr/bin/env node
// Safe CLI for agy-aurora-dock (status / inject / strip / reset / doctor).
// Never kills or restarts Antigravity; communicates only over Zero-Enable Ephemeral CDP.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateOnTarget,
  injectIntoAllTargets,
  isPluginEnabledInHostConfig,
  listWorkbenchTargets,
  readDevToolsActivePort,
  stripFromAllTargets,
} from './sidecars/aurora_dock/cdp-bridge.mjs';
import { conversationDirectories, readAllRecentModels } from './sidecars/aurora_dock/model-reader.mjs';
import { DEFAULT_CONFIG, PLUGIN_VERSION, resolveDataDir, sanitizeConfig } from './sidecars/aurora_dock/main.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const HOST_SCRIPT_PATH = join(__dirname, 'sidecars', 'aurora_dock', 'host-inject.js');

function readSavedConfig() {
  const fp = join(resolveDataDir(), 'config.json');
  try {
    if (!existsSync(fp)) return { ...DEFAULT_CONFIG };
    return sanitizeConfig(JSON.parse(readFileSync(fp, 'utf8').replace(/^\uFEFF/, '')));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function writeSavedConfig(cfg) {
  const fp = join(resolveDataDir(), 'config.json');
  mkdirSync(dirname(fp), { recursive: true });
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
    renameSync(tmp, fp);
  } catch (err) {
    try { rmSync(tmp, { force: true }); } catch {}
    throw err;
  }
  return fp;
}

const args = process.argv.slice(2);
const wantJson = args.includes('--json');
const cmd = String(args.find((a) => !a.startsWith('-')) || 'status').trim().toLowerCase();

if (cmd === 'status') {
  const info = await listWorkbenchTargets();
  const recentModels = readAllRecentModels(10);
  const targets = [];
  for (const t of info.targets) {
    let mounted = null;
    try {
      mounted = await evaluateOnTarget(
        t.webSocketDebuggerUrl,
        'window.__agyAuroraDock ? window.__agyAuroraDock.status() : null',
        { timeoutMs: 2000 },
      );
    } catch {}
    targets.push({ id: t.id, title: t.title, mounted });
  }
  if (wantJson) {
    console.log(JSON.stringify({
      version: PLUGIN_VERSION,
      reachable: info.reachable,
      port: info.port,
      browser: info.browser,
      targets,
      recentModels,
    }, null, 2));
  } else {
    console.log(`== agy-aurora-dock v${PLUGIN_VERSION} ==`);
    console.log(`  cdp reachable   ${info.reachable ? `true (port ${info.port}, ${info.browser})` : 'false'}`);
    console.log(`  targets         ${targets.length}`);
    for (const t of targets) {
      const m = t.mounted;
      console.log(`    - ${t.title}: ${m ? `mounted v${m.buildVersion || m.version} (theme=${m.auraTheme}, feel=${m.config?.feel}, pill=${m.pillPresent}, runningRows=${m.runningRows}, orbs=${m.stopOrbs})` : 'not mounted'}`);
    }
    const modelKeys = Object.keys(recentModels);
    console.log(`  recent models   ${modelKeys.length} cached from SQLite`);
    for (const k of modelKeys.slice(0, 5)) {
      console.log(`    - ${k.slice(0, 8)}: ${recentModels[k].model}`);
    }
  }
} else if (cmd === 'inject') {
  const cfg = { ...readSavedConfig(), enabled: true };
  const recentModels = readAllRecentModels(25);
  const scriptSource = readFileSync(HOST_SCRIPT_PATH, 'utf8');
  const res = await injectIntoAllTargets(scriptSource, {
    config: cfg,
    initialModels: recentModels,
    sidecarVersion: PLUGIN_VERSION,
  }, { force: true });
  console.log(JSON.stringify(res, null, 2));
  if (!res.reachable || res.injectedCount === 0) process.exitCode = 1;
} else if (cmd === 'strip') {
  const res = await stripFromAllTargets();
  console.log(JSON.stringify(res, null, 2));
} else if (cmd === 'reset') {
  const cfg = sanitizeConfig({ ...DEFAULT_CONFIG });
  const fp = writeSavedConfig(cfg);
  const recentModels = readAllRecentModels(25);
  const scriptSource = readFileSync(HOST_SCRIPT_PATH, 'utf8');
  const injectRes = await injectIntoAllTargets(scriptSource, {
    config: cfg,
    initialModels: recentModels,
    sidecarVersion: PLUGIN_VERSION,
  }, { force: true });
  console.log(JSON.stringify({ ok: true, configPath: fp, config: cfg, inject: injectRes }, null, 2));
} else if (cmd === 'doctor') {
  const nodeMajor = Number(process.versions.node.split('.')[0] || 0);
  const activePort = readDevToolsActivePort();
  const info = await listWorkbenchTargets();
  const dataDir = resolveDataDir();
  const cfgPath = join(dataDir, 'config.json');
  const hostEnabled = isPluginEnabledInHostConfig(__dirname);
  const convDirs = conversationDirectories().filter((d) => existsSync(d));
  const recentModels = readAllRecentModels(5);

  const report = {
    version: PLUGIN_VERSION,
    nodeVersion: process.versions.node,
    nodeSqliteSupported: nodeMajor >= 22,
    hostPluginEnabled: hostEnabled,
    devToolsActivePort: activePort,
    cdpReachable: info.reachable,
    cdpPort: info.port,
    workbenchTargets: info.targets.length,
    configPath: cfgPath,
    configExists: existsSync(cfgPath),
    config: readSavedConfig(),
    conversationDirsFound: convDirs,
    recentModelsSampleCount: Object.keys(recentModels).length,
    hostScriptExists: existsSync(HOST_SCRIPT_PATH),
  };
  if (wantJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`== agy-aurora-dock v${PLUGIN_VERSION} doctor ==`);
    console.log(`  node.js         v${report.nodeVersion} (${report.nodeSqliteSupported ? 'OK >= 22' : 'WARN: need >= 22 for node:sqlite'})`);
    console.log(`  host enabled    ${report.hostPluginEnabled}`);
    console.log(`  active port     ${activePort ? `${activePort.port} (${activePort.file})` : 'not found (fallback 9339)'}`);
    console.log(`  cdp reachable   ${report.cdpReachable ? `true (port ${report.cdpPort}, ${report.workbenchTargets} targets)` : 'false (launch Antigravity with --remote-debugging-port=9339)'}`);
    console.log(`  config file     ${report.configExists ? cfgPath : `${cfgPath} (using defaults)`}`);
    console.log(`  sqlite dirs     ${convDirs.length} found, ${report.recentModelsSampleCount} recent model(s) readable`);
  }
  if (!report.nodeSqliteSupported || !report.hostScriptExists) process.exitCode = 1;
} else {
  console.error('Usage: node cli.mjs <status|inject|strip|reset|doctor> [--json]');
  process.exitCode = 2;
}
