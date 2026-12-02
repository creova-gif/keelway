# Desktop Packaging — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Sources: `desktop/` (Tauri 2), `.github/workflows/release-*.yml`, `docs/engineering/DESKTOP_*.md`.

## Current state — honest

| Surface | Status |
|---|---|
| **Web app** (`/app` via FastAPI + `core/dev_app_dist`) | ✅ Primary, production-served |
| **Desktop shell** (`desktop/`, Tauri 2) | ⚠️ **Feasibility build** — verified on macOS arm64 2026-11-28; **not a shipped product** |
| Mobile companion | ✅ responsive contract landed (APP-078); RN offline read-only (MOB-003) |

## Tauri shell — what works

- Managed window over the **same** local runtime + `dev_app_dist` — no parallel UI/engine (ADR-0045/0047).
- Lifecycle: spawn Python runtime as sidecar on ephemeral loopback port with per-launch `keelway_*` token → poll `/health` (45s) → navigate webview to `/app?token=…` → SIGTERM/SIGINT reaps sidecar.
- `cargo build` → `target/debug/keelway-desktop`; runtime resolution `KEELWAY_PYTHON` → `.venv` → `python3`.
- CSP configured in `tauri.conf.json`; decorations off + overlay titlebar (matches `DesktopTitleBar.tsx`, `isDesktopApp` prop).

## Not yet packaged (per `desktop/README.md`)

- ❌ `tauri build` bundled `.app`/`.dmg` — icons are placeholders; bundling the Python runtime needs a sidecar-resource story (PyInstaller or vendored venv)
- ❌ OS keychain for provider creds (`tauri-plugin-keyring` TBD)
- ❌ Auto-update (`tauri-plugin-updater`)
- ❌ Code signing + notarization
- ❌ Terminal integration, notifications, deep-link registration
- ❌ Windows/Linux builds

## Release infrastructure that *does* exist

| Workflow | Purpose | Status |
|---|---|---|
| `release-gate-macos.yml` | Live-model release gate on macOS runners (tags/dispatch) — Ollama + `tests.release_live_gate`, fail-closed | ✅ active |
| `release-artifacts.yml` | Wheel + sdist + CycloneDX SBOM + SHA256SUMS + Sigstore cosign on `v*` tags | ✅ active |
| `release-pypi.yml` | PyPI publish | ✅ active |
| `ci.yml` | PR gates | ✅ active |

`scripts/build_release_bundle.py` exists for release bundling.

## §22 gate status

"Installation works on every advertised supported platform" — **NOT met for desktop**: web/CLI install works; desktop is feasibility-only. Either descope desktop from beta claims or complete the sidecar-bundling + signing work. This is a **P2** item per program priorities.
