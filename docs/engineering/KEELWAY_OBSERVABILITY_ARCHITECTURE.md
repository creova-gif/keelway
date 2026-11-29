# KEELWAY — OBSERVABILITY ARCHITECTURE (LOCAL-FIRST)

> **Status**: IMPLEMENTED — local diagnostics tier (KEEL-APP-092)
> **Scope**: `dev-app` unified 12-view application

## Design

Keelway is sovereign/local-first: crash diagnostics must not egress. The
`dev-app/src/lib/diagnostics.ts` module implements a privacy-preserving
local diagnostics pipeline:

- **Bounded ring buffer** — 100 events in memory; last 50 mirrored to
  `localStorage["keelway.diagnostics"]` best-effort (private-mode tolerant,
  hydrated on next launch so crashes survive reloads).
- **Event types** — `render-error`, `unhandled-rejection`, `window-error`,
  `route-failure`, `api-failure`, `stream-failure`, `reconnect`.
- **Global taps** — `installGlobalDiagnostics()` wires `window.onerror` +
  `unhandledrejection`; `ViewErrorBoundary.componentDidCatch` records
  render faults with the boundary scope.
- **Sanitization before storage or display** — auth params (`token=`,
  `key=`, `secret=`, `authorization=`, `nonce=`), bearer/basic credentials,
  `sk-*` keys, and absolute file paths are redacted; messages capped at
  500 chars, stacks at 8 frames/1200 chars.
- **Zero egress** — no `fetch`, beacon, or third-party import anywhere in
  the module. Export is user-initiated only: `exportDiagnostics()` returns
  sanitized JSON (`keelway-diagnostics/v1`), surfaced through the "Copy
  diagnostics" action in error fallbacks.

## Modes

| Mode | Status |
|---|---|
| Local diagnostics (this) | Implemented — default, always on, offline-safe |
| Self-hosted export | Planned — user-configured endpoint, opt-in |
| External telemetry | Not implemented — would require explicit owner consent + a documented redaction contract |

## Non-goals

- No automatic crash reporting, no mandatory monitoring dependency.
- No prompts, repository contents, credentials, or agent outputs in events —
  events carry type + scope label + sanitized message/stack only.

## Remaining gaps

- Backend-correlation ids (frontend event ↔ runtime trace) not yet issued.
- Route-failure/api-failure/stream-failure emitters exist as event types;
  emit calls land with the network-reconnection and streaming-recovery work.
