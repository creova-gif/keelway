# Functionality Traceability Matrix — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Every shipped control → backend endpoint → verification.
> Per NO_DEMO_VERIFICATION §2: controls without a passing test or documented manual verification
> are hidden, flagged, or removed — none are left simulating in production (`MODE==="test"` gates all fixtures).

## Agent task lifecycle (Tasks workspace)

| Control | Endpoint | Verification |
|---|---|---|
| Composer submit (new task) | `POST /v1/agent/run` | `live-agent-run.test.tsx`, live drill (real `task_*` run + `list_dir` step) |
| Task queue list | `GET /v1/agent/runs` (4s poll; `updated_at` added APP-103) | `task-queue.test.tsx`, live drill |
| Workspace hydration | `GET /v1/agent/status/{id}` | `live-agent-run.test.tsx` |
| Live event stream | SSE `/v1/agent/observe/{id}` + WS | `live-agent-run.test.tsx`, live drill |
| Step advance | `POST /v1/agent/step/{id}` | backend agent suite (15 tests) |
| P-10 approve/deny/always | `POST /v1/agent/approve/{id}` | `p10-approval-safety.test.tsx` (gate reachability, focus, safety) |
| Cancel task / bulk cancel | `POST /v1/agent/cancel/{id}` | `task-queue.test.tsx` |
| Retry (header) | resubmits goal → `POST /v1/agent/run` | manual + code path shared with composer |
| Resume persisted session | `POST /v1/agent/resume/{id}` (COL-002) | live drill: restart → `live:false,resumable:true` → Resume → `live:true` |
| Session share/handoff | `POST/GET/DELETE /v1/agent/sessions/{id}/share(s)`, `/handoff` | backend routes exist; UI surface partial — see gaps |

## Workspace chrome (Paper 25.3, APP-107)

| Control | Behavior | Verification |
|---|---|---|
| Tab strip Timeline/Conversation/Review/Logs | Radix Tabs; P-10 cards pinned to Timeline | `task-workspace-tabs.test.tsx` |
| ⌘\ inspector toggle | 300px aside: Task/Dependencies/Artifacts/History | `task-workspace-tabs.test.tsx` |
| ⌘J exec panel | Logs drawer (shell) / embedded Logs tab | `task-workspace-tabs.test.tsx`, `p10-approval-safety.test.tsx` |
| ⌘⇧A approval jump | switches to Timeline, focuses heading | `p10-approval-safety.test.tsx` |
| Review tab | `ReviewChangesContent` inline (real diff hunks) | `settings-and-app.test.tsx` |

## Queue (Paper 25.2, APP-106)

| Control | Behavior | Verification |
|---|---|---|
| Status/agent facets + ⌘F search | URL-synced `status=`/`agent=`/`q=` | `task-queue.test.tsx` (3 tests) |
| Row → detail | `?task=<id>` deep link | `task-queue.test.tsx`, `url-routing.test.tsx` |
| ← Task queue | back to queue pane, filters preserved | `task-queue.test.tsx` |

## Platform views (APP-105 zero-demo remediation)

| Surface | Endpoint family | Verification |
|---|---|---|
| PM issues/PRDs/docs/feedback | `/v1/platform/*` snapshots | `unified-10view-platform.test.tsx`, `phase5–20` suites |
| No-code blueprint | `POST /v1/platform/nocode/blueprint` | backend `test_nocode_blueprint_compiler_and_extension_sdk` |
| Mutations (issue status, dispatch, packages) | real APIs + rehydrate; revert on failure | `unified-10view-platform.test.tsx` |
| Simulation-only controls (DAG retry, P-10 rollback, predicted receipt) | hidden in prod (`simulationEnabled`) | test-env only |

## Auth (SEC-068)

| Control | Behavior | Verification |
|---|---|---|
| `?token=` launch | captured → sessionStorage → URL stripped → `POST /v1/auth/session` | `tests/test_auth_session.py` (7), live drill (68 calls, 0 token leakage) |
| Cookie auth | `HttpOnly; SameSite=Strict` `keelway_sess_` token; WS/SSE header-less | live drill curl whoami 200 → revoke 204 → 401 |
| Session revoke | `DELETE /v1/auth/session` | `test_auth_session.py` |

## Explicit gaps (honest state)

- **Inspector Dependencies**: no backend dependency API → labeled "not tracked", not fabricated.
- **Inspector priority/attempt/workspace fields**: partially sourced; absent fields omitted rather than invented.
- **No-code live preview**: none exists — UI states "no live preview — P-10 gated" + real `teamRunStatus`.
- **Operations quota/SLO cards**: no metering endpoint → honest "no metering endpoint" copy (was fabricated pre-APP-105).
- **Session share/handoff UI**: endpoints exist; frontend surface not yet built (P2).
- **Persisted idle runs** label "Queued …" instead of "Idle" — cosmetic copy fix deferred.
