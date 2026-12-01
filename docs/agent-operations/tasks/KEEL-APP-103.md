# KEEL-APP-103 — Real agent-run task queue (zero-demo Tasks workspace, slice 1)

| Field | Value |
|---|---|
| Status | READY_FOR_REVIEW |
| Priority | P0 |
| Branch | `feat/app-103-real-task-queue` |
| Program | Frontend Engineering, UX Remediation & Production Readiness V2.0 (§8–§10) |

## Objective

Replace fabricated task/plan/proposal state in the Tasks workspace with the real `/v1/agent/*` runtime, per the zero-demo production policy. First slice of the No-Code Tasks remediation; Paper 25.2/25.3 layout work follows in APP-105/106.

## Changes

- `core/api/routes.py` — `GET /v1/agent/runs` entries now include `updated_at` (live: state field; persisted: session snapshot).
- `dev-app/src/lib/agentLoopApi.ts` — `AgentRunSummary`, `AgentRunState.live/persisted/ended/resumable`, `listAgentRuns()`, `resumeAgentRun()`, `runSummaryToTaskItem()` status mapper.
- `dev-app/src/lib/api.ts` — `fetchAuditEntries(limit?)` for cheap head-seq reads.
- `dev-app/src/App.tsx` — prod seeds removed (`INITIAL_TASKS`, `INITIAL_PROPOSALS`, fallback diff hunks, canned log line, `recordSeqLatest=1283` → test-env only); 4s `/v1/agent/runs` poll; `/v1/audit?limit=1` head seq; `onNewTask` focuses composer; nullable `activeTask`.
- `dev-app/src/components/screens/TasksWorkspace.tsx` — hydrates `getAgentStatus(taskId)` on selection change (live + persisted); `live:false` sessions show `persisted` badge, suppress approvals/step controls, offer Resume (`POST /v1/agent/resume/{id}`); composer sends `activeModelId` not the display label; fixture plan/log lines test-gated.

## Acceptance criteria

- [x] No fake tasks/proposals/plans render in production paths (test-env fixtures retained for the 197-test suite).
- [x] Sidebar reflects real runs incl. persisted sessions after restart; statuses map honestly.
- [x] Selecting any run hydrates its real state; persisted runs resume explicitly.
- [x] New task creation goes through `/v1/agent/run` only.
- [x] `tsc --noEmit` clean; `vitest run` 197/197, 0 unhandled errors; `npm run build` regenerated tracked `core/dev_app_dist`.
- [x] Backend agent tests green (15 passed: session persistence + loop).

## Known limitations / next

- Cancelled runs display as `done` (TaskStatus has no `cancelled`; backend has the status).
- Files-view P-10 gate overlay only fires for test fixtures — real pending approvals surface inside Tasks workspace; unified approval inbox is APP-106+ scope.
- Platform seeds (`INITIAL_PM_ISSUES` etc.) still merge-over-live — KEEL-APP-105.
- No-code blueprint truthfulness — KEEL-APP-104 (P0, next).
- Token-in-URL (`?token=`) remains — SECURITY_REVIEW item, needs session-exchange design.

## Evidence

- `docs/audits/frontend-v2/CURRENT_STATE_AUDIT.md`, `UX_AUDIT.md`, `NO_DEMO_VERIFICATION.md`
- vitest output: 32 files / 197 tests passed; tsc clean; vite build ok.
