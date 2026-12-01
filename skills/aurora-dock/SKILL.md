---
name: aurora-dock
description: Open, configure, or control the Aurora Dock (极光磁吸) UI plugin for Antigravity — 120fps magnetic floating sidebar dock pill, running composer rainbow flow aura, prism stop orb, and spinning star-orbit + live model badge on running sidebar conversations.
---

# Aurora Dock (`agy-aurora-dock`)

`agy-aurora-dock` enhances Antigravity's left sidebar, running composer, and cancel orb using Zero-Enable Ephemeral CDP (no modifications to `app.asar`).

## Control Surfaces

- Sidecar Studio pane: [Aurora Dock](sidecar://agy-aurora-dock/aurora_dock/)
- Plugin management page: [Aurora Dock](customization://agy-aurora-dock)
- Emergency strip hotkey inside Antigravity window: `Ctrl+Alt+Shift+A`

## CLI Controls (`cli.mjs`)

Run from the installed plugin directory (`~/.gemini/config/plugins/agy-aurora-dock` on macOS/Linux or `%USERPROFILE%\.gemini\config\plugins\agy-aurora-dock` on Windows):

```bash
# Inspect CDP reachability, mounted status, and recent SQLite models
node cli.mjs status [--json]

# Run environment & CDP diagnostics
node cli.mjs doctor [--json]

# Inject Aurora Dock into all active Antigravity workbench windows
node cli.mjs inject

# Strip Aurora Dock cleanly from all active windows
node cli.mjs strip

# Reset config to defaults and re-inject
node cli.mjs reset
```
