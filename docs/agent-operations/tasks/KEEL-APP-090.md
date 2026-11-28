# KEEL-APP-090 — Per-OS desktop window chrome (page 11 "T-E")

## Status: COMPLETED

Implements the owner-signed-off 2026-11-23 direction (deliberate override of
page 11's "never ships OS-specific chrome" rule): native window chrome per OS.

- `DesktopTitleBar.tsx` (new): renders only inside the Tauri shell
  (`window.__TAURI__` present) or when previewed via `?chrome=macos|windows|linux`.
  - macOS: keeps **real native traffic lights** (`titleBarStyle:"Overlay"` +
    `hiddenTitle` in tauri.conf) — component supplies drag region + centered
    title with left padding to clear the lights
  - Windows/Linux: frameless + custom caption grammar — minimize /
    maximize-restore / close buttons wired to `window.__TAURI__.window`
    `getCurrentWindow()` globals (zero new npm deps; `withGlobalTauri:true`)
  - `data-tauri-drag-region` on the strip (Tauri's native drag mechanism)
- `tauri.conf.json`: `decorations:false`, `titleBarStyle:"Overlay"`,
  `hiddenTitle:true`, `withGlobalTauri:true`; bundle targets expanded
  `["dmg","app"]` → `["dmg","app","nsis","deb","appimage"]` (Windows NSIS
  installer + Linux deb/AppImage) per the signed-off per-OS direction
- `core/dev_app_dist` rebuilt — the Tauri `frontendDist` must carry the new
  component for it to appear in packaged builds

Evidence: tsc clean; dedicated `desktop-titlebar.test.tsx` — renders-null in
web, macOS grammar (no caption buttons), Windows caption buttons, real
`__TAURI__.window` wiring; 139/139 suite.
