# Desktop Distribution Strategy

> Reality check first: **no desktop application exists.** `dev-app/` is a
> Vite+React bundle (`core/dev_app_dist`) served by the local runtime — the
> UI layer is real; the shell is not. This doc picks the shell and phases
> the rollout. Claims of platform support require a verified install + run.

## 1. Framework evaluation

| | Tauri | Electron | Native (Swift/Win) | Keep web-served only |
|---|---|---|---|---|
| Runtime isolation | webview + Rust backend; least-privilege IPC | full Chromium+Node, wide API surface | best | n/a |
| Memory | low (~system webview) | high (bundled Chromium) | lowest | zero install |
| Local process mgmt | sidecar pattern fits our Python runtime | node backend, awkward for Python sidecar | trivial | runtime must be installed separately |
| Terminal integration | via runtime API | via pty libs | best | browser can't own a pty |
| Signing/notarize | standard (codesign+notarize) | standard | standard | n/a |
| Dev complexity | Rust glue + existing UI unchanged | port UI to node-electron | 3 codebases | none |
| Fit for Keelway | **best** — UI ships unmodified, runtime runs as sidecar | heavier port of same UI | too costly | blocks "Download Keelway" story |

**Recommendation: Tauri.** The dev-app needs zero rewrites; the Python
runtime ships as a versioned sidecar the shell starts/stops; OS keychain
access (CREDENTIAL_MANAGEMENT target) comes via Tauri plugins. Electron is
rejected on memory + surface area; fully native rejected on 3× codebase cost.

## 2. Phased rollout

| Phase | Platform | Gate |
|---|---|---|
| 1 | macOS Apple Silicon (arm64) | signed + notarized DMG; install→`keelway doctor`→first task verified |
| 2 | Linux (deb/AppImage) | same verified on a clean VM |
| 3 | Windows | codesign cert acquisition (owner); verified clean-VM install |
| 4 | macOS Intel | only if demand justifies a second CI lane |

## 3. Distribution requirements

- Signed installers, macOS notarization, checksums published per release.
- Auto-update via the framework's updater (stable + beta channels); signed
  update manifests; rollback = reinstall of previous version (runtime
  tolerates older binary on same store — forward-migration only rule).
  - **Wired (25.23)**: `tauri-plugin-updater` is registered in
    `desktop/src-tauri` with `bundle.createUpdaterArtifacts` and a minisign
    `pubkey` in `tauri.conf.json`. The matching private key lives at
    `~/.tauri/keelway-updater.key` on the release machine — **never
    committed**; CI must inject `TAURI_SIGNING_PRIVATE_KEY` (+ optional
    `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) at bundle time.
  - **Update endpoint**: `…/releases/latest/download/latest.json` on the
    `creova-gif/keelway` repo — each release must upload the `latest.json`
    manifest + per-platform `.sig` artifacts the bundler emits.
  - **UI**: Settings → Desktop Updates (25.23) — branded check dialog,
    signature-verified badge, download progress, install-and-relaunch; all
    non-desktop / unconfigured / check-failure states reported honestly.
- Runtime sidecar versioned with the app; `keelway dev` inside the shell
  is the same server the standalone CLI talks to — interop comes free via
  `/v1/*` (see PRODUCT_ECOSYSTEM §3).
- Uninstall removes app + runtime, leaves `~/.keelway` and all user source
  (ONBOARDING_OFFBOARDING matrix).

## 4. Interim story (beta without desktop)

Shipping "CLI + dev-app in the browser" is viable for beta: brew install →
`keelway dev` → browser opens the dev-app. The website must phrase the CTA
as **Install** until a signed desktop binary exists (WEBSITE_STRATEGY §2).
