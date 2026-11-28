# Keelway Desktop (feasibility)

Tauri 2 shell around the **same** local runtime + `core/dev_app_dist` —
no parallel UI (ADR-0047). Status: **feasibility build**, verified on
macOS arm64. Not a shipped product.

## What works (verified 2026-11-28)

- `cargo build` produces `target/debug/keelway-desktop`
- Launch → ephemeral loopback port + per-launch `keelway_*` token →
  spawns `python3 -m uvicorn core.main:app` sidecar → polls `/health`
  (45s budget) → navigates webview to `/app?token=…`
- SIGTERM/SIGINT → sidecar reaped (signal-hook safety net +
  `RunEvent::Exit`); no orphaned runtimes
- Runtime resolution: `KEELWAY_PYTHON` env → repo `.venv`/`venv` →
  system `python3`

## Not yet

- `tauri build` (bundled .app/.dmg) — icons are placeholders; bundling
  the Python runtime needs a sidecar-resource story (PyInstaller binary
  or vendored venv)
- OS keychain for provider creds (plugin chosen: `tauri-plugin-keyring` TBD)
- Auto-update (tauri-plugin-updater), code signing + notarization
- Terminal integration, notifications, deep-link registration
- Windows/Linux builds

## Dev loop

```bash
cd desktop/src-tauri && cargo run        # dev window + sidecar
cargo check                              # typecheck
```

See `docs/engineering/DESKTOP_DISTRIBUTION.md` for the strategy and
`docs/engineering/DESKTOP_IMPLEMENTATION_REPORT.md` for evidence.
