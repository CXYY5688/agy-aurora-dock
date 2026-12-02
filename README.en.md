<div align="center">

<img src="assets/logo.svg" alt="Aurora Dock Logo" width="84" />

# Aurora Dock · 极光磁吸 (`agy-aurora-dock`) · `v0.3.1`

**Zero-Enable Ephemeral CDP UI Enhancement Plugin for Google Antigravity**

120fps Magnetic Floating Dock · 4 Optical Aura Themes · 3 Spring Physics Presets · 3D Prism Stop Orb · Running Star-Orbit & Live SQLite Model Badge

[简体中文](./README.md) · **English** · [MIT License](./LICENSE)

</div>

---

## ✨ Features

- **120fps Magnetic Floating Sidebar Dock (`dockEnabled`)**
  - GPU-composited floating pill with pointer-reactive sheen and zero `backdrop-filter` overhead, driven by fixed `240Hz` substepped spring integration.
  - Three distinct physics presets:
    - `silky`: Smooth, critically damped liquid glide with zero bounce.
    - `snappy`: High-stiffness magnetic lock with crisp settling.
    - `bouncy`: Under-damped jelly bounce with velocity squash, overshoot catch-up, and reversal braking.
- **4 Optical Aura Themes (`auraTheme`)**
  - `comet` (default), `siri`, `aurora`, and `prism`, with live adjustable flow speed (`0.5× – 2.5×`) and outer glow intensity (`0.15 – 0.85`).
- **Running Composer Rainbow Flow Aura (`composerAuraEnabled`)**
  - Illuminates an animated spectral border around the active chat composer strictly while tasks are running.
- **3D Prism Stop Orb (`prismOrbEnabled`)**
  - Transforms the active cancel button into a counter-rotating crystalline prism orb.
- **Sidebar Star-Orbit + Live SQLite Model Badge (`sidebarRunEnabled`)**
  - Uses Node.js built-in `node:sqlite` (read-only / immutable) to decode conversation Protobuf `gen_metadata` and display a spinning dual star-orbit alongside the live underlying model badge on running sidebar conversations.
- **Zero-Enable Ephemeral CDP Architecture**
  - **Never modifies `app.asar`**, **never writes `~/.gemini/config/config.json`**, and **never force-kills Antigravity**.
  - Connects over loopback CDP to evaluate or sync state and immediately closes the WebSocket, coexisting cleanly with other UI plugins such as `agy-wallpaper-prism`.
- **Dedicated Sidecar Control Studio & Emergency Strip Hotkey**
  - Visual Auxiliary Pane studio with live optical gradient preview strip, per-module switches, live window mount counts, and one-click Reset to Defaults.
  - Press **`Ctrl + Alt + Shift + A`** in any workbench window to immediately strip all injected visuals.

---

## 📦 Installation & Requirements

> Requires **Node.js >= 22.0.0** (uses built-in `node:sqlite` and native `WebSocket`; zero external npm dependencies).

1. **Via AGY Market**: Search **Aurora Dock** in AGY Market or paste `https://github.com/CXYY5688/agy-aurora-dock` into **Add URL**.
2. **Manual**: Clone or extract into `%USERPROFILE%\.gemini\config\plugins\agy-aurora-dock` (Windows) or `~/.gemini/config/plugins/agy-aurora-dock` (macOS/Linux).
3. Ensure Antigravity exposes its local CDP port (`DevToolsActivePort` or `--remote-debugging-port=9339`), then open **Aurora Dock** from the right Sidebar.

---

## 🛠️ CLI Reference (`cli.mjs`)

```bash
node cli.mjs status [--json]   # Check CDP reachability, mounted windows, and SQLite models
node cli.mjs doctor [--json]   # Run full environment & CDP diagnostics
node cli.mjs inject            # Inject into all active Antigravity workbench windows
node cli.mjs strip             # Cleanly strip all injected visuals
node cli.mjs reset             # Restore default configuration and re-inject
```

---

## 📝 Changelog

### `v0.3.1`
- **Fixed stale sidebar model badge & decimal version truncation**:
  - Added `turnIdx`-baseline arbitration between the foreground model selector and SQLite `gen_metadata`, preventing stale previous-turn rows from overwriting a newly switched model before the new turn persists.
  - Fixed `readForegroundModel()` `aria-label` parsing so dotted version names (`Claude Sonnet 5.5 Medium`, `Gemini 3.1 Pro High`) are no longer truncated at `.`.

### `v0.3.0`
- Added `cli.mjs doctor` / `reset` with `--json`, live optical preview strip and mounted window counters in `studio.html`, and full AGY Market metadata.

---

## 📄 License

[MIT License](./LICENSE)
