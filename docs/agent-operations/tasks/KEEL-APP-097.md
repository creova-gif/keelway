# KEEL-APP-097 — Cross-Tab Air-Gap Sync + View-Transition State Spec

- **Status**: READY (PR pending)
- **Agent**: Devin
- **Date**: 2026-12-14
- **Branch**: `feat/app-097-cross-tab-sync`

## Objective & acceptance criteria

- [x] Cross-tab air-gap posture sync: one tab toggles air-gap → all sibling
      tabs adopt posture without calling the API (`src/lib/crossTabSync.ts`;
      BroadcastChannel `"keelway.app-state"`; same-tab filtered via `origin`;
      publish fires only on server-reconciled success inside
      `handleToggleAirGap`).
- [x] Sibling adoption is observable: `cross-tab` diagnostic event (new
      `DiagnosticEventType`) + polite live-region announcement; egress state +
      `airGapLockedRef` updated so status bar shows `Air-gapped · verified`.
- [x] Formal view-transition spec: `docs/engineering/KEELWAY_VIEW_TRANSITION_SPEC.md`
      — states (view axis + overlay axis), context params, transitions
      (nav/boot/pop/recover), guards, invariants, non-goals.
- [x] Tests: 3 new in `cross-tab-sync.test.tsx` (jsdom lacks BroadcastChannel —
      `FakeBroadcastChannel` stub shares a bus across instances to simulate
      tabs; `vi.resetModules` + distinct `TAB_ID`s for the second tab).
- [x] Scorecard: connectivity 9→10, state-mgmt 9→10, overall 9.6→9.8.

## Files

- `dev-app/src/lib/crossTabSync.ts` — new module (~70 lines); `airGapChannel()`
  retries on null so late-registered globals work.
- `dev-app/src/App.tsx` — publish on reconciled toggle success; subscribe effect.
- `dev-app/src/lib/diagnostics.ts` — `"cross-tab"` event type.
- `dev-app/src/__tests__/cross-tab-sync.test.tsx` — new (3 tests).
- `docs/engineering/KEELWAY_VIEW_TRANSITION_SPEC.md` — new spec.
- `docs/engineering/KEELWAY_READINESS_SCORECARD.md` — 9.6→9.8.
- `core/dev_app_dist/` — rebuilt bundle.

## Verification

- `npx vitest run src/__tests__/cross-tab-sync.test.tsx`: 3/3
- `npx vitest run` (full): 171/171 — `phase5-runtime-vault-rbac` flaked once
  under parallel workers ("Stream Live DAG" not found after Automation nav;
  lazy-chunk timing). Passed isolated and on full-suite re-run — same flake
  signature observed during KEEL-APP-096; pre-existing, not a regression.
- `npx tsc --noEmit`: clean.

## Live evidence (post-merge follow-up)

`evidence/KEEL-APP-097/cross-tab-live.mjs` — real second tab opened via CDP
`Target.createTarget` on the same verify-stack origin; trusted `Alt+A` in
tab 1 → real `toggleAirGap` API path → server-reconciled publish → tab 2
adopted posture with no API call (`cross-tab` diagnostic + status bar),
and the unlock propagated bidirectionally. 7/7 checks.

## Known residuals

- Cross-tab sync covers air-gap posture only (the security-relevant
  fail-closed case). View/task state is deliberately NOT synced — tabs are
  independent windows by design.
- Transport is BroadcastChannel-only (universal in modern browsers); no
  localStorage fallback — documented here since the design sketch
  mentioned one that was simplified out of the shipped code.
