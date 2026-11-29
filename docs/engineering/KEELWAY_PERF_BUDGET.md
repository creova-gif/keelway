# Keelway Dev-App Performance Budget

> Measured on the packaged production build (`dev_app_dist`) served by the real
> Keelway backend on loopback, driven over raw CDP (`Performance.getMetrics`,
> `Network.enable` transfer accounting, `Input.dispatchKeyEvent`).
> Evidence: `docs/agent-operations/evidence/KEEL-APP-095/` (driver script +
> `p1-evidence.json`, 22/22 checks green). Reproduce: launch
> `control-keelway launch --state-dir <dir>` then `node kw-p1-evidence.mjs`.

## Budgets vs measured (2026-12-14, @ d727222)

| Metric | Budget | Measured | Status |
| --- | --- | --- | --- |
| TTFB (loopback, packaged) | < 200ms | 8ms | PASS |
| DOM interactive | < 500ms | 16ms | PASS |
| DOM complete | < 1s | 93ms | PASS |
| First Contentful Paint | < 1.8s | 136ms | PASS |
| Largest Contentful Paint | < 2.5s (CWV "good") | 136ms | PASS |
| Total wire weight (initial) | < 1.5MB | 684KB / 6 assets | PASS |
| JS heap after 12-view sweep | < 100MB | 10.7MB | PASS |

## Asset breakdown (wire bytes)

| Asset | Bytes | Notes |
| --- | --- | --- |
| `index-*.js` (main chunk) | 546,665 | React + Radix + app; gzip not applied on loopback static serve |
| `inter-latin-wght.woff2` | 48,556 | variable font |
| `jetbrains-mono-latin-wght.woff2` | 40,704 | variable font |
| `index-*.css` | 33,164 | full design system |
| `TasksWorkspace-*.js` | 28,875 | lazy chunk — proof code-splitting works |
| `CalloutBanner-*.js` | 1,985 | lazy chunk |

## Measurement caveats (honest)

- **Loopback only.** Numbers describe the packaged build on the same machine,
  not WAN conditions. Tauri ships the same dist, so this is the production path
  for the desktop product.
- **LCP under synthetic input is unreliable** — untrusted clicks keep updating
  the LCP candidate. All paint metrics here are captured on a fresh
  `Page.navigate` before any interaction.
- **TBT/INP not measured.** The app is idle-bound between user actions; the
  12-view synthetic sweep completed in ~12s wall-clock with no dropped input,
  which is the practical signal for this UI. A long-task instrumentation pass
  is future work if real jank reports appear.
- **Heap floor is honest.** 10.7MB after traversing all 12 views indicates no
  obvious leak class in the shell. `performance.memory` is coarse (+/- GC
  timing); treat as order-of-magnitude, not precision.

## Resilience budget (backend-kill drill, same run)

| Check | Result |
| --- | --- |
| API after `SIGTERM` on server PID | `network-fail` (fetch rejects, honest) |
| Command palette (`⌘K`) | opens, fully client-side |
| View navigation | works — SPA does not depend on live backend for chrome |
| `api-failure` diagnostic via real api.ts path (`Alt+A` → `toggleAirGap`) | recorded, scope sanitized to `<path>` |
| Degraded view render | honest fallback content, no blank screen |

This is the differentiator: the SPA is a real client-side application shell —
backend death degrades data, not the workspace.
