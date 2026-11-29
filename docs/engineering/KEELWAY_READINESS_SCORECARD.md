# Keelway Dev-App — Enterprise Readiness Scorecard

> Final scorecard for the enterprise-readiness P0 sprint
> (KEEL-APP-090 → KEEL-APP-093, PRs #336/#337/#339). Scores reflect
> **verified** evidence only — see `KEELWAY_E2E_COVERAGE_MATRIX.md` for the
> requirement-to-evidence mapping. Honest gaps are listed, not hidden.

## Scores

| Area | Score | Basis |
| --- | --- | --- |
| URL routing & deep links | **9/10** | 12/12 views addressable, back/forward, refresh-safe, titles, invalid-route recovery — all automated + live-verified. -1: no per-agent deep link (no per-agent selection state exists in the data model — honest limitation, not a bug). |
| Error recovery & resilience | **9/10** | Per-view isolation + shell fallback + recovery actions, test-injected crashes verified. -1: live fault-injection via CDP not yet exercised end-to-end (suite covers it; CDP path documented). |
| Crash diagnostics & privacy | **10/10** | Local-only ring buffer, sanitization (creds/tokens/paths), user-initiated export, zero egress — asserted in tests. |
| Connectivity & continuity | **9/10** | Offline/online diagnostics + proven rehydration on reconnect (live `Network.emulateNetworkConditions` evidence). -1: no cross-tab offline state sync; execution continuity rests on backend-authoritative runs (documented, correct-by-design). |
| Keyboard & focus | **8/10** | F6 landmarks, ⌘1/⌘3, ⌘K, Escape, focus restore — automated + live CDP. -2: VoiceOver/NVDA screen-reader pass pending; focus-visible contrast unverified visually. |
| State management | **9/10** | URL-as-derived-state, authoritative rehydration, honest offline degradation. -1: no formal state-machine spec for view transitions (documented behavior, not modeled). |

**Overall: 9.0/10** — all P0 items verified with reproducible evidence;
residuals are named below.

## Remaining gaps (P1+)

1. **Screen-reader verification (VoiceOver/NVDA)** — requires a real SR pass;
   jsdom + CDP evidence is the automation ceiling. Recommend a manual
   VoiceOver run on macOS against the packaged app before enterprise sign-off.
2. **Focus-visible contrast** — tokenized focus rings exist; formal
   contrast-ratio check against `tokens.css` not yet run.
3. **Per-agent deep links** — requires per-agent selection state in the
   platform data model first.
4. **View-transition state spec** — informal; an XState-style spec would
   harden against regression as views grow.
5. **Cross-tab connectivity sync** — `BroadcastChannel` or storage-event
   sync; low value for a single-window dev app today.

## Evidence index

| Artifact | Location |
| --- | --- |
| Routing tests (11) | `dev-app/src/__tests__/url-routing.test.tsx` |
| Error boundary/diagnostics tests (9) | `dev-app/src/__tests__/error-boundaries.test.tsx` |
| Connectivity/focus tests (4) | `dev-app/src/__tests__/connectivity-and-focus.test.tsx` |
| Live CDP evidence (7 checks) | `docs/agent-operations/evidence/KEEL-APP-093/` |
| Route registry | `docs/engineering/KEELWAY_APPLICATION_ROUTE_REGISTRY.md` |
| Error recovery standard | `docs/engineering/KEELWAY_ERROR_RECOVERY_STANDARD.md` |
| Observability architecture | `docs/engineering/KEELWAY_OBSERVABILITY_ARCHITECTURE.md` |
| Task docs | `docs/agent-operations/tasks/KEEL-APP-09{0,1,2,3}.md` |

## Verification provenance

- Unit/integration: vitest **163/163** green on `main` post-merge chain;
  `tsc --noEmit` clean; `dev_app_dist` rebuilt per PR.
- Live: `verify-keelway` isolated stack (ephemeral port + token, isolated
  SQLite WAL, headless Chrome) — real `Input.dispatchKeyEvent` and
  `Network.emulateNetworkConditions` over CDP, 7/7 checks, teardown clean.
