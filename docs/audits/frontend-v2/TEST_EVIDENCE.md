# Test Evidence — Frontend V2 Program

> Program V2.0 deliverable · 2026-12-14 · All counts from actual runs this program,
> not estimates. Reproduce commands included.

## Frontend — `dev-app/` (vitest + testing-library)

| Suite | Result | Command |
|---|---|---|
| **Full suite** | **202/202 pass** (34 files, ~16.7s) | `cd dev-app && npx vitest run` |
| Typecheck | clean | `npx tsc --noEmit` |
| Build | clean, dist regenerated | `npm run build` |

New/updated tests this program:
- `task-queue.test.tsx` — 3 tests (queue render, facet/URL sync, row→detail)
- `task-workspace-tabs.test.tsx` — 4 tests (tab switch, ⌘\ inspector, ⌘J logs, P-10 on Timeline)
- `test_auth_session.py` (backend) — 7 session-exchange tests
- 11 frontend test files migrated from URL-token to `Authorization`-header assertions (SEC-068)

**Known flakes** (pre-existing, load-related, pass in isolation):
- `unified-10view-platform.test.tsx` 12-view switch timeout under parallel load
- announcement-timing flake in `url-routing.test.tsx`

## Backend — `tests/` (pytest, 217 test files)

| Suite | Result |
|---|---|
| `test_auth_session.py` + auth suite | **32/32** (7 new + 25 existing) |
| Agent loop suite | **15/15** |
| No-code blueprint | `test_nocode_blueprint_compiler_and_extension_sdk` green |

## Live verification — isolated verify-keelway stack

Drill executed 2026-12-14 (SEC-068 + APP-103 evidence), artifacts `/tmp/keelway-evidence-sec068/` (10 files: ARIA snapshots, screenshots, session JSON):

| Check | Result |
|---|---|
| URL token strip | `?token=` removed post-hydration; `replaceState` before render |
| Session exchange | `POST /v1/auth/session` at boot; HttpOnly cookie confirmed |
| Token leakage | 68 `/v1/*` calls audited — **0 with `token=` in URL** |
| Cookie auth | whoami 200 (owner) → `DELETE` 204 → post-revoke **401** |
| Real agent run | composer → `POST /v1/agent/run` → planning → `list_dir` step on isolated workspace |
| Restart persistence | `live:false, resumable:true` → PERSISTED badge → Resume → `live:true` (COL-002) |
| Zero-demo live | fresh Tasks view honest empty state; onboarding shows real checks (skills 14/14, seatbelt ✓) |

## Coverage notes

- Fixture gating (`MODE==="test"`) means the 202-test suite exercises fabricated paths that **cannot** appear in production — by design.
- Backend contract for no-code blueprint verified against real `compile_nocode_blueprint` response decoder.
- **Not covered**: E2E browser automation (Playwright), visual regression, load/stress, axe-core a11y scan — all documented gaps.

## §22 gate status

"Core agent workflows pass real end-to-end tests" — **evidenced** for the agent run/resume/approve path via unit + live drill. "Shipped controls have functional backend connections" — evidenced via traceability matrix. Broader E2E suite still needed for full gate.
