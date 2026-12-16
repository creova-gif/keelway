# KEEL-APP-104 — No-code blueprint truthfulness

| Field | Value |
|---|---|
| Status | READY_FOR_REVIEW |
| Priority | P0 |
| Branch | `feat/app-104-nocode-blueprint-truth` |
| Program | Frontend Engineering, UX Remediation & Production Readiness V2.0 (§10–§11) |
| Stacked on | `feat/app-103-real-task-queue` (PR #384) |

## Objective

`compile_nocode_blueprint` already persists a real PRD + sprint issues + workflow DAG + P-10 team run server-side, but the dev-app discarded the response and rendered a second, client-fabricated blueprint — including a fake "Interactive Live App Preview" with fabricated REQ records and local-only approve buttons.

## Changes

- `dev-app/src/lib/platformApi.ts` — new `decodeNoCodeBlueprint()` maps the real `/v1/platform/nocode/blueprint` response through the existing `decodeServerPrd`/`decodeServerIssue`/`decodeServerWorkflow` decoders; PRD acceptance criteria are emitted `met:false` (defined, not verified); `team_run` id/name/status surfaced.
- `dev-app/src/lib/platformData.ts` — `GeneratedProjectBlueprint.previewUrl` now optional; added `teamRunStatus`.
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx` — `handleGenerateBlueprint` awaits `postNoCodeBlueprint` in production and only commits state from the decoded server response; failures set `blueprintError` (role=alert in view) and fabricate nothing. Test env keeps the synchronous fixture path. Bug fix: template *label* was being sent as `target_stack`; now omitted so the backend default applies.
- `dev-app/src/components/platform/NoCodeBuilderView.tsx` — submit disabled + "Compiling blueprint…" while pending; error alert; "Preview Starter App" toggle, `localBlueprint` fabrication, and the entire Interactive Live App Preview (REQ records, field toggles, fake approve) are `MODE==="test"`-gated; real blueprints show honest "no live preview — P-10 gated" copy plus real `teamRunStatus`.

## Acceptance criteria

- [x] Production blueprint card renders only server-persisted artifacts (PRD/issues/workflow/team run); verified response contract via `tests/test_unified_platform.py::test_nocode_blueprint_compiler_and_extension_sdk`.
- [x] No fabricated REQ-901 records, fake preview URL, or local-only approvals in production paths.
- [x] API failure → visible error, zero client-side artifacts.
- [x] `tsc --noEmit` clean; `vitest run` 196/197 (1 unrelated flake in url-routing announcement timing — passes in isolation, 16/16); `npm run build` regenerated tracked `core/dev_app_dist`.

## Known limitations / next

- `latestBlueprint` is session-memory only; artifacts persist server-side and reappear via Product/PM/Automation hydration — a "recent blueprints" list would need a backend endpoint (P2).
- Platform seeds (`INITIAL_PM_ISSUES`, workflows, docs) still merge-over-live hydration — KEEL-APP-105.
- Token-in-URL (`?token=`) remains — SECURITY_REVIEW item.

## Evidence

- `compile_nocode_blueprint` response keys verified: `prd`, `sprint_issues` (≥4, `prd_id` linked), `workflow.nodes`, `team_run.status="awaiting_p10_approval"`, `architecture_summary`.
- vitest: 32 files, 196 passed + 1 flaky-pass-on-rerun; `url-routing.test.tsx` 16/16 isolated.
