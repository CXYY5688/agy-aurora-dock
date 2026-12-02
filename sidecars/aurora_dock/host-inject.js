// Zero-dependency host visual & physics engine for agy-aurora-dock v0.3.1.
// Self-contained ES2020 browser IIFE injected via Zero-Enable Ephemeral CDP.
// Exposes window.__agyAuroraDock = { version, shaderVersion, buildVersion, applyConfig, setTheme, updateModels, status, destroy }.
(function agyAuroraDockMain() {
  'use strict';

  var VERSION = '0.3.1';
  var W = typeof window !== 'undefined' ? window : null;
  if (!W || !W.document) return { installed: false, reason: 'no-window' };
  try {
    if (W.top && W !== W.top) return { installed: false, reason: 'subframe' };
  } catch (_) {}

  var doc = W.document;
  var API_KEY = '__agyAuroraDock';
  var STYLE_ID = 'agy-aurora-dock-css';
  var PILL_ID = 'agy-aurora-dock-pill';
  var STORAGE_MODELS_KEY = 'agy_aurora_dock_models_v1';
  var STORAGE_THEME_KEY = 'agy_aurora_dock_theme_v1';
  var VALID_THEMES = { comet: 1, siri: 1, aurora: 1, prism: 1 };

  var boot = (W.__AGY_AURORA_DOCK_BOOT__ && typeof W.__AGY_AURORA_DOCK_BOOT__ === 'object') ? W.__AGY_AURORA_DOCK_BOOT__ : {};
  if (boot.force) {
    W.__agyAuroraDockStripped = false;
  } else if (W.__agyAuroraDockStripped === true) {
    return { installed: false, userStripped: true, reason: 'user-stripped' };
  }
  W.__agyAuroraDockStripped = false;

  // Clean up any previous instance before re-mounting
  if (W[API_KEY] && typeof W[API_KEY].destroy === 'function') {
    try {
      W[API_KEY].destroy({ reason: 'reinstall', preserveStorage: true });
    } catch (_) {}
  }

  function removeOrphans() {
    try {
      var st = doc.getElementById(STYLE_ID);
      if (st && st.parentNode) st.parentNode.removeChild(st);
    } catch (_) {}
    try {
      var pl = doc.getElementById(PILL_ID);
      if (pl && pl.parentNode) pl.parentNode.removeChild(pl);
    } catch (_) {}
    try {
      doc.querySelectorAll('.agy-ad-composer-aura, .agy-ad-row-aura, .agy-ad-star-orbit, .agy-ad-model-badge').forEach(function (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
      doc.querySelectorAll('[data-agy-ad-running]').forEach(function (el) {
        el.removeAttribute('data-agy-ad-running');
      });
      var root = doc.documentElement;
      if (root) {
        ['data-agy-aurora-dock', 'data-agy-ad-dock', 'data-agy-ad-composer', 'data-agy-ad-orb', 'data-agy-ad-sidebar-run', 'data-agy-ad-theme'].forEach(function (a) {
          root.removeAttribute(a);
        });
      }
    } catch (_) {}
  }
  removeOrphans();

  var isLegacySidecarBoot = Boolean(boot.apiOrigin && !boot.sidecarVersion);
  var bootCompatVer = isLegacySidecarBoot ? '0.1.2' : VERSION;
  var DEFAULT_CFG = {
    enabled: true,
    dockEnabled: true,
    composerAuraEnabled: true,
    prismOrbEnabled: true,
    sidebarRunEnabled: true,
    feel: 'silky', // 'silky' | 'snappy' | 'bouncy'
    auraTheme: 'comet', // 'comet' | 'siri' | 'aurora' | 'prism'
    rainbowSpeed: 1.0, // 0.5 .. 2.5
    glowIntensity: 0.45, // 0.15 .. 0.85
  };

  function readSavedTheme() {
    try {
      var saved = W.localStorage && W.localStorage.getItem(STORAGE_THEME_KEY);
      if (saved && VALID_THEMES[saved]) return saved;
    } catch (_) {}
    return DEFAULT_CFG.auraTheme;
  }

  function writeSavedTheme(theme) {
    try {
      if (W.localStorage && VALID_THEMES[theme]) {
        W.localStorage.setItem(STORAGE_THEME_KEY, theme);
      }
    } catch (_) {}
  }

  function mergeConfig(next, prevCfg) {
    var src = (next && typeof next === 'object') ? next : {};
    var feel = src.feel === 'snappy' || src.feel === 'bouncy' ? src.feel : 'silky';
    var theme;
    if (src.auraTheme && VALID_THEMES[src.auraTheme]) {
      theme = src.auraTheme;
      writeSavedTheme(theme);
    } else if (prevCfg && prevCfg.auraTheme && VALID_THEMES[prevCfg.auraTheme]) {
      theme = prevCfg.auraTheme;
    } else {
      theme = readSavedTheme();
    }
    var speed = Number(src.rainbowSpeed);
    if (!Number.isFinite(speed)) speed = 1.0;
    speed = Math.min(2.5, Math.max(0.5, speed));
    var glow = Number(src.glowIntensity);
    if (!Number.isFinite(glow)) glow = 0.45;
    glow = Math.min(0.85, Math.max(0.15, glow));
    return {
      enabled: src.enabled !== false,
      dockEnabled: src.dockEnabled !== false,
      composerAuraEnabled: src.composerAuraEnabled !== false,
      prismOrbEnabled: src.prismOrbEnabled !== false,
      sidebarRunEnabled: src.sidebarRunEnabled !== false,
      feel: feel,
      auraTheme: theme,
      rainbowSpeed: speed,
      glowIntensity: glow,
    };
  }

  var cfg = mergeConfig(boot.config || DEFAULT_CFG, null);
  var destroyed = false;

  // ------------------------------------------------ CSS Injection (Zero-Paint GPU Composited)
  var CSS_TEXT = [
    '@keyframes agy-ad-rot-center {',
    '  from { transform: translate3d(-50%, -50%, 0) rotate(0deg); }',
    '  to { transform: translate3d(-50%, -50%, 0) rotate(360deg); }',
    '}',
    '@keyframes agy-ad-rot-center-rev {',
    '  from { transform: translate3d(-50%, -50%, 0) rotate(360deg); }',
    '  to { transform: translate3d(-50%, -50%, 0) rotate(0deg); }',
    '}',
    '@keyframes agy-ad-breathe {',
    '  0%, 100% { opacity: calc(var(--ad-glow-opacity, 0.45) * 0.78); }',
    '  50% { opacity: calc(var(--ad-glow-opacity, 0.45) * 1.28); }',
    '}',
    '@keyframes agy-ad-spin-2d {',
    '  from { transform: rotate(0deg); }',
    '  to { transform: rotate(360deg); }',
    '}',
    '@keyframes agy-ad-shimmer {',
    '  0% { transform: translateX(-115%) skewX(-18deg); }',
    '  100% { transform: translateX(220%) skewX(-18deg); }',
    '}',
    '@keyframes agy-ad-orbit-cw {',
    '  from { transform: rotate(0deg); }',
    '  to { transform: rotate(360deg); }',
    '}',
    '@keyframes agy-ad-orbit-ccw {',
    '  from { transform: rotate(360deg); }',
    '  to { transform: rotate(0deg); }',
    '}',
    '@keyframes agy-ad-star-pulse {',
    '  0%, 100% { transform: scale(0.86) rotate(0deg); opacity: 0.85; }',
    '  50% { transform: scale(1.16) rotate(45deg); opacity: 1; }',
    '}',
    '@keyframes agy-ad-dot-hue {',
    '  0% { filter: hue-rotate(0deg); transform: scale(0.92); }',
    '  50% { filter: hue-rotate(180deg); transform: scale(1.12); }',
    '  100% { filter: hue-rotate(360deg); transform: scale(0.92); }',
    '}',
    '',
    'html[data-agy-aurora-dock="1"] {',
    '  --ad-spin-dur: 3.4s;',
    '  --ad-rev-dur: 5.2s;',
    '  --ad-orb-dur: 2.6s;',
    '  --ad-glow-opacity: 0.45;',
    '}',
    '',
    '/* 120fps Magnetic Floating Dock Pill (Zero backdrop-filter, GPU-only sheen) */',
    'html:not([data-agy-aurora-dock="1"]) #' + PILL_ID + ',',
    'html:not([data-agy-aurora-dock="1"]) .agy-ad-composer-aura,',
    'html:not([data-agy-aurora-dock="1"]) .agy-ad-row-aura,',
    'html:not([data-agy-aurora-dock="1"]) .agy-ad-star-orbit,',
    'html:not([data-agy-aurora-dock="1"]) .agy-ad-model-badge {',
    '  display: none !important;',
    '  opacity: 0 !important;',
    '}',
    '#' + PILL_ID + ' {',
    '  position: fixed;',
    '  top: 0;',
    '  left: 0;',
    '  width: 0;',
    '  height: 0;',
    '  pointer-events: none;',
    '  z-index: 15;',
    '  opacity: 0;',
    '  border-radius: 10px;',
    '  contain: layout style paint;',
    '  will-change: transform, opacity;',
    '  transform-origin: center center;',
    '  transition: opacity 0.14s ease;',
    '  background: linear-gradient(135deg, rgba(255, 255, 255, 0.105) 0%, rgba(255, 255, 255, 0.032) 100%);',
    '  box-shadow:',
    '    inset 0 1px 0 rgba(255, 255, 255, 0.24),',
    '    inset 0 0 0 1px rgba(255, 255, 255, 0.15),',
    '    0 6px 18px -6px rgba(0, 0, 0, 0.4);',
    '  overflow: hidden;',
    '}',
    '#' + PILL_ID + '::after {',
    '  content: "";',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  padding: 1px;',
    '  background: linear-gradient(120deg, rgba(255, 255, 255, 0.34), rgba(120, 220, 255, 0.24), rgba(190, 130, 255, 0.2), rgba(255, 255, 255, 0.1));',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask-composite: exclude;',
    '  pointer-events: none;',
    '}',
    '#' + PILL_ID + ' .agy-ad-pill-sheen {',
    '  position: absolute;',
    '  top: 0;',
    '  left: 0;',
    '  width: 170px;',
    '  height: 170px;',
    '  margin: -85px 0 0 -85px;',
    '  border-radius: 999px;',
    '  pointer-events: none;',
    '  will-change: transform;',
    '  background: radial-gradient(circle at center, rgba(168, 224, 255, 0.22) 0%, rgba(140, 120, 255, 0.08) 46%, transparent 74%);',
    '  opacity: 0.95;',
    '}',
    '#' + PILL_ID + ' .agy-ad-pill-bar {',
    '  position: absolute;',
    '  left: 3px;',
    '  top: 18%;',
    '  bottom: 18%;',
    '  width: 3px;',
    '  border-radius: 999px;',
    '  background: linear-gradient(180deg, #ff5f9e 0%, #38d9ff 50%, #9b7bff 100%);',
    '  box-shadow: 0 0 8px rgba(56, 217, 255, 0.68), 0 0 12px rgba(155, 123, 255, 0.42);',
    '  opacity: 0.95;',
    '  will-change: transform;',
    '  transform-origin: center center;',
    '}',
    'html[data-agy-aurora-dock="1"]:not([data-agy-ad-dock="1"]) #' + PILL_ID + ' {',
    '  display: none !important;',
    '}',
    '',
    '/* Soften harsh instant stock hover bg inside left sidebar when magnetic pill is enabled */',
    'html[data-agy-aurora-dock="1"][data-agy-ad-dock="1"] [data-testid="sidebar-split"] > div:first-child :is(a[data-testid="new-conversation-button"], button[data-testid="automations-button"], button[data-testid="archive-manager-nav-button"], button[data-testid="settings-button"], button[data-testid="project-header"], [data-testid="conversation-row-sidebar"], a.agy-button.w-full, button.agy-button.w-full) {',
    '  position: relative;',
    '  transition: color 0.14s ease !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-dock="1"] [data-testid="sidebar-split"] > div:first-child :is(a[data-testid="new-conversation-button"], button[data-testid="automations-button"], button[data-testid="archive-manager-nav-button"], button[data-testid="settings-button"], button[data-testid="project-header"], [data-testid="conversation-row-sidebar"]):hover {',
    '  background-color: rgba(255, 255, 255, 0.022) !important;',
    '}',
    '',
    '/* Module B: Running Composer 3-Layer Optical Aura (4 Switchable GPU Themes) */',
    '#antigravity\\.agentSidePanelInputBox,',
    '[data-testid="agent-input-box"] > .surface-composer {',
    '  position: relative;',
    '}',
    '.agy-ad-composer-aura {',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  pointer-events: none;',
    '  z-index: 2;',
    '  opacity: 0;',
    '  transition: opacity 0.38s cubic-bezier(0.22, 1, 0.36, 1);',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-composer="1"] [data-agy-ad-running="true"] > .agy-ad-composer-aura {',
    '  opacity: 1;',
    '}',
    'html[data-agy-aurora-dock="1"]:not([data-agy-ad-composer="1"]) .agy-ad-composer-aura {',
    '  display: none !important;',
    '}',
    '.agy-ad-composer-inner {',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  border: 1px solid rgba(255, 255, 255, 0.09);',
    '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);',
    '  pointer-events: none;',
    '  z-index: 2;',
    '}',
    '.agy-ad-composer-border {',
    '  position: absolute;',
    '  inset: -1.5px;',
    '  border-radius: inherit;',
    '  padding: 1.8px;',
    '  overflow: hidden;',
    '  contain: strict;',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask-composite: exclude;',
    '  pointer-events: none;',
    '  z-index: 2;',
    '}',
    '.agy-ad-composer-border::before {',
    '  content: "";',
    '  position: absolute;',
    '  left: 50%;',
    '  top: 50%;',
    '  width: max(150%, 1600px);',
    '  aspect-ratio: 1;',
    '  height: auto;',
    '  background: conic-gradient(transparent 0deg, rgba(125, 211, 252, 0.1) 42deg, #7dd3fc 76deg, #ffffff 92deg, rgba(196, 181, 253, 0.5) 108deg, transparent 138deg, transparent 222deg, rgba(196, 181, 253, 0.1) 246deg, #c4b5fd 274deg, #ffffff 288deg, rgba(125, 211, 252, 0.5) 304deg, transparent 334deg);',
    '  will-change: transform;',
    '  animation: agy-ad-rot-center var(--ad-spin-dur, 3.4s) linear infinite;',
    '  animation-play-state: paused;',
    '  pointer-events: none;',
    '}',
    '.agy-ad-composer-glow {',
    '  position: absolute;',
    '  inset: -5px;',
    '  border-radius: inherit;',
    '  padding: 6px;',
    '  overflow: hidden;',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask-composite: exclude;',
    '  filter: blur(11px);',
    '  opacity: var(--ad-glow-opacity, 0.45);',
    '  animation: agy-ad-breathe 3.8s ease-in-out infinite;',
    '  animation-play-state: paused;',
    '  will-change: transform, opacity;',
    '  pointer-events: none;',
    '  z-index: 1;',
    '}',
    '.agy-ad-composer-glow::before {',
    '  content: "";',
    '  position: absolute;',
    '  left: 50%;',
    '  top: 50%;',
    '  width: max(150%, 1600px);',
    '  aspect-ratio: 1;',
    '  height: auto;',
    '  background: conic-gradient(transparent 0deg, rgba(125, 211, 252, 0.78) 85deg, transparent 148deg, rgba(196, 181, 253, 0.78) 275deg, transparent 338deg);',
    '  will-change: transform;',
    '  animation: agy-ad-rot-center-rev var(--ad-rev-dur, 5.2s) linear infinite;',
    '  animation-play-state: paused;',
    '  pointer-events: none;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-composer="1"] [data-agy-ad-running="true"] .agy-ad-composer-border::before,',
    'html[data-agy-aurora-dock="1"][data-agy-ad-composer="1"] [data-agy-ad-running="true"] .agy-ad-composer-glow,',
    'html[data-agy-aurora-dock="1"][data-agy-ad-composer="1"] [data-agy-ad-running="true"] .agy-ad-composer-glow::before {',
    '  animation-play-state: running;',
    '}',
    '',
    '/* Theme 1 (Default): Twin Platinum Comets (comet) */',
    'html[data-agy-ad-theme="comet"] .agy-ad-composer-border::before,',
    'html[data-agy-ad-theme="comet"] .agy-ad-row-border::before {',
    '  background: conic-gradient(transparent 0deg, rgba(125, 211, 252, 0.1) 42deg, #7dd3fc 76deg, #ffffff 92deg, rgba(196, 181, 253, 0.5) 108deg, transparent 138deg, transparent 222deg, rgba(196, 181, 253, 0.1) 246deg, #c4b5fd 274deg, #ffffff 288deg, rgba(125, 211, 252, 0.5) 304deg, transparent 334deg);',
    '}',
    'html[data-agy-ad-theme="comet"] .agy-ad-composer-glow::before {',
    '  background: conic-gradient(transparent 0deg, rgba(125, 211, 252, 0.78) 85deg, transparent 148deg, rgba(196, 181, 253, 0.78) 275deg, transparent 338deg);',
    '}',
    'html[data-agy-ad-theme="comet"] .agy-ad-row-shimmer {',
    '  background: linear-gradient(105deg, transparent 22%, rgba(125, 211, 252, 0.14) 44%, rgba(255, 255, 255, 0.16) 52%, rgba(196, 181, 253, 0.13) 60%, transparent 78%);',
    '}',
    'html[data-agy-ad-theme="comet"] #' + PILL_ID + ' .agy-ad-pill-bar {',
    '  background: linear-gradient(180deg, #e0f2fe 0%, #7dd3fc 52%, #c4b5fd 100%);',
    '  box-shadow: 0 0 8px rgba(125, 211, 252, 0.68), 0 0 12px rgba(196, 181, 253, 0.42);',
    '}',
    'html[data-agy-ad-theme="comet"] .agy-ad-model-badge {',
    '  background: linear-gradient(90deg, rgba(125, 211, 252, 0.14), rgba(255, 255, 255, 0.08), rgba(196, 181, 253, 0.15));',
    '  border-color: rgba(186, 230, 253, 0.28);',
    '}',
    'html[data-agy-ad-theme="comet"] .agy-ad-model-dot {',
    '  background: linear-gradient(135deg, #e0f2fe, #7dd3fc, #c4b5fd);',
    '  box-shadow: 0 0 6px rgba(125, 211, 252, 0.85);',
    '}',
    '',
    '/* Theme 2: Apple Intelligence Liquid Aurora (siri) */',
    'html[data-agy-ad-theme="siri"] .agy-ad-composer-border::before,',
    'html[data-agy-ad-theme="siri"] .agy-ad-row-border::before {',
    '  background: conic-gradient(transparent 0deg, rgba(56, 232, 255, 0.25) 26deg, #38e8ff 54deg, #ffffff 74deg, #7b6cff 96deg, #f557b8 124deg, #ff9e64 146deg, transparent 175deg, transparent 208deg, rgba(123, 108, 255, 0.25) 232deg, #a855f7 262deg, #ffffff 282deg, #38e8ff 308deg, transparent 346deg);',
    '}',
    'html[data-agy-ad-theme="siri"] .agy-ad-composer-glow::before {',
    '  background: conic-gradient(transparent 0deg, #38e8ff 65deg, #f557b8 140deg, transparent 195deg, #7b6cff 270deg, #ff9e64 325deg, transparent 360deg);',
    '}',
    'html[data-agy-ad-theme="siri"] .agy-ad-row-shimmer {',
    '  background: linear-gradient(105deg, transparent 22%, rgba(56, 232, 255, 0.14) 44%, rgba(245, 87, 184, 0.14) 56%, transparent 78%);',
    '}',
    'html[data-agy-ad-theme="siri"] #' + PILL_ID + ' .agy-ad-pill-bar {',
    '  background: linear-gradient(180deg, #38e8ff 0%, #7b6cff 52%, #f557b8 100%);',
    '  box-shadow: 0 0 8px rgba(56, 232, 255, 0.68), 0 0 12px rgba(245, 87, 184, 0.45);',
    '}',
    'html[data-agy-ad-theme="siri"] .agy-ad-model-badge {',
    '  background: linear-gradient(90deg, rgba(56, 232, 255, 0.14), rgba(123, 108, 255, 0.14), rgba(245, 87, 184, 0.14));',
    '  border-color: rgba(165, 225, 255, 0.28);',
    '}',
    'html[data-agy-ad-theme="siri"] .agy-ad-model-dot {',
    '  background: linear-gradient(135deg, #38e8ff, #f557b8);',
    '  box-shadow: 0 0 6px rgba(56, 232, 255, 0.85);',
    '}',
    '',
    '/* Theme 3: Nordic Aurora Silk (aurora) */',
    'html[data-agy-ad-theme="aurora"] .agy-ad-composer-border::before,',
    'html[data-agy-ad-theme="aurora"] .agy-ad-row-border::before {',
    '  background: conic-gradient(rgba(46, 242, 178, 0.16) 0deg, #2ef2b2 55deg, #b6fff0 78deg, #38d9ff 115deg, rgba(139, 92, 246, 0.3) 170deg, #8b5cf6 225deg, #f472b6 270deg, #ffe4f2 288deg, rgba(46, 242, 178, 0.16) 360deg);',
    '}',
    'html[data-agy-ad-theme="aurora"] .agy-ad-composer-glow::before {',
    '  background: conic-gradient(#2ef2b2 0deg, #38d9ff 120deg, #8b5cf6 230deg, #f472b6 310deg, #2ef2b2 360deg);',
    '}',
    'html[data-agy-ad-theme="aurora"] .agy-ad-row-shimmer {',
    '  background: linear-gradient(105deg, transparent 22%, rgba(46, 242, 178, 0.15) 44%, rgba(56, 217, 255, 0.14) 56%, transparent 78%);',
    '}',
    'html[data-agy-ad-theme="aurora"] #' + PILL_ID + ' .agy-ad-pill-bar {',
    '  background: linear-gradient(180deg, #2ef2b2 0%, #38d9ff 52%, #8b5cf6 100%);',
    '  box-shadow: 0 0 8px rgba(46, 242, 178, 0.65), 0 0 12px rgba(56, 217, 255, 0.42);',
    '}',
    'html[data-agy-ad-theme="aurora"] .agy-ad-model-badge {',
    '  background: linear-gradient(90deg, rgba(46, 242, 178, 0.14), rgba(56, 217, 255, 0.14), rgba(139, 92, 246, 0.14));',
    '  border-color: rgba(110, 245, 200, 0.28);',
    '}',
    'html[data-agy-ad-theme="aurora"] .agy-ad-model-dot {',
    '  background: linear-gradient(135deg, #2ef2b2, #38d9ff, #8b5cf6);',
    '  box-shadow: 0 0 6px rgba(46, 242, 178, 0.85);',
    '}',
    '',
    '/* Theme 4: Diamond Prism Pro (prism) */',
    'html[data-agy-ad-theme="prism"] .agy-ad-composer-border::before,',
    'html[data-agy-ad-theme="prism"] .agy-ad-row-border::before {',
    '  background: conic-gradient(#ff4d94 0deg, #ffb156 48deg, #fff7d6 68deg, #3ef0a8 122deg, #38d9ff 184deg, #eefbff 208deg, #8b5cf6 268deg, #ec4899 322deg, #ff4d94 360deg);',
    '}',
    'html[data-agy-ad-theme="prism"] .agy-ad-composer-glow::before {',
    '  background: conic-gradient(#38d9ff 0deg, #8b5cf6 110deg, #ff4d94 210deg, #ffb156 300deg, #38d9ff 360deg);',
    '}',
    'html[data-agy-ad-theme="prism"] .agy-ad-row-shimmer {',
    '  background: linear-gradient(105deg, transparent 22%, rgba(56, 217, 255, 0.14) 44%, rgba(255, 95, 162, 0.14) 56%, transparent 78%);',
    '}',
    'html[data-agy-ad-theme="prism"] #' + PILL_ID + ' .agy-ad-pill-bar {',
    '  background: linear-gradient(180deg, #ff4d94 0%, #38d9ff 50%, #8b5cf6 100%);',
    '  box-shadow: 0 0 8px rgba(56, 217, 255, 0.68), 0 0 12px rgba(255, 77, 148, 0.45);',
    '}',
    'html[data-agy-ad-theme="prism"] .agy-ad-model-badge {',
    '  background: linear-gradient(90deg, rgba(255, 77, 148, 0.14), rgba(56, 217, 255, 0.14), rgba(139, 92, 246, 0.16));',
    '  border-color: rgba(155, 215, 255, 0.28);',
    '}',
    'html[data-agy-ad-theme="prism"] .agy-ad-model-dot {',
    '  background: linear-gradient(135deg, #38d9ff, #ff4d94);',
    '  box-shadow: 0 0 6px rgba(56, 217, 255, 0.85);',
    '}',
    '',
    '/* Module C: Rainbow Prism Stop Orb (GPU Transform Rotation) */',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"] {',
    '  position: relative !important;',
    '  isolation: isolate !important;',
    '  overflow: visible !important;',
    '  border-radius: 9999px !important;',
    '  border: none !important;',
    '  background: radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.48), rgba(140, 195, 255, 0.18) 46%, rgba(20, 16, 40, 0.78) 100%) !important;',
    '  box-shadow:',
    '    0 0 13px rgba(124, 92, 255, 0.52),',
    '    0 0 7px rgba(56, 217, 255, 0.42),',
    '    inset 0 1px 2px rgba(255, 255, 255, 0.55) !important;',
    '  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"]:hover {',
    '  transform: scale(1.1) !important;',
    '  box-shadow:',
    '    0 0 18px rgba(124, 92, 255, 0.72),',
    '    0 0 10px rgba(56, 217, 255, 0.62),',
    '    inset 0 1px 2px rgba(255, 255, 255, 0.7) !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"]:active {',
    '  transform: scale(0.92) !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"]::before {',
    '  content: "" !important;',
    '  position: absolute !important;',
    '  inset: -2px !important;',
    '  border-radius: 9999px !important;',
    '  padding: 2px !important;',
    '  background: conic-gradient(#ff4d94, #ffba42, #3ef0a8, #3ad2ff, #9061ff, #ff4d94) !important;',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0) !important;',
    '  -webkit-mask-composite: xor !important;',
    '  mask-composite: exclude !important;',
    '  will-change: transform !important;',
    '  animation: agy-ad-spin-2d var(--ad-orb-dur, 2.6s) linear infinite !important;',
    '  pointer-events: none !important;',
    '  z-index: 0 !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"]:hover::before {',
    '  animation-duration: 1.35s !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"]::after {',
    '  content: "" !important;',
    '  position: absolute !important;',
    '  inset: 1.5px !important;',
    '  border-radius: 9999px !important;',
    '  background:',
    '    radial-gradient(circle at 30% 22%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.14) 36%, transparent 62%),',
    '    radial-gradient(circle at 74% 80%, rgba(56, 217, 255, 0.28) 0%, transparent 55%) !important;',
    '  pointer-events: none !important;',
    '  z-index: 1 !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"] > div {',
    '  position: relative !important;',
    '  z-index: 2 !important;',
    '  width: 9px !important;',
    '  height: 9px !important;',
    '  border-radius: 2.5px !important;',
    '  background: linear-gradient(135deg, #ffffff 0%, #dcf4ff 52%, #ffd4f4 100%) !important;',
    '  box-shadow: 0 0 8px rgba(255, 255, 255, 0.94), 0 0 14px rgba(105, 205, 255, 0.76) !important;',
    '  transition: transform 0.18s ease !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-orb="1"] button[data-testid="input-cancel-button"]:hover > div {',
    '  transform: scale(1.06) !important;',
    '}',
    '',
    '/* Module D: Running Sidebar Conversation Rainbow Aura + Star Orbit + Running Model */',
    'html[data-agy-aurora-dock="1"][data-agy-ad-sidebar-run="1"] [data-testid="conversation-row-sidebar"][data-agy-ad-running="true"] {',
    '  position: relative !important;',
    '  min-height: 44px !important;',
    '  padding-top: 5px !important;',
    '  padding-bottom: 5px !important;',
    '  transition: min-height 0.2s ease, padding 0.2s ease !important;',
    '}',
    '.agy-ad-row-aura {',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  overflow: hidden;',
    '  pointer-events: none;',
    '  z-index: 1;',
    '}',
    '.agy-ad-row-border {',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  padding: 1.5px;',
    '  overflow: hidden;',
    '  contain: strict;',
    '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);',
    '  -webkit-mask-composite: xor;',
    '  mask-composite: exclude;',
    '  pointer-events: none;',
    '}',
    '.agy-ad-row-border::before {',
    '  content: "";',
    '  position: absolute;',
    '  left: 50%;',
    '  top: 50%;',
    '  width: max(160%, 520px);',
    '  aspect-ratio: 1;',
    '  height: auto;',
    '  background: conic-gradient(transparent 0deg, rgba(125, 211, 252, 0.1) 42deg, #7dd3fc 76deg, #ffffff 92deg, rgba(196, 181, 253, 0.5) 108deg, transparent 138deg, transparent 222deg, rgba(196, 181, 253, 0.1) 246deg, #c4b5fd 274deg, #ffffff 288deg, rgba(125, 211, 252, 0.5) 304deg, transparent 334deg);',
    '  will-change: transform;',
    '  animation: agy-ad-rot-center var(--ad-spin-dur, 3.4s) linear infinite;',
    '  opacity: 0.92;',
    '}',
    '.agy-ad-row-shimmer {',
    '  position: absolute;',
    '  inset: 0;',
    '  width: 65%;',
    '  background: linear-gradient(105deg, transparent 22%, rgba(125, 211, 252, 0.14) 44%, rgba(255, 255, 255, 0.16) 52%, rgba(196, 181, 253, 0.13) 60%, transparent 78%);',
    '  will-change: transform;',
    '  animation: agy-ad-shimmer 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;',
    '  opacity: 0.85;',
    '}',
    'html[data-agy-aurora-dock="1"]:not([data-agy-ad-sidebar-run="1"]) .agy-ad-row-aura,',
    'html[data-agy-aurora-dock="1"]:not([data-agy-ad-sidebar-run="1"]) .agy-ad-star-orbit,',
    'html[data-agy-aurora-dock="1"]:not([data-agy-ad-sidebar-run="1"]) .agy-ad-model-badge {',
    '  display: none !important;',
    '}',
    'html[data-agy-aurora-dock="1"][data-agy-ad-sidebar-run="1"] [data-testid="conversation-row-sidebar"][data-agy-ad-running="true"] [data-testid="status-loading-spinner"] {',
    '  display: none !important;',
    '}',
    '.agy-ad-star-orbit {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  width: 22px;',
    '  height: 22px;',
    '  flex-shrink: 0;',
    '  position: relative;',
    '  filter: drop-shadow(0 0 5px rgba(56, 217, 255, 0.45));',
    '}',
    '.agy-ad-star-orbit svg {',
    '  width: 22px;',
    '  height: 22px;',
    '  overflow: visible;',
    '}',
    '.agy-ad-orbit-r1 {',
    '  transform-origin: 12px 12px;',
    '  animation: agy-ad-orbit-cw 2.6s linear infinite;',
    '}',
    '.agy-ad-orbit-r2 {',
    '  transform-origin: 12px 12px;',
    '  animation: agy-ad-orbit-ccw 3.8s linear infinite;',
    '}',
    '.agy-ad-star-core {',
    '  transform-origin: 12px 12px;',
    '  animation: agy-ad-star-pulse 2s ease-in-out infinite;',
    '}',
    '.agy-ad-model-badge {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 5px;',
    '  margin-top: 2px;',
    '  padding: 1px 7px 1px 5px;',
    '  max-width: 100%;',
    '  border-radius: 999px;',
    '  font-size: 10.5px;',
    '  line-height: 1.35;',
    '  font-weight: 500;',
    '  letter-spacing: 0.01em;',
    '  color: rgba(235, 244, 255, 0.92);',
    '  background: linear-gradient(90deg, rgba(255, 65, 145, 0.14), rgba(56, 217, 255, 0.14), rgba(139, 92, 246, 0.16));',
    '  border: 1px solid rgba(155, 215, 255, 0.24);',
    '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);',
    '  overflow: hidden;',
    '  pointer-events: none;',
    '}',
    '.agy-ad-model-dot {',
    '  width: 5px;',
    '  height: 5px;',
    '  border-radius: 999px;',
    '  flex-shrink: 0;',
    '  background: linear-gradient(135deg, #38d9ff, #ff3b8d);',
    '  box-shadow: 0 0 6px rgba(56, 217, 255, 0.85);',
    '  animation: agy-ad-dot-hue 2.4s linear infinite;',
    '}',
    '.agy-ad-model-text {',
    '  overflow: hidden;',
    '  text-overflow: ellipsis;',
    '  white-space: nowrap;',
    '}',
    '',
    '/* Light Theme Support */',
    ':is(html.light, body.light, body[data-agy-theme="light"]) #' + PILL_ID + ' {',
    '  background: linear-gradient(135deg, rgba(15, 23, 42, 0.075) 0%, rgba(15, 23, 42, 0.03) 100%);',
    '  box-shadow:',
    '    inset 0 1px 0 rgba(255, 255, 255, 0.65),',
    '    inset 0 0 0 1px rgba(15, 23, 42, 0.14),',
    '    0 6px 16px -6px rgba(15, 23, 42, 0.18);',
    '}',
    ':is(html.light, body.light, body[data-agy-theme="light"]) #' + PILL_ID + '::after {',
    '  background: linear-gradient(120deg, rgba(15, 23, 42, 0.22), rgba(56, 189, 248, 0.3), rgba(139, 92, 246, 0.24), rgba(15, 23, 42, 0.08));',
    '}',
    ':is(html.light, body.light, body[data-agy-theme="light"]) #' + PILL_ID + ' .agy-ad-pill-sheen {',
    '  background: radial-gradient(circle at center, rgba(14, 165, 233, 0.18) 0%, rgba(139, 92, 246, 0.08) 46%, transparent 74%);',
    '}',
    ':is(html.light, body.light, body[data-agy-theme="light"]) .agy-ad-model-badge {',
    '  color: #1e293b;',
    '  background: linear-gradient(90deg, rgba(255, 65, 145, 0.12), rgba(14, 165, 233, 0.14), rgba(139, 92, 246, 0.14));',
    '  border-color: rgba(15, 23, 42, 0.18);',
    '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);',
    '}',
    ':is(html.light, body.light, body[data-agy-theme="light"]) .agy-ad-composer-inner {',
    '  border-color: rgba(15, 23, 42, 0.1);',
    '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65);',
    '}',
  ].join('\n');

  var styleEl = doc.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.textContent = CSS_TEXT;
  (doc.head || doc.documentElement).appendChild(styleEl);

  function syncHtmlAttributes() {
    var root = doc.documentElement;
    if (!root) return;
    if (!cfg.enabled) {
      root.removeAttribute('data-agy-aurora-dock');
      root.removeAttribute('data-agy-ad-theme');
      return;
    }
    root.setAttribute('data-agy-aurora-dock', '1');
    root.setAttribute('data-agy-ad-dock', cfg.dockEnabled ? '1' : '0');
    root.setAttribute('data-agy-ad-composer', cfg.composerAuraEnabled ? '1' : '0');
    root.setAttribute('data-agy-ad-orb', cfg.prismOrbEnabled ? '1' : '0');
    root.setAttribute('data-agy-ad-sidebar-run', cfg.sidebarRunEnabled ? '1' : '0');
    root.setAttribute('data-agy-ad-theme', cfg.auraTheme || 'comet');

    var baseDur = (3.4 / cfg.rainbowSpeed).toFixed(2) + 's';
    var revDur = (5.2 / cfg.rainbowSpeed).toFixed(2) + 's';
    var orbDur = (2.6 / cfg.rainbowSpeed).toFixed(2) + 's';
    root.style.setProperty('--ad-spin-dur', baseDur);
    root.style.setProperty('--ad-rev-dur', revDur);
    root.style.setProperty('--ad-orb-dur', orbDur);
    root.style.setProperty('--ad-glow-opacity', String(cfg.glowIntensity));
  }

  // ------------------------------------------------ Model Resolution Cache
  var modelCache = Object.create(null); // cid -> { model, rawModel, source, turnIdx?, baseTurnIdx?, updatedAt }
  var sqliteMaxTurnIdx = Object.create(null); // cid -> highest seen SQLite turnIdx
  var runBaseline = Object.create(null); // cid -> { running: boolean, baseTurnIdx: number }
  try {
    var saved = W.localStorage && W.localStorage.getItem(STORAGE_MODELS_KEY);
    if (saved) {
      var parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach(function (k) {
          if (parsed[k] && parsed[k].model) {
            modelCache[k] = parsed[k];
            if (parsed[k].source === 'sqlite' && typeof parsed[k].turnIdx === 'number') {
              var prevM = typeof sqliteMaxTurnIdx[k] === 'number' ? sqliteMaxTurnIdx[k] : -1;
              if (parsed[k].turnIdx > prevM) sqliteMaxTurnIdx[k] = parsed[k].turnIdx;
            }
          }
        });
      }
    }
  } catch (_) {}

  function ingestModelMap(mapObj, sourceTag) {
    if (!mapObj || typeof mapObj !== 'object') return;
    var changed = false;
    var src = sourceTag || 'sqlite';
    Object.keys(mapObj).forEach(function (cid) {
      var entry = mapObj[cid];
      var m = typeof entry === 'string' ? entry : (entry && entry.model);
      var raw = (entry && entry.rawModel) || m;
      if (!m) return;

      var incomingTurnIdx = (entry && typeof entry.turnIdx === 'number') ? entry.turnIdx : -1;
      if (src === 'sqlite' && incomingTurnIdx >= 0) {
        var prevMax = typeof sqliteMaxTurnIdx[cid] === 'number' ? sqliteMaxTurnIdx[cid] : -1;
        if (incomingTurnIdx > prevMax) sqliteMaxTurnIdx[cid] = incomingTurnIdx;
      }

      var cur = modelCache[cid];
      if (src === 'sqlite' && cur && cur.source === 'foreground') {
        var baseIdx = typeof cur.baseTurnIdx === 'number' ? cur.baseTurnIdx : -1;
        if (incomingTurnIdx <= baseIdx) return;
      }

      if (
        cur &&
        cur.source === src &&
        cur.model === m &&
        (incomingTurnIdx < 0 || cur.turnIdx === incomingTurnIdx)
      ) {
        return;
      }

      var nextEntry = { model: m, rawModel: raw, source: src, updatedAt: Date.now() };
      if (incomingTurnIdx >= 0) nextEntry.turnIdx = incomingTurnIdx;
      if (entry && typeof entry.baseTurnIdx === 'number') nextEntry.baseTurnIdx = entry.baseTurnIdx;
      modelCache[cid] = nextEntry;
      changed = true;
    });
    if (changed) persistModelCache();
  }

  function persistModelCache() {
    try {
      if (!W.localStorage) return;
      var keys = Object.keys(modelCache);
      if (keys.length > 40) {
        keys.sort(function (a, b) {
          return (modelCache[b].updatedAt || 0) - (modelCache[a].updatedAt || 0);
        });
        keys.slice(40).forEach(function (oldKey) { delete modelCache[oldKey]; });
      }
      W.localStorage.setItem(STORAGE_MODELS_KEY, JSON.stringify(modelCache));
    } catch (_) {}
  }

  if (boot.initialModels) ingestModelMap(boot.initialModels);

  function formatModelName(raw) {
    var s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    s = s.replace(/^(编排器|Orchestrator)\s+/i, '');
    s = s.replace(/^models\//i, '');
    s = s.replace(/\s*\(Thinking\)$/i, ' Thinking');
    s = s.replace(/\s*(?:\(\s*(?:Extra\s*High|XHigh|超高)\s*\)|(?:Extra\s*High|XHigh|超高))$/i, ' (XHigh)');
    s = s.replace(/\s*(?:\(\s*(?:High|高)\s*\)|(?:High|高))$/i, ' (High)');
    s = s.replace(/\s*(?:\(\s*(?:Medium|中)\s*\)|(?:Medium|中))$/i, ' (Medium)');
    s = s.replace(/\s*(?:\(\s*(?:Low|低)\s*\)|(?:Low|低))$/i, ' (Low)');
    s = s.replace(/\s*(?:\(\s*(?:Minimal|极简)\s*\)|(?:Minimal|极简))$/i, ' (Minimal)');
    if (s.length > 32) return s.slice(0, 31) + '…';
    return s;
  }

  function readForegroundModel() {
    var raw = '';
    try {
      var trig = doc.querySelector('[data-testid="model-selector-trigger"]');
      if (trig) {
        var aria = trig.getAttribute('aria-label') || '';
        var m = aria.match(/(?:当前：|Current:\s*)([^\n]+?)(?:\.\s+|\.\s*$|\n|$)/i);
        if (m && m[1]) raw = m[1].trim();
        if (!raw) raw = (trig.textContent || '').trim();
      }
      if (!raw) {
        var capHost = doc.getElementById('agy-capsule-host');
        var picker = capHost && capHost.shadowRoot && capHost.shadowRoot.querySelector('[data-el="modelPicker"]');
        if (picker) raw = (picker.textContent || '').trim();
      }
      if (!raw && trig) {
        var fk = Object.keys(trig).find(function (k) { return k.indexOf('__reactFiber$') === 0; });
        for (var f = fk && trig[fk], d = 0; f && d < 60; f = f.return, d++) {
          var v = f.memoizedProps && f.memoizedProps.value ? f.memoizedProps.value : f.memoizedProps;
          if (v && v.selectedModel && typeof v.selectedModel.label === 'string') {
            raw = v.selectedModel.label;
            break;
          }
        }
      }
    } catch (_) {}
    return raw;
  }

  function getActiveConversationId() {
    try {
      var view = doc.querySelector('[data-testid="conversation-view"][data-cascade-id]');
      if (view) {
        var cid = view.getAttribute('data-cascade-id');
        if (cid) return cid;
      }
      var selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"][data-cascade-id]');
      if (selRow) return selRow.getAttribute('data-cascade-id') || '';
      var m = (W.location && W.location.pathname || '').match(/\/c\/([0-9a-f-]{36})/i);
      if (m) return m[1];
    } catch (_) {}
    return '';
  }

  var lastSidecarFetchMs = 0;
  var sidecarFetchInFlight = false;
  function maybeFetchSidecarModels(runningIds) {
    if (!runningIds || !runningIds.length) return;
    if (!boot.apiOrigin || !boot.token) return;
    var now = Date.now();
    if (sidecarFetchInFlight || now - lastSidecarFetchMs < 2000) return;
    lastSidecarFetchMs = now;
    sidecarFetchInFlight = true;
    var url = String(boot.apiOrigin).replace(/\/+$/, '') + '/api/models?ids=' + encodeURIComponent(runningIds.join(','));
    W.fetch(url, {
      method: 'GET',
      headers: { 'X-Sidecar-Token': String(boot.token) },
      cache: 'no-store',
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && data.models) {
          ingestModelMap(data.models);
          scheduleSyncRunning();
        }
      })
      .catch(function () {})
      .finally(function () { sidecarFetchInFlight = false; });
  }

  // ------------------------------------------------ Module A: 120fps Magnetic Floating Dock Pill
  var SPRING_PRESETS = {
    silky: {
      k: 240, d: 29.5, sizeDMult: 1.05,
      jk: 280, jd: 32, maxStretch: 0.09, stretchRef: 580, squashRatio: 0.45,
      impactKick: 0.0, impactRef: 400,
      catchupDist: 160, maxBounceVel: 0,
      magK: 300, magD: 33, magX: 3.6, magY: 2.0,
      pressK: 420, pressD: 38, pressTarget: 0.96, releaseKick: 0.0,
      barLagMult: 0.9, barScaleMult: 2.2,
    },
    snappy: {
      k: 2200, d: 94, sizeDMult: 1.02,
      jk: 950, jd: 62, maxStretch: 0.02, stretchRef: 1800, squashRatio: 0.35,
      impactKick: 0.0, impactRef: 500,
      catchupDist: 0, maxBounceVel: 0,
      magK: 1800, magD: 85, magX: 1.4, magY: 0.7,
      pressK: 1800, pressD: 85, pressTarget: 0.982, releaseKick: 0.0,
      barLagMult: 0.25, barScaleMult: 1.2,
    },
    bouncy: {
      k: 860, d: 25.5, sizeDMult: 1.05,
      jk: 290, jd: 9.5, maxStretch: 0.18, stretchRef: 720, squashRatio: 0.56,
      impactKick: 3.9, impactRef: 380,
      catchupDist: 64, maxBounceVel: 1050,
      magK: 680, magD: 22, magX: 5.0, magY: 3.0,
      pressK: 520, pressD: 15, pressTarget: 0.91, releaseKick: 2.8,
      barLagMult: 1.35, barScaleMult: 3.4,
    },
  };

  function makeSpring(val) {
    return { x: val, v: 0, target: val };
  }

  function stepSpring(sp, k, d, dt, epsX, epsV) {
    // Sub-stepped RK2-like spring integration for crisp frame-rate independence
    var ex = epsX || 0.05;
    var ev = epsV || 0.08;
    var steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    var h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var dx = sp.target - sp.x;
      var a = dx * k - sp.v * d;
      var midX = sp.x + sp.v * (h * 0.5);
      var midV = sp.v + a * (h * 0.5);
      var midA = (sp.target - midX) * k - midV * d;
      sp.x += midV * h;
      sp.v += midA * h;
    }
    var err = Math.abs(sp.target - sp.x);
    if (err < ex && Math.abs(sp.v) < ev) {
      sp.x = sp.target;
      sp.v = 0;
      return true; // settled
    }
    return false;
  }

  var pillEl = doc.createElement('div');
  pillEl.id = PILL_ID;
  pillEl.setAttribute('aria-hidden', 'true');
  pillEl.innerHTML = '<span class="agy-ad-pill-sheen"></span><span class="agy-ad-pill-bar"></span>';
  doc.body.appendChild(pillEl);

  var pillSheenEl = pillEl.querySelector('.agy-ad-pill-sheen');
  var pillBarEl = pillEl.querySelector('.agy-ad-pill-bar');
  var dockState = {
    sX: makeSpring(0),
    sY: makeSpring(0),
    sW: makeSpring(0),
    sH: makeSpring(0),
    sR: makeSpring(8),
    sMagX: makeSpring(0),
    sMagY: makeSpring(0),
    sPress: makeSpring(1),
    sJelly: makeSpring(0),
    initialized: false,
    visible: false,
    restingOpacity: 0,
    hoveredEl: null,
    targetEl: null,
    targetRect: null,
    sbRect: null,
    clipRect: null,
    dirtyRect: false,
    overlayBlocked: false,
    overlayCheckedAt: 0,
    gapScanAt: 0,
    gapHit: null,
    sheenX: -999,
    sheenY: -999,
    impactArmed: false,
    jellyFlight: false,
    prevErrY: 0,
    lastRendered: { w: -1, h: -1, r: -1, clip: '', op: '', sx: -999, sy: -999, barY: -1, barTy: 0 },
    pressing: false,
    rafId: 0,
    lastTs: 0,
    triggerTs: 0,
    sidebarEl: null,
    sbResizeObs: null,
    observedSbEl: null,
  };

  function ensureSidebarResizeObserver(sb) {
    if (!sb || typeof W.ResizeObserver !== 'function') return;
    if (dockState.observedSbEl === sb && dockState.sbResizeObs) return;
    if (dockState.sbResizeObs) {
      try { dockState.sbResizeObs.disconnect(); } catch (_) {}
      dockState.sbResizeObs = null;
    }
    try {
      dockState.sbResizeObs = new W.ResizeObserver(function () {
        if (destroyed || !cfg.enabled || !cfg.dockEnabled) return;
        dockState.dirtyRect = true;
        if (dockState.visible || dockState.hoveredEl) startDockLoop();
      });
      dockState.sbResizeObs.observe(sb);
      dockState.observedSbEl = sb;
    } catch (_) {}
  }

  function getSidebarRoot() {
    if (dockState.sidebarEl && doc.contains(dockState.sidebarEl)) {
      ensureSidebarResizeObserver(dockState.sidebarEl);
      return dockState.sidebarEl;
    }
    dockState.sidebarEl = doc.querySelector('[data-testid="sidebar-split"] > div:first-child, .agy-sidebar, [data-testid="conversation-list-sidebar"]');
    if (dockState.sidebarEl) ensureSidebarResizeObserver(dockState.sidebarEl);
    return dockState.sidebarEl;
  }

  var DOCK_ITEM_SELECTOR = [
    'a[data-testid="new-conversation-button"]',
    'button[data-testid="automations-button"]',
    'button[data-testid="archive-manager-nav-button"]',
    'button[data-testid="settings-button"]',
    'button[data-testid="project-header"]',
    'div[data-testid="conversation-row-sidebar"]',
    'a.agy-button.w-full',
    'button.agy-button.w-full',
  ].join(', ');

  function resolveDockTarget(node) {
    var sb = getSidebarRoot();
    if (!sb || !node || !sb.contains(node)) return null;
    var hit = node.closest ? node.closest(DOCK_ITEM_SELECTOR) : null;
    if (!hit || !sb.contains(hit)) return null;
    var rowParent = hit.closest('div[data-testid="conversation-row-sidebar"]');
    if (rowParent && sb.contains(rowParent)) return rowParent;
    var r = hit.getBoundingClientRect();
    if (r.width < 32 || r.height < 18 || r.height > 96) return null;
    return hit;
  }

  function findNearestGapDockTarget(sb, clientX, clientY) {
    if (!sb) return null;
    var now = performance.now();
    if (now - dockState.gapScanAt < 50) {
      return dockState.gapHit && doc.contains(dockState.gapHit) ? dockState.gapHit : null;
    }
    dockState.gapScanAt = now;
    var items = sb.querySelectorAll(DOCK_ITEM_SELECTOR);
    var best = null;
    var bestDist = 10.5;
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el.closest && el.closest('div[data-testid="conversation-row-sidebar"]') && el.getAttribute('data-testid') !== 'conversation-row-sidebar') {
        continue;
      }
      var r = el.getBoundingClientRect();
      if (r.width < 32 || r.height < 18 || r.height > 96) continue;
      if (clientX < r.left - 8 || clientX > r.right + 8) continue;
      var dy = clientY < r.top ? (r.top - clientY) : (clientY > r.bottom ? (clientY - r.bottom) : 0);
      if (dy <= bestDist) {
        bestDist = dy;
        best = el;
      }
    }
    dockState.gapHit = best;
    return best;
  }

  function parseRadiusPx(el) {
    try {
      var br = parseFloat(W.getComputedStyle(el).borderRadius);
      if (Number.isFinite(br) && br > 0) return Math.min(20, br);
    } catch (_) {}
    return 8;
  }

  function snapPillTo(rect, radius) {
    dockState.sX.x = dockState.sX.target = rect.left;
    dockState.sY.x = dockState.sY.target = rect.top;
    dockState.sW.x = dockState.sW.target = rect.width;
    dockState.sH.x = dockState.sH.target = rect.height;
    dockState.sR.x = dockState.sR.target = radius;
    dockState.sX.v = dockState.sY.v = dockState.sW.v = dockState.sH.v = dockState.sR.v = 0;
    dockState.sJelly.x = dockState.sJelly.target = dockState.sJelly.v = 0;
    dockState.impactArmed = false;
    dockState.jellyFlight = false;
    dockState.prevErrY = 0;
    dockState.initialized = true;
  }

  function findScrollableClipAncestor(el, sb, sbHeight) {
    try {
      for (var p = el.parentElement; p && p !== sb && sb.contains(p); p = p.parentElement) {
        var cs = W.getComputedStyle(p);
        if (cs.overflowY === 'auto' || cs.overflowY === 'scroll' || cs.overflowY === 'clip' || cs.overflowY === 'hidden') {
          var pr = p.getBoundingClientRect();
          if (pr.height > 40 && pr.height < sbHeight - 8) {
            return pr;
          }
        }
      }
    } catch (_) {}
    return null;
  }

  function refreshDockGeometry(el, forceRadius) {
    var sb = getSidebarRoot();
    if (!sb || !el || !doc.contains(el)) return null;
    var rect = el.getBoundingClientRect();
    var sbRect = sb.getBoundingClientRect();
    var radius = forceRadius || (dockState.targetEl === el && dockState.targetRect ? dockState.targetRect.radius : parseRadiusPx(el));
    var scrollRect = findScrollableClipAncestor(el, sb, sbRect.height);
    dockState.targetRect = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      bottom: rect.bottom,
      right: rect.right,
      radius: radius,
    };
    dockState.sbRect = {
      left: sbRect.left,
      top: sbRect.top,
      right: sbRect.right,
      bottom: sbRect.bottom,
    };
    dockState.clipRect = scrollRect
      ? {
          left: Math.max(sbRect.left, scrollRect.left),
          top: Math.max(sbRect.top + 2, scrollRect.top),
          right: Math.min(sbRect.right, scrollRect.right),
          bottom: Math.min(sbRect.bottom - 2, scrollRect.bottom),
        }
      : {
          left: sbRect.left,
          top: sbRect.top + 2,
          right: sbRect.right,
          bottom: sbRect.bottom - 2,
        };
    dockState.dirtyRect = false;
    return dockState.targetRect;
  }

  var BLOCKING_OVERLAY_SELECTOR = [
    '[data-testid="context-menu-popup"]',
    '[data-testid="context-menu-submenu-popup"]',
    '[role="menu"]',
    '[role="dialog"]:not(#gemini-neko-observer-modal):not(.prism-sheet)',
    '.settings-modal-container',
    '#agy-prism-popover[data-open="true"]',
  ].join(', ');

  function recomputeBlockingOverlay() {
    var blocked = false;
    try {
      var list = doc.querySelectorAll(BLOCKING_OVERLAY_SELECTOR);
      if (list.length) {
        var sb = getSidebarRoot();
        var sbRect = dockState.sbRect || (sb ? sb.getBoundingClientRect() : null);
        for (var i = 0; i < list.length; i++) {
          var el = list[i];
          if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
            continue;
          }
          var cs = W.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') continue;
          if (parseFloat(cs.opacity) <= 0.05 || cs.pointerEvents === 'none') continue;
          var r = el.getBoundingClientRect();
          if (r.width <= 8 || r.height <= 8) continue;
          var overlapsSidebar = sbRect && r.right > sbRect.left && r.left < sbRect.right && r.bottom > sbRect.top && r.top < sbRect.bottom;
          var isLargeModal = r.width > W.innerWidth * 0.5 && r.height > W.innerHeight * 0.5;
          if (overlapsSidebar || isLargeModal) {
            blocked = true;
            break;
          }
        }
      }
    } catch (_) {}
    dockState.overlayBlocked = blocked;
    dockState.overlayCheckedAt = performance.now();
    return blocked;
  }

  function isOverlayBlockedCached(allowRecompute) {
    if (allowRecompute) {
      var now = performance.now();
      if (now - dockState.overlayCheckedAt > 150) {
        return recomputeBlockingOverlay();
      }
    }
    return dockState.overlayBlocked;
  }

  function hidePillImmediate() {
    dockState.visible = false;
    if (dockState.lastRendered.op !== '0') {
      dockState.lastRendered.op = '0';
      pillEl.style.opacity = '0';
    }
  }

  function setDockTarget(el, pointerX, pointerY, isHover) {
    if (!cfg.enabled || !cfg.dockEnabled || !el || !doc.contains(el) || isOverlayBlockedCached(true)) {
      hidePillImmediate();
      return;
    }
    var switchedEl = dockState.targetEl !== el;
    var targetChanged = switchedEl || !dockState.targetRect || dockState.dirtyRect;
    if (targetChanged) {
      var prevTarget = dockState.targetEl;
      dockState.targetEl = el;
      refreshDockGeometry(el, prevTarget === el && dockState.targetRect ? dockState.targetRect.radius : parseRadiusPx(el));
    }
    var rect = dockState.targetRect;
    var sbRect = dockState.sbRect;
    var clipRect = dockState.clipRect || sbRect;
    if (
      !rect ||
      !sbRect ||
      !clipRect ||
      (sbRect.right - sbRect.left) < 24 ||
      rect.width < 20 ||
      rect.height < 14 ||
      rect.bottom < clipRect.top ||
      rect.top > clipRect.bottom ||
      rect.right <= clipRect.left ||
      rect.left >= clipRect.right
    ) {
      hidePillImmediate();
      return;
    }
    if (!dockState.initialized) snapPillTo(rect, rect.radius);
    if (switchedEl) {
      var jumpDy = rect.top - dockState.sY.x;
      if (Math.abs(jumpDy) >= 8) {
        if (jumpDy * dockState.sY.v < 0) {
          dockState.sY.v *= 0.3;
        }
        dockState.impactArmed = true;
        dockState.jellyFlight = true;
        dockState.prevErrY = jumpDy;
      }
    }

    dockState.sX.target = rect.left;
    dockState.sY.target = rect.top;
    dockState.sW.target = rect.width;
    dockState.sH.target = rect.height;
    dockState.sR.target = rect.radius;
    dockState.visible = true;
    dockState.restingOpacity = isHover ? 1 : 0.56;

    if (isHover && typeof pointerX === 'number' && typeof pointerY === 'number') {
      var sp = SPRING_PRESETS[cfg.feel] || SPRING_PRESETS.silky;
      var cx = rect.left + rect.width * 0.5;
      var cy = rect.top + rect.height * 0.5;
      var dx = pointerX - cx;
      var dy = pointerY - cy;
      dockState.sMagX.target = Math.tanh(dx / Math.max(40, rect.width * 0.45)) * sp.magX;
      dockState.sMagY.target = Math.tanh(dy / Math.max(14, rect.height * 0.55)) * sp.magY;
      dockState.sheenX = Math.max(0, Math.min(rect.width, pointerX - rect.left));
      dockState.sheenY = Math.max(0, Math.min(rect.height, pointerY - rect.top));
    } else {
      dockState.sMagX.target = 0;
      dockState.sMagY.target = 0;
      dockState.sheenX = rect.width * 0.5;
      dockState.sheenY = rect.height * 0.5;
    }

    startDockLoop();
  }

  function returnDockToSelected() {
    if (dockState.hoveredEl && doc.contains(dockState.hoveredEl)) return;
    var sb = getSidebarRoot();
    if (!sb) {
      dockState.visible = false;
      if (dockState.lastRendered.op !== '0') {
        dockState.lastRendered.op = '0';
        pillEl.style.opacity = '0';
      }
      return;
    }
    var sel = sb.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
    if (sel) {
      setDockTarget(sel, null, null, false);
    } else {
      dockState.visible = false;
      if (dockState.lastRendered.op !== '0') {
        dockState.lastRendered.op = '0';
        pillEl.style.opacity = '0';
      }
    }
  }

  function renderDockFrame(ts) {
    dockState.rafId = 0;
    if (destroyed || !cfg.enabled || !cfg.dockEnabled) {
      if (dockState.lastRendered.op !== '0') {
        dockState.lastRendered.op = '0';
        pillEl.style.opacity = '0';
      }
      return;
    }
    var now = ts || performance.now();
    var rawDt;
    if (dockState.lastTs) {
      rawDt = (now - dockState.lastTs) / 1000;
    } else if (dockState.triggerTs) {
      rawDt = (now - dockState.triggerTs) / 1000;
    } else {
      rawDt = 1 / 120;
    }
    var dt = Math.min(0.032, Math.max(0.001, rawDt));
    dockState.lastTs = now;
    dockState.triggerTs = 0;

    // Only query DOM geometry if dirty (scroll / resize / newly hovered)
    if (dockState.dirtyRect) {
      var activeEl = dockState.hoveredEl && doc.contains(dockState.hoveredEl)
        ? dockState.hoveredEl
        : (getSidebarRoot()?.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]') || null);
      if (activeEl) {
        var fresh = refreshDockGeometry(activeEl);
        if (fresh) {
          dockState.sX.target = fresh.left;
          dockState.sY.target = fresh.top;
          dockState.sW.target = fresh.width;
          dockState.sH.target = fresh.height;
        }
      } else {
        dockState.dirtyRect = false;
      }
    }

    var sp = SPRING_PRESETS[cfg.feel] || SPRING_PRESETS.silky;
    var ok1 = stepSpring(dockState.sX, sp.k, sp.d, dt);
    var errBeforeY = dockState.sY.target - dockState.sY.x;
    var catchM = 1;
    if (sp.catchupDist && Math.abs(errBeforeY) > sp.catchupDist) {
      catchM = 1 + Math.min(1.6, (Math.abs(errBeforeY) - sp.catchupDist) / 110);
    }
    var ok2 = stepSpring(dockState.sY, sp.k * catchM, sp.d * Math.pow(catchM, 0.72), dt);
    var ok3 = stepSpring(dockState.sW, sp.k * 1.04, sp.d * sp.sizeDMult, dt);
    var ok4 = stepSpring(dockState.sH, sp.k * 1.04, sp.d * sp.sizeDMult, dt);
    var ok5 = stepSpring(dockState.sR, sp.k, sp.d, dt);
    var ok6 = stepSpring(dockState.sMagX, sp.magK, sp.magD, dt);
    var ok7 = stepSpring(dockState.sMagY, sp.magK, sp.magD, dt);
    var ok8 = stepSpring(dockState.sPress, sp.pressK, sp.pressD, dt, 0.0004, 0.002);

    var currErrY = dockState.sY.target - dockState.sY.x;
    if (
      dockState.impactArmed &&
      dockState.prevErrY !== 0 &&
      ((dockState.prevErrY > 0 && currErrY <= 0) || (dockState.prevErrY < 0 && currErrY >= 0))
    ) {
      dockState.impactArmed = false;
      dockState.jellyFlight = false;
      var impactSpeed = Math.abs(dockState.sY.v);
      if (impactSpeed > 60 && sp.impactKick > 0) {
        dockState.sJelly.v = Math.min(dockState.sJelly.v, 0) - sp.impactKick * Math.tanh(impactSpeed / sp.impactRef);
      }
      if (sp.maxBounceVel && impactSpeed > sp.maxBounceVel) {
        dockState.sY.v = (dockState.sY.v >= 0 ? 1 : -1) * sp.maxBounceVel;
      }
    }
    dockState.prevErrY = currErrY;

    // Velocity-coupled underdamped jelly squash-and-stretch (pure GPU transform)
    var vy = Math.abs(dockState.sY.v);
    dockState.sJelly.target = dockState.jellyFlight ? (sp.maxStretch * Math.tanh(vy / sp.stretchRef)) : 0;
    var ok9 = stepSpring(dockState.sJelly, sp.jk, sp.jd, dt, 0.0004, 0.002);

    var j = Math.max(-0.22, Math.min(0.24, dockState.sJelly.x));
    var stretchY = 1 + j;
    var squashX = 1 - j * sp.squashRatio;
    var pressScale = Math.max(0.86, Math.min(1.08, dockState.sPress.x));
    var scaleX = Math.max(0.84, Math.min(1.14, squashX * pressScale));
    var scaleY = Math.max(0.78, Math.min(1.26, stretchY * pressScale));

    var x = dockState.sX.x + dockState.sMagX.x;
    var y = dockState.sY.x + dockState.sMagY.x;
    var w = Math.max(0, dockState.sW.x);
    var h = Math.max(0, dockState.sH.x);
    var r = dockState.sR.x;

    // Viewport & scroll-container intersection clip (0 DOM queries in 120Hz rAF)
    var lr = dockState.lastRendered;
    var sbRect = dockState.sbRect;
    var clipRect = dockState.clipRect || sbRect;
    var nextOp = String(dockState.restingOpacity);
    var nextClip = 'none';
    if (!dockState.visible || w < 20 || h < 14 || dockState.overlayBlocked) {
      nextOp = '0';
    } else if (clipRect) {
      var sbW = sbRect ? (sbRect.right - sbRect.left) : (clipRect.right - clipRect.left);
      var clipTop = Math.max(0, clipRect.top - y);
      var clipBottom = Math.max(0, y + h - clipRect.bottom);
      var clipLeft = Math.max(0, clipRect.left - x);
      var clipRight = Math.max(0, x + w - clipRect.right);
      if (sbW < 24 || clipTop >= h || clipBottom >= h || clipLeft >= w || clipRight >= w) {
        nextOp = '0';
      } else if (clipTop > 0.5 || clipBottom > 0.5 || clipLeft > 0.5 || clipRight > 0.5) {
        nextClip = 'inset(' + clipTop.toFixed(1) + 'px ' + clipRight.toFixed(1) + 'px ' + clipBottom.toFixed(1) + 'px ' + clipLeft.toFixed(1) + 'px round ' + r.toFixed(1) + 'px)';
      }
    }

    if (lr.op !== nextOp) {
      lr.op = nextOp;
      pillEl.style.opacity = nextOp;
    }
    if (lr.clip !== nextClip) {
      lr.clip = nextClip;
      pillEl.style.clipPath = nextClip;
    }
    if (Math.abs(lr.w - w) > 0.15) {
      lr.w = w;
      pillEl.style.width = w.toFixed(2) + 'px';
    }
    if (Math.abs(lr.h - h) > 0.15) {
      lr.h = h;
      pillEl.style.height = h.toFixed(2) + 'px';
    }
    if (Math.abs(lr.r - r) > 0.15) {
      lr.r = r;
      pillEl.style.borderRadius = r.toFixed(2) + 'px';
    }

    pillEl.style.transform =
      'translate3d(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px, 0) scale(' +
      scaleX.toFixed(4) + ', ' + scaleY.toFixed(4) + ')';

    if (pillSheenEl && (Math.abs(lr.sx - dockState.sheenX) > 0.2 || Math.abs(lr.sy - dockState.sheenY) > 0.2)) {
      lr.sx = dockState.sheenX;
      lr.sy = dockState.sheenY;
      pillSheenEl.style.transform = 'translate3d(' + lr.sx.toFixed(1) + 'px, ' + lr.sy.toFixed(1) + 'px, 0)';
    }

    if (pillBarEl) {
      var barScaleY = Math.max(0.72, Math.min(1.48, 1 + j * sp.barScaleMult));
      var barLagY = Math.max(-4.8, Math.min(4.8, (-dockState.sY.v / 300) * sp.barLagMult));
      if (Math.abs(lr.barY - barScaleY) > 0.004 || Math.abs(lr.barTy - barLagY) > 0.08) {
        lr.barY = barScaleY;
        lr.barTy = barLagY;
        pillBarEl.style.transform = 'translate3d(0, ' + barLagY.toFixed(2) + 'px, 0) scaleY(' + barScaleY.toFixed(3) + ')';
      }
    }

    if (!(ok1 && ok2 && ok3 && ok4 && ok5 && ok6 && ok7 && ok8 && ok9)) {
      dockState.rafId = W.requestAnimationFrame(renderDockFrame);
    } else {
      dockState.lastTs = 0;
    }
  }

  function startDockLoop() {
    if (destroyed || dockState.rafId) return;
    dockState.lastTs = 0;
    if (!dockState.triggerTs) dockState.triggerTs = performance.now();
    dockState.rafId = W.requestAnimationFrame(renderDockFrame);
  }

  function onPointerMove(e) {
    if (destroyed || !cfg.enabled || !cfg.dockEnabled) return;
    if (isOverlayBlockedCached(true)) {
      dockState.hoveredEl = null;
      hidePillImmediate();
      return;
    }
    var sb = getSidebarRoot();
    if (!sb) return;
    var insideSb = sb.contains(e.target);
    var hit = insideSb ? resolveDockTarget(e.target) : null;
    if (!hit && insideSb) {
      hit = findNearestGapDockTarget(sb, e.clientX, e.clientY);
    }
    if (hit) {
      dockState.hoveredEl = hit;
      setDockTarget(hit, e.clientX, e.clientY, true);
    } else if (dockState.hoveredEl) {
      dockState.hoveredEl = null;
      returnDockToSelected();
    }
  }

  function onSidebarFocusIn(e) {
    if (destroyed || !cfg.enabled || !cfg.dockEnabled) return;
    var hit = resolveDockTarget(e.target);
    if (hit) {
      dockState.hoveredEl = hit;
      setDockTarget(hit, null, null, true);
    }
  }

  function onWindowLeave() {
    if (destroyed || !cfg.enabled || !cfg.dockEnabled) return;
    dockState.hoveredEl = null;
    dockState.pressing = false;
    dockState.sPress.target = 1;
    returnDockToSelected();
  }

  function onPointerDown(e) {
    if (destroyed || !cfg.enabled || !cfg.dockEnabled) return;
    recomputeBlockingOverlay();
    var hit = resolveDockTarget(e.target);
    if (hit) {
      var sp = SPRING_PRESETS[cfg.feel] || SPRING_PRESETS.silky;
      dockState.hoveredEl = hit;
      dockState.pressing = true;
      dockState.sPress.target = sp.pressTarget;
      setDockTarget(hit, e.clientX, e.clientY, true);
    }
  }

  function onPointerUp() {
    if (!dockState.pressing) return;
    var sp = SPRING_PRESETS[cfg.feel] || SPRING_PRESETS.silky;
    dockState.pressing = false;
    dockState.sPress.target = 1;
    if (sp.releaseKick > 0) {
      dockState.sJelly.v = Math.max(-5.5, dockState.sJelly.v - sp.releaseKick);
    }
    startDockLoop();
  }

  function onSidebarScrollOrResize() {
    if (destroyed || !cfg.enabled || !cfg.dockEnabled) return;
    dockState.dirtyRect = true;
    if (dockState.visible || dockState.hoveredEl) startDockLoop();
  }

  // ------------------------------------------------ Module B & D: Composer + Running Sidebar Conversations
  function buildStarOrbitSvg() {
    var uid = 'adg' + Math.floor(Math.random() * 1e6);
    return (
      '<svg viewBox="0 0 24 24" fill="none">' +
      '<defs>' +
      '<linearGradient id="' + uid + 'a" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FF3B8D"/><stop offset="50%" stop-color="#38D9FF"/><stop offset="100%" stop-color="#8B5CF6"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + uid + 'b" x1="22" y1="4" x2="2" y2="20" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FFE45E"/><stop offset="55%" stop-color="#34E89E"/><stop offset="100%" stop-color="#38D9FF"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<g class="agy-ad-orbit-r1">' +
      '<ellipse cx="12" cy="12" rx="9.5" ry="4.2" transform="rotate(-28 12 12)" stroke="url(#' + uid + 'a)" stroke-width="1.35" stroke-dasharray="16 8 4 8" stroke-linecap="round"/>' +
      '<circle cx="20.2" cy="7.6" r="1.45" fill="#38D9FF"/>' +
      '</g>' +
      '<g class="agy-ad-orbit-r2">' +
      '<ellipse cx="12" cy="12" rx="9.2" ry="3.8" transform="rotate(34 12 12)" stroke="url(#' + uid + 'b)" stroke-width="1.1" stroke-opacity="0.85" stroke-dasharray="11 10" stroke-linecap="round"/>' +
      '<circle cx="4.3" cy="7.2" r="1.15" fill="#FF3B8D"/>' +
      '</g>' +
      '<path class="agy-ad-star-core" d="M12 7.1 L13.15 10.85 L16.9 12 L13.15 13.15 L12 16.9 L10.85 13.15 L7.1 12 L10.85 10.85 Z" fill="#FFFFFF"/>' +
      '</svg>'
    );
  }

  function findOpenRunningCascadeIds() {
    var running = Object.create(null);
    try {
      var views = doc.querySelectorAll('[data-testid="conversation-view"][data-cascade-id]');
      views.forEach(function (view) {
        var cid = view.getAttribute('data-cascade-id');
        if (!cid) return;
        var pane = view.closest('[data-pane-id]') || view.parentElement;
        if (pane && pane.querySelector('[data-testid="input-cancel-button"]')) {
          running[cid] = true;
        }
      });
      // Fallback: if single main conversation is open and any main composer has cancel button
      if (!Object.keys(running).length && doc.querySelector('[data-testid="input-cancel-button"]')) {
        var activeCid = getActiveConversationId();
        if (activeCid) running[activeCid] = true;
      }
    } catch (_) {}
    return running;
  }

  function isConversationRunningInSidebar(cid) {
    if (!cid) return false;
    try {
      var rows = doc.querySelectorAll('div[data-testid="conversation-row-sidebar"][data-cascade-id]');
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].getAttribute('data-cascade-id') === cid) {
          return Boolean(rows[i].querySelector('[data-testid="status-loading-spinner"]'));
        }
      }
    } catch (_) {}
    return false;
  }

  function syncComposers() {
    var set = new Set();
    var box1 = doc.getElementById('antigravity.agentSidePanelInputBox');
    if (box1) set.add(box1);
    doc.querySelectorAll('[data-testid="agent-input-box"] > .surface-composer').forEach(function (el) {
      set.add(el);
    });
    var nonMainSelector = '[data-side-panel-composer], [data-testid="side-question-tab-composer"], [data-testid="subagent-tab-composer"], [data-testid="voice-dock-composer"]';
    set.forEach(function (comp) {
      var wrap = comp.closest('[data-testid="agent-input-box"]') || comp.parentElement;
      var hasCancel = Boolean(comp.querySelector('[data-testid="input-cancel-button"]') || (wrap && wrap.querySelector('[data-testid="input-cancel-button"]')));
      var permBtn = comp.querySelector('[data-testid="permissions-selector-trigger"]');
      var hasPermRunning = Boolean(permBtn && /while the agent is running/i.test(permBtn.getAttribute('aria-label') || ''));

      var isNonMain = Boolean(comp.closest(nonMainSelector));
      var hasSidebarRun = false;
      if (!isNonMain) {
        var pane = comp.closest('[data-pane-id]') || (comp.closest('[data-testid="conversation-view"]') && comp.closest('[data-testid="conversation-view"]').parentElement);
        var paneView = pane
          ? pane.querySelector('[data-testid="conversation-view"][data-cascade-id]')
          : (comp.closest('[data-main-content-body]') ? comp.closest('[data-main-content-body]').querySelector('[data-testid="conversation-view"][data-cascade-id]') : doc.querySelector('[data-testid="conversation-view"][data-cascade-id]'));
        // Verify this composer and the matched conversation-view belong to the same pane/new-conv surface
        if (paneView) {
          var paneViewContainer = paneView.closest('[data-pane-id]') || paneView.parentElement;
          var belongsHere = Boolean(
            (pane && paneViewContainer && pane === paneViewContainer) ||
            (paneViewContainer && paneViewContainer.contains(comp)) ||
            (!comp.closest('[data-pane-id]') && doc.querySelectorAll('[data-testid="conversation-view"][data-cascade-id]').length === 1 && !comp.closest('[data-media-drop-scope]')?.querySelector('[data-testid="new-conversation-empty-state"]'))
          );
          if (belongsHere) {
            var paneCid = paneView.getAttribute('data-cascade-id') || '';
            hasSidebarRun = Boolean(paneCid && isConversationRunningInSidebar(paneCid));
          }
        }
      }
      var isCompRunning = hasCancel || hasPermRunning || hasSidebarRun;

      var aura = null;
      for (var i = 0; i < comp.children.length; i++) {
        if (comp.children[i].classList && comp.children[i].classList.contains('agy-ad-composer-aura')) {
          aura = comp.children[i];
          break;
        }
      }
      if (!aura && isCompRunning && cfg.enabled && cfg.composerAuraEnabled) {
        aura = doc.createElement('div');
        aura.className = 'agy-ad-composer-aura';
        aura.setAttribute('aria-hidden', 'true');
        aura.innerHTML = '<div class="agy-ad-composer-glow"></div><div class="agy-ad-composer-border"></div><div class="agy-ad-composer-inner"></div>';
        comp.appendChild(aura);
      } else if (aura && !aura.querySelector('.agy-ad-composer-inner')) {
        var inner = doc.createElement('div');
        inner.className = 'agy-ad-composer-inner';
        aura.appendChild(inner);
      }
      if (isCompRunning && cfg.enabled && cfg.composerAuraEnabled) {
        if (comp.getAttribute('data-agy-ad-running') !== 'true') {
          comp.setAttribute('data-agy-ad-running', 'true');
        }
      } else {
        if (comp.hasAttribute('data-agy-ad-running')) {
          comp.removeAttribute('data-agy-ad-running');
        }
      }
    });
  }

  function syncSidebarRows() {
    // 1. Reconcile active foreground model vs SQLite turnIdx baseline
    var openRunning = findOpenRunningCascadeIds();
    var activeCid = getActiveConversationId();
    var activeIsRunning = Boolean(
      activeCid && (openRunning[activeCid] || isConversationRunningInSidebar(activeCid)),
    );
    if (activeCid) {
      var knownMaxTurn = typeof sqliteMaxTurnIdx[activeCid] === 'number' ? sqliteMaxTurnIdx[activeCid] : -1;
      var prevRun = runBaseline[activeCid];
      var existing = modelCache[activeCid];
      if (activeIsRunning) {
        if (!prevRun || !prevRun.running) {
          var initBase = (existing && existing.source === 'foreground' && typeof existing.baseTurnIdx === 'number')
            ? existing.baseTurnIdx
            : knownMaxTurn;
          runBaseline[activeCid] = { running: true, baseTurnIdx: initBase };
        }
      } else {
        runBaseline[activeCid] = { running: false, baseTurnIdx: knownMaxTurn };
      }

      var fgRawModel = readForegroundModel();
      if (fgRawModel) {
        var cleanFg = formatModelName(fgRawModel);
        var baseTurn = (runBaseline[activeCid] && typeof runBaseline[activeCid].baseTurnIdx === 'number')
          ? runBaseline[activeCid].baseTurnIdx
          : knownMaxTurn;
        var sqliteConfirmedForCurrentRun = Boolean(
          activeIsRunning &&
          existing &&
          existing.source === 'sqlite' &&
          typeof existing.turnIdx === 'number' &&
          existing.turnIdx > baseTurn,
        );
        if (cleanFg && !sqliteConfirmedForCurrentRun) {
          if (!existing || existing.model !== cleanFg || (!activeIsRunning && existing.source !== 'foreground')) {
            modelCache[activeCid] = {
              model: cleanFg,
              rawModel: fgRawModel,
              source: 'foreground',
              baseTurnIdx: baseTurn,
              updatedAt: Date.now(),
            };
            persistModelCache();
          }
        }
      }
    }

    var runningIds = [];
    var rowsChanged = false;

    var rows = doc.querySelectorAll('div[data-testid="conversation-row-sidebar"][data-cascade-id]');
    rows.forEach(function (row) {
      var cid = row.getAttribute('data-cascade-id') || '';
      var hasSpinner = Boolean(row.querySelector('[data-testid="status-loading-spinner"]'));
      var isRunning = Boolean(cfg.enabled && cfg.sidebarRunEnabled && (hasSpinner || (cid && openRunning[cid])));

      if (isRunning) {
        if (cid) runningIds.push(cid);
        if (row.getAttribute('data-agy-ad-running') !== 'true') {
          row.setAttribute('data-agy-ad-running', 'true');
          rowsChanged = true;
        }

        // 1. Rainbow border + shimmer (GPU transform rotation)
        if (!row.querySelector(':scope > .agy-ad-row-aura')) {
          var aura = doc.createElement('div');
          aura.className = 'agy-ad-row-aura';
          aura.setAttribute('aria-hidden', 'true');
          aura.innerHTML = '<div class="agy-ad-row-border"></div><div class="agy-ad-row-shimmer"></div>';
          row.appendChild(aura);
        }

        // 2. Spinning Star Orbit inside .agy-row-status
        var statusWrap = row.querySelector('.agy-row-status');
        if (statusWrap && !statusWrap.querySelector('.agy-ad-star-orbit')) {
          var orbit = doc.createElement('span');
          orbit.className = 'agy-ad-star-orbit';
          orbit.setAttribute('aria-hidden', 'true');
          orbit.innerHTML = buildStarOrbitSvg();
          statusWrap.appendChild(orbit);
        }

        // 3. Running model micro-badge inside title stack (protected from DOM translators)
        var titleCol = row.querySelector('.flex.flex-col.items-start');
        if (titleCol) {
          var badge = titleCol.querySelector('.agy-ad-model-badge');
          if (!badge) {
            badge = doc.createElement('div');
            badge.className = 'agy-ad-model-badge';
            badge.setAttribute('translate', 'no');
            badge.setAttribute('data-agy-no-translate', 'true');
            badge.innerHTML = '<span class="agy-ad-model-dot"></span><span class="agy-ad-model-text" translate="no" data-agy-no-translate="true"></span>';
            titleCol.appendChild(badge);
          }
          var resolved = (cid && modelCache[cid] && modelCache[cid].model) || '运行中';
          var rawTitle = (cid && modelCache[cid] && modelCache[cid].rawModel) || resolved;
          if (badge.dataset.adModel !== resolved) {
            badge.dataset.adModel = resolved;
            var txtEl = badge.querySelector('.agy-ad-model-text');
            if (txtEl) txtEl.textContent = resolved;
            badge.setAttribute('title', rawTitle);
          }
        }
      } else {
        if (row.hasAttribute('data-agy-ad-running')) {
          row.removeAttribute('data-agy-ad-running');
          rowsChanged = true;
        }
        var oldAura = row.querySelector(':scope > .agy-ad-row-aura');
        if (oldAura && oldAura.parentNode) oldAura.parentNode.removeChild(oldAura);
        var oldOrbit = row.querySelector('.agy-ad-star-orbit');
        if (oldOrbit && oldOrbit.parentNode) oldOrbit.parentNode.removeChild(oldOrbit);
        var oldBadge = row.querySelector('.agy-ad-model-badge');
        if (oldBadge && oldBadge.parentNode) oldBadge.parentNode.removeChild(oldBadge);
      }
    });

    if (runningIds.length) {
      maybeFetchSidecarModels(runningIds);
    }
    return rowsChanged;
  }

  var syncTimer = 0;
  var syncingNow = false;
  var lastSelectedRow = null;
  function syncAll(opts) {
    if (destroyed || syncingNow) return;
    syncingNow = true;
    try {
      syncHtmlAttributes();
      syncComposers();
      var rowsChanged = syncSidebarRows();
      if (!cfg.enabled || !cfg.dockEnabled) {
        dockState.hoveredEl = null;
        hidePillImmediate();
        if (dockState.rafId) {
          W.cancelAnimationFrame(dockState.rafId);
          dockState.rafId = 0;
        }
        return;
      }
      if (recomputeBlockingOverlay()) {
        hidePillImmediate();
        return;
      }
      var sb = getSidebarRoot();
      var curSel = sb ? sb.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]') : null;
      var selChanged = curSel !== lastSelectedRow;
      lastSelectedRow = curSel;
      var sbWidthNow = sb ? sb.getBoundingClientRect().width : 0;
      var sbCollapsed = sbWidthNow < 24;
      if (sbCollapsed) {
        hidePillImmediate();
        return;
      }
      if (rowsChanged || selChanged || (opts && opts.forceDock)) {
        dockState.dirtyRect = true;
        if (!dockState.hoveredEl) {
          returnDockToSelected();
        } else if (doc.contains(dockState.hoveredEl)) {
          startDockLoop();
        }
      }
    } finally {
      syncingNow = false;
    }
  }

  function scheduleSyncRunning() {
    if (destroyed || syncTimer) return;
    syncTimer = W.setTimeout(function () {
      syncTimer = 0;
      syncAll();
    }, 180);
  }

  var IGNORE_MUTATION_SELECTOR = [
    '.agy-ad-composer-aura',
    '.agy-ad-row-aura',
    '.agy-ad-star-orbit',
    '.agy-ad-model-badge',
    '[data-testid="planner-response-text"]',
    '[data-testid="agent-response"]',
    '[data-testid="user-message-bubble"]',
    '.monaco-editor',
    '.xterm',
  ].join(', ');

  // MutationObserver guarded against our own DOM additions and high-frequency token streaming
  var observer = new MutationObserver(function (mutations) {
    if (destroyed || syncingNow) return;
    for (var i = 0; i < mutations.length; i++) {
      var t = mutations[i].target;
      var el = t && t.nodeType === 1 ? t : (t && t.parentElement);
      if (el) {
        if (el.id === PILL_ID || (el.closest && el.closest(IGNORE_MUTATION_SELECTOR))) {
          continue;
        }
      }
      scheduleSyncRunning();
      break;
    }
  });

  if (doc.body) {
    observer.observe(doc.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-selected', 'data-cascade-id', 'data-testid'],
    });
  }

  function onKeyDown(e) {
    if (e.ctrlKey && e.altKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
      e.preventDefault();
      W.__agyAuroraDockStripped = true;
      if (boot.apiOrigin && boot.token && typeof W.fetch === 'function') {
        try {
          W.fetch(String(boot.apiOrigin).replace(/\/+$/, '') + '/api/strip', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Sidecar-Token': String(boot.token),
            },
            body: '{}',
            keepalive: true,
          }).catch(function () {});
        } catch (_) {}
      }
      api.destroy({ reason: 'hotkey' });
    }
  }

  doc.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
  doc.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
  doc.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
  doc.addEventListener('pointercancel', onPointerUp, { passive: true, capture: true });
  doc.addEventListener('focusin', onSidebarFocusIn, true);
  doc.addEventListener('scroll', onSidebarScrollOrResize, { passive: true, capture: true });
  if (doc.documentElement) {
    doc.documentElement.addEventListener('mouseleave', onWindowLeave, { passive: true });
  }
  W.addEventListener('blur', onWindowLeave, { passive: true });
  W.addEventListener('resize', onSidebarScrollOrResize, { passive: true });
  W.addEventListener('keydown', onKeyDown, true);

  var pollTimer = W.setInterval(syncAll, 1200);

  // Initial sync
  syncAll({ forceDock: true });

  var api = {
    version: VERSION,
    shaderVersion: VERSION,
    buildVersion: VERSION,
    applyConfig: function (nextCfg) {
      cfg = mergeConfig(nextCfg, cfg);
      syncAll({ forceDock: true });
      return cfg;
    },
    setTheme: function (theme) {
      if (!VALID_THEMES[theme]) return cfg.auraTheme;
      cfg = mergeConfig({ ...cfg, auraTheme: theme }, cfg);
      syncAll({ forceDock: true });
      return cfg.auraTheme;
    },
    updateModels: function (modelsMap) {
      ingestModelMap(modelsMap);
      syncSidebarRows();
      return Object.keys(modelCache).length;
    },
    status: function () {
      var runningRows = doc.querySelectorAll('div[data-testid="conversation-row-sidebar"][data-agy-ad-running="true"]').length;
      var runningComposers = doc.querySelectorAll('[data-agy-ad-running="true"]').length - runningRows;
      var stopOrbs = doc.querySelectorAll('button[data-testid="input-cancel-button"]').length;
      return {
        version: bootCompatVer,
        shaderVersion: bootCompatVer,
        buildVersion: VERSION,
        mounted: !destroyed,
        hasApiOrigin: Boolean(boot.apiOrigin && boot.token),
        auraTheme: cfg.auraTheme,
        config: cfg,
        pillPresent: Boolean(doc.getElementById(PILL_ID)),
        runningRows: runningRows,
        runningComposers: Math.max(0, runningComposers),
        stopOrbs: stopOrbs,
        cachedModelCount: Object.keys(modelCache).length,
      };
    },
    destroy: function (opts) {
      if (destroyed) return;
      destroyed = true;
      if (pollTimer) { W.clearInterval(pollTimer); pollTimer = 0; }
      if (syncTimer) { W.clearTimeout(syncTimer); syncTimer = 0; }
      if (dockState.rafId) { W.cancelAnimationFrame(dockState.rafId); dockState.rafId = 0; }
      if (dockState.sbResizeObs) {
        try { dockState.sbResizeObs.disconnect(); } catch (_) {}
        dockState.sbResizeObs = null;
        dockState.observedSbEl = null;
      }
      try { observer.disconnect(); } catch (_) {}
      doc.removeEventListener('pointermove', onPointerMove, true);
      doc.removeEventListener('pointerdown', onPointerDown, true);
      doc.removeEventListener('pointerup', onPointerUp, true);
      doc.removeEventListener('pointercancel', onPointerUp, true);
      doc.removeEventListener('focusin', onSidebarFocusIn, true);
      doc.removeEventListener('scroll', onSidebarScrollOrResize, true);
      if (doc.documentElement) {
        doc.documentElement.removeEventListener('mouseleave', onWindowLeave);
      }
      W.removeEventListener('blur', onWindowLeave);
      W.removeEventListener('resize', onSidebarScrollOrResize);
      W.removeEventListener('keydown', onKeyDown, true);
      removeOrphans();
      if (!(opts && opts.preserveStorage)) {
        try { delete W[API_KEY]; } catch (_) { W[API_KEY] = undefined; }
      }
      return { destroyed: true };
    },
  };

  W[API_KEY] = api;
  return { installed: true, version: VERSION, status: api.status() };
})();
