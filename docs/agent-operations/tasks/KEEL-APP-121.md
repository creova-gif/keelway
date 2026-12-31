# KEEL-APP-121 — Live-execution fallback epistemic honesty (Phase E finding E-1)

- **Status**: `READY_FOR_REVIEW`
- **Category**: `APP / PLATFORM / ZERO-DEMO`
- **Branch**: `fix/keel-app-121-runtime-api-fallback-honesty`
- **Agent**: Devin
- **Date**: 2026-12-31

## Objective & acceptance criteria

Phase E live verification of the P-10 journey (feature doc `live-execution-p10.md`)
proved that when the dev-app cannot reach the authenticated runtime API
(`401`/network), `platformRuntimeApi.ts` silently fabricates the whole execution
lifecycle client-side — run id, SSE events, `p10.held`, and on "approval" a
`p10.approved` + `run.completed` pair carrying a fabricated `receipt_sha256`
with the copy *"Mutation applied & signed Record receipt committed."* The
fabrication bypassed every honesty mechanism the repo already has
(`noteDataFallback()` status-bar counter, `simulated` SemanticBadge), violating
the epistemic-honesty invariant on the system's most sensitive artifact.

- [x] Fabricated streams/decisions register on the `Simulated data ×N` status-bar counter (`noteDataFallback()` exported from `lib/api.ts` and called on every fabrication path).
- [x] `startExecutionRunStream` / `postExecutionP10Decision` return `synthetic: boolean`; `LiveExecutionDrawer` renders a `simulated` SemanticBadge on synthetic runs.
- [x] `postExecutionP10Decision` no longer fabricates success on a real HTTP rejection (`res.status !== 0 && !res.ok`): returns `ok:false`, keeps the run at `awaiting_p10_approval`, zero events, explicit `role="alert"` error — an HTTP 403/404 can never again render "approved / mutation applied".
- [x] New `platform-runtime-fallback-honesty.test.ts` (3 tests) pins the contract.
- [x] `live-execution-p10.md` drive doc corrected for the redesigned UI and hardened with a required `db-query` persistence assertion.

## Files modified

- `dev-app/src/lib/api.ts` — export `noteDataFallback` (was module-private).
- `dev-app/src/lib/platformRuntimeApi.ts` — counter registration on fabrication paths, `synthetic` flags, honest HTTP-error branch on P-10 decisions.
- `dev-app/src/components/platform/LiveExecutionDrawer.tsx` — `simulated` badge state + `role="alert"` decision-error line.
- `dev-app/src/__tests__/platform-runtime-fallback-honesty.test.ts` — new (3 tests).
- `.cursor/skills/verify-keelway/features/live-execution-p10.md` — redesigned-UI navigation, fallback trap gotcha, required server-persistence assertion, no-UI-surface note for CLI-held runs.
- `core/dev_app_dist/` — rebuilt bundle.

## Tests executed & evidence

- `npx vitest run src/__tests__/platform-runtime-fallback-honesty.test.ts` — 3/3 passed.
- `npm run typecheck` (`tsc --noEmit`) — clean.
- `npx vitest run` (full) — 365/368; the 3 failures are confined to `unified-10view-platform.test.tsx` and **reproduce identically on `main`** (5 failures, same file, same modes: 20s timeouts + missing labels). Pre-existing environment flake, not caused by this diff; my new file is green.
- `npm run build` — dist rebuilt, 10.6s.
- Live evidence from the Phase E session (`/tmp/keelway-evidence-p10/`): drawer run `run_d6f07d6197` absent from `platform_execution_runs` while CLI run `run-f3f5b7ce13` was present — definitive proof the UI approval was client-side fiction before this fix.

## Known risks & follow-on

- Same fabrication pattern (`res.ok || res.status === 0` returning fabricated items) exists in `platformRuntimeApi`'s vault-secret and webhook functions (lines ~181, ~192, ~197, ~228) — sibling defect class, recommend KEEL-APP-122.
- `LiveExecutionDrawer` only attaches to runs it dispatches; a CLI/API-held run (`awaiting_p10_approval` in `platform_execution_runs`) has no UI approval surface — Phase E finding E-2, recommend KEEL-APP-123.
- `unified-10view-platform.test.tsx` env-sensitivity (timeouts/labels on fresh `npm ci` + Node 24) predates this branch.

## Next recommended action

Review + merge; then file KEEL-APP-122 (vault/webhook fabrication honesty) and KEEL-APP-123 (attach drawer/queue to server-held runs).
