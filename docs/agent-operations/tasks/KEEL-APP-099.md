# KEEL-APP-099 — Workspace Deep Links (`?workspace=`) + Directory Rehydration

- **Status**: READY (PR pending)
- **Agent**: Devin
- **Date**: 2026-12-14
- **Branch**: `feat/app-099-workspace-links`

## Objective & acceptance criteria

- [x] `?workspace=<id>` boot deep link activates that workspace
      (`activeWorkspaceId` init via `isKnownWorkspaceId` pool check —
      drives the whole workspace-scoped hydration snapshot).
- [x] URL mirror serializes `workspace` only when non-default (default
      URLs stay clean); popstate restores workspace.
- [x] Locally-created workspaces persist (`keelway.workspaces`
      localStorage, shape-validated, 25-cap) so their links are stable.
- [x] Backend workspace directory rehydrates into the pool —
      `fetchWorkspacesList` existed but was never called; now merges once
      at mount (backend workspaces join the switcher + link pool).
- [x] Unknown `workspace` → default + polite announcement +
      `route-failure` diagnostic.
- [x] Registry doc: param added, removed from "not addressable" list.

## Files

- `dev-app/src/lib/workspaceLinks.ts` — new (persistence + pool + id check).
- `dev-app/src/lib/routing.ts` — `workspace` in OWNED_PARAMS / parse / apply.
- `dev-app/src/lib/appStateHelpers.ts` — `workspace` in `readInitialUrlState`.
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx` —
  `initialWorkspaceId` option, pool init, persist-on-create, `fetchWorkspacesList` merge.
- `dev-app/src/App.tsx` — option pass-through, mirror, popstate, mount recovery.
- `dev-app/src/__tests__/custom-agent-links.test.tsx` — +4 workspace tests.
- `core/dev_app_dist/` — rebuilt.

## Verification

- `npx vitest run`: 179/179.
- `npx tsc --noEmit`: clean.

## Known residuals

- Backend-only workspaces (created elsewhere, not yet hydrated) fail boot
  validation → `route-failure` + default — same strict-validation contract
  as `agent`; once merged via `fetchWorkspacesList` they resolve on
  popstate/nav. Boot-time pending resolution is a documented refinement.
- Remaining unaddressable params: execution-run ids, session ids,
  approval-proposal ids, artifact/log links (no underlying selection state).
