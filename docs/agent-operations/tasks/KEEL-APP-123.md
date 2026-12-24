# KEEL-APP-123 — P4 Evidence-First Enterprise Console (T0/T1)

- **Status**: `READY_FOR_REVIEW`
- **Owner**: Devin
- **Date**: 2026-12-22
- **Branch**: `feat/p4-console-t0-t1`

## Objective

Implement only the founder-authorized T0/T1 stage of the P4 enterprise console:

- T0: reconciled plan and acceptance-gate documents for the five-destination evidence-first console.
- T1: reusable Maritime Instrument v3 primitives with full state coverage.

Binding founder constraints: Wedge G remains primary; `keelway-verify` stays independently usable; KFlow/Automation/PM/Product/Marketplace/No-Code/Docs/standalone Chat are frozen, not deleted; Approvals are actionable only on real server-side authorization; no duplicate JS verification engine or evidence store.

## Deliverables

- `docs/design/P4_ENTERPRISE_CONSOLE_PLAN.md`
- `docs/design/p4/IA_AND_NAV.md`
- `docs/design/p4/FEATURE_DISPOSITION.md`
- `docs/design/p4/COMPONENT_GAP_ANALYSIS.md`
- `docs/design/p4/EVIDENCE_SCHEMA_API_MAP.md`
- `docs/design/p4/ROLE_PERMISSION_MATRIX.md`
- `docs/design/p4/DESIGN_TOKEN_SPEC.md`
- `docs/design/p4/EVIDENCE_WORKSPACE_DESIGN.md`
- `dev-app/src/components/ui/` P4 primitives + `src/__tests__/p4-primitives.test.tsx`

## Verification

- `cd dev-app && npx tsc --noEmit` → clean
- `npx vitest run src/__tests__/p4-primitives.test.tsx` → 34/34 pass
- `npx vitest run src/__tests__/` → 396/399 parallel; 3 failures are pre-existing
  parallel-load flakes (phase12-golden-thread-studio, unified-10view-platform)
  that pass serially 14/14 — unrelated to this diff

## PR

- https://github.com/creova-gif/keelway/pull/465 — DRAFT, T0+T1, review only, no merge per founder.
- https://github.com/creova-gif/keelway/pull/466 — DRAFT, T2 stacked on #465, review only.

## T2 verification (feat/p4-console-t2 @ 66a95072)

- `npx tsc --noEmit` → clean
- `npx vitest run src/__tests__/` → 57 files, 408 tests pass
- verify-keelway isolated stack (KEELWAY_PYTHON=keelway/.venv): five destinations live, all aliases resolve, `?view=pm` → restricted SurfaceState, posture chip absent when unmeasured, 1440/1280/1024 screenshots
- Contract map: docs/design/p4/ACTION_ENDPOINT_CONTRACT.md (findings F-1/F-2/F-3 flagged for review)

## Next action

Founder reviews #465 (T0/T1) + #466 (T2); next stage is T3 — Evidence workspace per docs/design/p4/EVIDENCE_WORKSPACE_DESIGN.md, informed by contract findings F-1/F-2/F-3.
