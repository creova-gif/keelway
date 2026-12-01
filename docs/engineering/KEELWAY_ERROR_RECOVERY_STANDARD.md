# KEELWAY — ERROR RECOVERY STANDARD

> **Status**: IMPLEMENTED (KEEL-APP-092)
> **Scope**: `dev-app` unified 12-view application

## Boundary architecture

| Boundary | Covers | Fallback | Recovery actions |
|---|---|---|---|
| `Application shell` (outermost) | `DevAppShell` + modals + toasts | `ShellErrorFallback` — full-screen, role=alert | Reload app (agent executions unaffected — state re-fetched on launch) |
| Per-view (`<view> view`) | The active view canvas incl. lazy `Suspense` imports | `ViewErrorBoundary` default fallback — role=alert, sanitized message | Retry view · Return to IDE · Copy diagnostics |

- `resetKey = platformView` — navigating to another view clears the faulted boundary; the rail, palette, toasts and unrelated views stay functional through a single-view crash.
- Retry remounts children (`retryNonce` fragment key) — no navigation needed.
- Lazy-route failures: dynamic `import()` rejections inside `Suspense` propagate to the view boundary (the Suspense fallback only covers pending state).
- Async failures: `installGlobalDiagnostics()` taps `window.onerror` + `unhandledrejection` into the local diagnostics buffer (idempotent).

## Rules

- A render crash must never take the shell, rail, or unrelated views down.
- Fallback copy states impact honestly ("The rest of the app is unaffected") — no fake success.
- Displayed error text is sanitized (token/bearer/secret/path redaction, 240-char cap) before it reaches the DOM.
- User input is not deliberately cleared on crash; remount is the recovery trade-off for hard render faults.
- Errors are captured only into the local diagnostics buffer (see `KEELWAY_OBSERVABILITY_ARCHITECTURE.md`) — never sent externally.

## Fault injection

`globalThis.__KEELWAY_FAULT_VIEW__ = "<PlatformViewId>"` arms a render-time
fault for that view (test + CDP/live verification only — no shipping code path
triggers it). Used by `error-boundaries.test.tsx` to prove shell survival and
recovery navigation, and by the live-stack verification lane.

## Files

- `dev-app/src/components/shell/ViewErrorBoundary.tsx` — class boundary + default fallback + `ShellErrorFallback`
- `dev-app/src/App.tsx` — outer boundary, per-view boundary (`resetKey=platformView`), `installGlobalDiagnostics`, `FaultThrower`
- `dev-app/src/__tests__/error-boundaries.test.tsx` — 9 tests
