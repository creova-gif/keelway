# Desktop Implementation Report — Tauri Feasibility

> KEEL-PROD-044 Sprint 02. Status: **FEASIBILITY VERIFIED** on macOS arm64 —
> a real binary launches, spawns the runtime sidecar, serves health, and
> reaps it on exit. **No production desktop app exists yet.**

## Baseline discovery

`cli.py --desktop` exists but is **Chrome app-mode** only
(`_launch_desktop_window` → `chrome --app=<url>`) — a window frame, not an
application: no sidecar lifecycle, no keychain, no installable artifact,
no updater. Confirmed: Tauri wrap is the correct path per ADR-0047.

## What was built

`desktop/` — Tauri 2 app, `src-tauri/` Rust shell:

- **Sidecar lifecycle**: `pick_port()` (ephemeral `:0` bind→release) →
  per-launch `keelway_*` token → `spawn_sidecar()` runs
  `python3 -m uvicorn core.main:app --host 127.0.0.1 --port <p>` with
  `KEELWAY_API_TOKEN` env → `wait_healthy()` polls `/health` over a raw
  socket with the bearer (45s budget, 250ms poll) → `window.navigate()`
  to `/app?token=<token>`.
- **Python resolution**: `KEELWAY_PYTHON` env → repo `.venv`/`venv` →
  `python3`. Uses the SAME runtime — no parallel engine.
- **Reaping**: `RunEvent::Exit` (graceful) + `signal-hook` SIGTERM/SIGINT
  handler (forced) — fixes the orphan found in first launch test.
- **CSP** allows loopback origins only; window 1440×900 min 960×620.
- `runtime_info` Tauri command exposes port/url/pid to the webview for
  future status surfaces.

## Verified

| Check | Result |
|---|---|
| `cargo check` / `cargo build` | clean, 412-crate lock, rustc 1.100 |
| Launch → sidecar spawn | `python3 -m uvicorn core.main:app :63138` alive |
| `GET /health` | 200 |
| SIGTERM | sidecar reaped — `PASS: sidecar reaped on SIGTERM` |
| UI | `core/dev_app_dist` served by the sidecar; webview navigates to it |

## Gaps before `tauri build`/release

1. **Runtime bundling**: sidecar needs a Python + deps story —
   PyInstaller-frozen `keelway-runtime` binary, or vendored venv resource.
   Dev-mode assumes a repo checkout; that must go away for installable DMG.
2. Icons are generated placeholders (KDS accent tile) — need real assets.
3. Keychain: `tauri-plugin-keyring` for provider keys (CREDENTIAL_MANAGEMENT).
4. Updater: `tauri-plugin-updater` + signed manifests + channels.
5. Signing/notarization: Developer ID cert (founder), `xcrun notarytool`.
6. Deep links (`keelway://`) for future device-auth return path.
7. Terminal integration + crash recovery (respawn sidecar on death).
8. Windows/Linux configs (phase 2/3 per DESKTOP_DISTRIBUTION.md).

## Decision gate

Feasibility CONFIRMED — the wrap approach works with zero changes to the
runtime or dev-app. Ship-gate stays closed until an installable,
signed DMG passes `BETA_RELEASE_CHECKLIST.md` §Desktop.
