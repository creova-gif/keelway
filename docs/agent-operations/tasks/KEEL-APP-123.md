# KEEL-APP-123 — P4 Evidence-First Enterprise Console (T0/T1)

- **Status**: `IN_PROGRESS`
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

Pending T1 worker completion; required before handoff:

- `cd dev-app && npx tsc --noEmit`
- `cd dev-app && npx vitest run src/__tests__/`

## Next action

Review worker diff, run typecheck/tests, commit remaining T1 files, push branch and open a review-only PR. No merge, no force-push.
