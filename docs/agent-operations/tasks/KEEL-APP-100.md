# KEEL-APP-100 — Pending workspace deep-link resolution

**Status**: MERGED
**Agent**: Devin
**Date**: 2026-11-29

## Objective
Close the documented APP-099 residual: `?workspace=` ids that are unknown at
boot (backend-only workspaces) previously dropped to default + `route-failure`
and were never adopted. Make the param *pending*: adopt the id once the backend
workspace directory merges into the pool.

## Changes
- `dev-app/src/App.tsx`: `pendingWorkspaceIdRef` captures the boot-time unknown
  workspace id; an effect watches `workspaces` and adopts the id on arrival —
  `setActiveWorkspaceId` + `route-recovery` diagnostic + polite announcement.
  Boot still records the honest `route-failure` (it *was* unknown at boot).
- `dev-app/src/lib/diagnostics.ts`: new `route-recovery` event type.
- `dev-app/src/__tests__/custom-agent-links.test.tsx`: mocked
  `fetchWorkspacesList` delivering a backend-only workspace → boots to default,
  resolves to `backend-only-ws`, both diagnostics recorded.

## Verification
- `npx tsc --noEmit`: clean
- `npx vitest run`: 180 passed (31 files)
- `npm run build`: dist rebuilt

## Residuals
- Unknown ids that never resolve keep only the `route-failure` diagnostic —
  correct (there is nothing to wait for indefinitely).
