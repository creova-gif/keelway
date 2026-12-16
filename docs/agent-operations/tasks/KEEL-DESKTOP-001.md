# KEEL-DESKTOP-001 — Packaged runtime sidecar + first .app/.dmg build

**Status**: READY_FOR_REVIEW · **Branch**: `feat/desktop-001-runtime-bundle` (stacked on `feat/sec-069-ws-ticket` / PR #406) · **Agent**: Devin · **Date**: 2026-12-02

## Objective

Close the desktop-packaging gap named in `docs/audits/frontend-v2/DESKTOP_PACKAGING.md`: produce a real downloadable macOS artifact — `Keelway.app` + DMG — whose Python runtime ships **inside the bundle** (no Python install, no repo checkout required).

## What shipped

| Piece | File(s) | Detail |
|---|---|---|
| PyInstaller entry | `desktop/runtime/keelway_runtime_entry.py` | Runs `core.main:app` under uvicorn on argv port; imports app object directly (frozen-safe) |
| PyInstaller spec | `desktop/runtime/keelway-runtime.spec` | **Onedir** build; `collect_submodules("core"/"uvicorn"/"fastapi")` + hidden imports for lazy deps (`aiosqlite`, `websockets`, `httptools`, …); bundles `core/dev_app_dist`, `core/studio`, `web-console` as data preserving repo-relative layout so `Path(__file__).parent / "dev_app_dist"` keeps working frozen |
| Build script | `desktop/scripts/build-runtime.sh` | Repo-root relative; `KEELWAY_PYTHON` override → `.venv`/`venv` → `python3`; outputs `desktop/runtime-dist/keelway-runtime/` (gitignored) |
| Build-only deps | `desktop/requirements-build.txt` | `pyinstaller==6.16.0` — **not** in `requirements.txt`/lock (build tool only) |
| Shell packaged mode | `desktop/src-tauri/src/main.rs` | `bundled_runtime_bin()`: `KEELWAY_RUNTIME_BIN` env override → `Resources/runtime/keelway-runtime` (onedir binary; `_internal/` sibling layout verified) → dev fallback (`python -m uvicorn` + repo root). Window title shows `(bundled)` vs `(dev)` |
| Bundle config | `desktop/src-tauri/tauri.conf.json` | `frontendDist` fixed `../core` → `../../core/dev_app_dist` (was never buildable); `bundle.resources` map `"../runtime-dist/keelway-runtime/": "runtime/"` — **directory sources require trailing `/`**; array form lands under `_up_/` (avoided) |

## Verified evidence (this machine, macOS arm64)

- `desktop/scripts/build-runtime.sh` → `keelway-runtime` onedir, **61 MB** total
- Direct binary smoke: `/health` 200, `/app` 200, hashed JS asset 200, real SPA HTML
- `npx tauri build --bundles app,dmg` → `Keelway.app` (64.55 MB) + `Keelway_0.1.0_aarch64.dmg` (31 MB)
- `.app` launch → spawns `Contents/Resources/runtime/keelway-runtime <port>` as **single process**; `/health` 200 with per-launch token
- `kill <desktop pid>` → **sidecar reaped, no orphan** (see finding below)

## Findings fixed during bring-up

1. **Onefile orphan bug**: PyInstaller onefile bootloader forks a child; `child.kill()` killed only the parent → orphaned runtime kept listening. **Fixed by switching to onedir** (in-process app, single PID).
2. **Missing hidden import**: `aiosqlite` (SQLAlchemy dialect lazy import) crashed frozen boot — added to spec hiddenimports.
3. **Tauri resource map**: directory source without trailing `/` → `Not a directory (os error 20)`; array form preserved `../` as `_up_/` prefix.

## Known limitations / next slices

- **Unsigned/ad-hoc**: no Developer ID cert, no notarization — Gatekeeper will warn on other machines. Needs Apple Developer account ($99/yr) + `APPLE_SIGNING_IDENTITY`/notary credentials in CI.
- **Icons are placeholders** — need real Keelway icon set (ties into V3 brand work).
- **Auto-update** (`tauri-plugin-updater`), **keychain** (`tauri-plugin-keyring`), deep links, Windows/Linux builds — still open per `desktop/README.md`.
- `KEELWAY_PYTHON` must point at a venv with project deps + PyInstaller for local runtime builds; CI needs a pinned build job.
- Sidecar stdout/stderr still piped-but-unread (pre-existing; uvicorn `log_level=warning` keeps it small — log-file redirection is a follow-up).
- `/Applications/Keelway.app` on this machine is an **older installed copy** — the new build is verified from the worktree bundle path only.

## Handoff

```markdown
### TASK HANDOFF RECORD
- TASK ID: KEEL-DESKTOP-001
- STATUS: READY_FOR_REVIEW
- BRANCH: feat/desktop-001-runtime-bundle (stacked on PR #406)
- NEXT: signing/notarization credentials decision; real icons; updater plugin; then V3 program P0 functional-integrity audit
```
