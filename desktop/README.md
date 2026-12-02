# Keelway Desktop (feasibility)

Tauri 2 shell around the **same** local runtime + `core/dev_app_dist` —
no parallel UI (ADR-0047). Status: **feasibility build**, verified on
macOS arm64. `tauri build` now produces a self-contained `.app`/`.dmg`
with the Python runtime bundled (see "Packaged build" below). Not a
shipped product — unsigned/ad-hoc.

## What works (verified 2026-12-02)

- `cargo build` produces `target/debug/keelway-desktop`
- Launch → ephemeral loopback port + per-launch `keelway_*` token →
  spawns runtime sidecar → polls `/health` (45s budget) → navigates
  webview to `/app?token=…`
- SIGTERM/SIGINT → sidecar reaped (signal-hook safety net +
  `RunEvent::Exit`); no orphaned runtimes
- **Packaged**: `npx tauri build` → `Keelway.app` (64.55 MB) +
  `Keelway_0.1.0_aarch64.dmg`; verified launch → `/health` 200,
  `/app` 200, sidecar reaped on quit

## Packaged build (runtime sidecar)

The `.app` bundles a PyInstaller-frozen `keelway-runtime` — no Python
install or repo checkout needed on the target machine.

```bash
./desktop/scripts/build-runtime.sh   # → desktop/runtime-dist/ (gitignored)
cd desktop && npx tauri build        # → target/release/bundle/{app,dmg}
```

- Entry: `desktop/runtime/keelway_runtime_entry.py` (uvicorn + `core.main:app`)
- Spec: `desktop/runtime/keelway-runtime.spec` — **onedir** (onefile's
  bootloader forks a child that orphans on kill); bundles
  `dev_app_dist`/`studio`/`web-console` as data
- Build-only dep: `desktop/requirements-build.txt` (`pyinstaller==6.16.0`,
  not a runtime dep)
- Resolution order in `main.rs`: `KEELWAY_RUNTIME_BIN` env →
  `Resources/runtime/keelway-runtime` (packaged) → dev `python -m uvicorn`
- `KEELWAY_PYTHON` (dev only): repo `.venv`/`venv` → `python3`;
  build needs a venv with project deps + `uv pip install -r desktop/requirements-build.txt`

## Not yet

- Code signing + notarization (needs Apple Developer account; artifacts
  are ad-hoc signed → Gatekeeper warning on other machines)
- Real app icons (placeholders), OS keychain for provider creds
  (`tauri-plugin-keyring` TBD)
- Auto-update (`tauri-plugin-updater`), deep-link registration
- Sidecar log redirection (stdout/stderr piped but unread)
- Windows/Linux builds; `tauri.conf.json` identifier `dev.keelway.app`
  ends in `.app` (cosmetic warning, conflicts w/ bundle extension)

## Dev loop

```bash
cd desktop/src-tauri && cargo run        # dev window + sidecar
cargo check                              # typecheck
```

See `docs/engineering/DESKTOP_DISTRIBUTION.md` for the strategy,
`docs/engineering/DESKTOP_IMPLEMENTATION_REPORT.md` for evidence, and
`docs/agent-operations/tasks/KEEL-DESKTOP-001.md` for this slice.
