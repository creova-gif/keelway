# KEEL-APP-092 — Error boundaries + privacy-preserving crash diagnostics

## Status: READY_FOR_REVIEW

P0 items from the enterprise-readiness sprint: isolated error boundaries with
safe recovery, and local-first crash diagnostics with zero egress.

- `dev-app/src/lib/diagnostics.ts` (new): bounded ring buffer (100 in-memory,
  50 persisted to `keelway.diagnostics` localStorage, hydrated across
  reloads); event types render-error/unhandled-rejection/window-error/
  route-failure/api-failure/stream-failure/reconnect; sanitization strips
  auth params, bearer/basic creds, `sk-*` keys, absolute paths (500-char
  messages, 8-frame stacks); `exportDiagnostics()` emits sanitized
  `keelway-diagnostics/v1` JSON — user-initiated only, **no network calls**
  (asserted in tests); `installGlobalDiagnostics()` taps window error +
  unhandledrejection, idempotent.
- `dev-app/src/components/shell/ViewErrorBoundary.tsx` (new): class boundary
  with `resetKey` auto-reset, `fallback` override, retry-nonce remount;
  default fallback (role=alert): sanitized message + Retry view / Return to
  IDE / Copy diagnostics; `ShellErrorFallback` for catastrophic shell faults
  (Reload app; honest note that agent executions continue in the runtime).
- `App.tsx`: outer `Application shell` boundary; per-view boundary
  (`resetKey=platformView` — a view crash leaves rail/palette/unrelated
  views functional, navigation clears it); `installGlobalDiagnostics` on
  mount; `__KEELWAY_FAULT_VIEW__` fault-injection global (test/CDP only) +
  `FaultThrower`.
- `core/dev_app_dist` rebuilt.

Evidence: tsc clean; `error-boundaries.test.tsx` 9/9 (isolation, sanitization
in DOM + buffer, resetKey recovery, retry-without-navigation, redaction,
export-no-fetch, unhandledrejection tap, App-level injected marketplace fault
with surviving navigation, Return-to-IDE recovery); full suite 159/159.
Docs: `KEELWAY_ERROR_RECOVERY_STANDARD.md`, `KEELWAY_OBSERVABILITY_ARCHITECTURE.md`.

Bundle impact: main chunk 539.6 → 545.5 kB uncompressed (+6 kB).
