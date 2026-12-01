# Frontend V2 — Current State Audit

> Program: Frontend Engineering, UX Remediation & Production Readiness V2.0
> Date: 2026-12-14 · Auditor: Devin · Branch: `feat/app-103-real-task-queue`
> Design spec: Paper file `01M7T488WTKN3AQNQ2K9DB40TN`, page `p-O-0` ("25 - Screens V2", 25 artboards @1440px)

## 1. Verified stack

| Layer | Reality (verified in repo) |
|---|---|
| Framework | React 19 + TypeScript, Vite 8 (`dev-app/`, `@keelway/dev-app@1.1.0`) |
| Routing | No router — `lib/routing.ts` serializes `view`, `section`, `settings`, `task`, `seq`, `agent`, `workspace` into query params |
| State | React `useState`/`useMemo` in `App.tsx` (~980 lines) + `useUnifiedPlatformState` hook; no server-state library |
| API | Hand-rolled `lib/api.ts` (`requestSameOriginDecoded`, strict `/v1/` allowlist, test-only fallbacks) + `lib/agentLoopApi.ts` + `lib/platformApi.ts` |
| Auth | `?token=` URL bootstrap → `getStudioToken()` → `Authorization`/`X-Studio-Token` headers **and** `?token=` query param on agent-loop calls |
| Build output | `core/dev_app_dist/` — **tracked in git**, must `npm run build` after src edits |
| Design tokens | `docs/design/TOKENS.md` + `tokens.json`; brass `#C9A45C`, canvas `#08090A`, Inter + JetBrains Mono — matches Paper V2 tokens |

## 2. What is real (verified end-to-end)

- `/v1/agent/run|status|step|approve|cancel` — operator-stepped governed loop, P-10 approval gate, quorum support (`TasksWorkspace` → `agentLoopApi.ts`).
- `/v1/agent/runs` — merges live loops + persisted sessions (`live:false`, `resumable`), newest first.
- `/v1/agent/resume/{id}` — COL-002 explicit resume with fingerprint-bound pending-approval restore.
- `/v1/platform/*` hydration — `fetchPlatformHydration` merges server PRDs/issues/workflows/docs/feedback/packages over local state; `platformHydration` badge honestly reports `live` vs `example`.
- Audit ledger — real Merkle-chained `/v1/audit` entries; `/v1/audit?limit=1` now supplies the real head seq.
- Terminal exec — `execSandboxTerminal` → sandboxed `/v1/` endpoint, real stdout/stderr/exit codes.
- Console: clean on audited routes; no failed API calls observed in the running app.

## 3. Confirmed defects found by audit (pre-fix state)

| # | Severity | Finding | Evidence |
|---|---|---|---|
| D1 | P0 | Sidebar task list seeded with fake `INITIAL_TASKS` ("Harden loopback CSP…", "Audit SHA-256 Merkle…"); `onNewTask` created local-only `task-local-N` rows that never reach the backend | `lib/appStateHelpers.ts:77`, `App.tsx` (pre-fix) |
| D2 | P0 | Selecting any task showed canned `DEFAULT_PLAN_STEPS` + fake `INITIAL_PROPOSALS` P-10 card unrelated to real runs | `TasksWorkspace.tsx`, `appStateHelpers.ts:97` |
| D3 | P0 | Composer sent `modelId: activeModelLabel` ("coder-7b v2.5.1") — a display label, not a model id — to `/v1/agent/run` | `TasksWorkspace.tsx` submit path (pre-fix) |
| D4 | P0 | No-code blueprint: UI displayed a **client-fabricated** PRD/issues/workflow while the real `POST /v1/platform/nocode/blueprint` response was discarded (`void`); preview records showed fake "REQ-901 Maya Chen" invoice | `useUnifiedPlatformState.tsx:538-541`, `NoCodeBuilderView.tsx`, `platformActions.ts` |
| D5 | P0 | Machine token propagated in `?token=` query strings (browser history, logs, referer risk) in addition to headers | `lib/agentLoopApi.ts:95`, `lib/api.ts:783` |
| D6 | P1 | `recordSeqLatest=1283`, `activeModelId="keelway-core:7b"` hardcoded; diff hunks/log lines seeded from `apiFallbacks` in production paths | `App.tsx` (pre-fix) |
| D7 | P1 | Selecting a persisted/previous run did not hydrate its state — workspace only knew runs started in-session | `TasksWorkspace.tsx` (pre-fix, no `getAgentStatus` on task change) |
| D8 | P1 | Platform state seeds (`INITIAL_PM_ISSUES`, `INITIAL_PRODUCT_PRDS`, `INITIAL_AUTOMATION_WORKFLOWS`, `INITIAL_MARKETPLACE_PACKAGES`, deployments, docs, feedback) render before/with hydration and merge over server data | `useUnifiedPlatformState.tsx:145-156` |
| D9 | P2 | `updated_at` absent from `/v1/agent/runs` — sidebar had no honest timestamps | `core/api/routes.py` `list_agent_runs` (fixed this slice) |

## 4. Fixes shipped in this slice (KEEL-APP-103)

- `tasks`/`activeTaskId` start empty in production; poll `GET /v1/agent/runs` every 4s; `runSummaryToTaskItem` maps backend status → `TaskStatus` (`pending_approval`→`needs_approval`, live running/planning→`running`, ended→`done`/`failed`, persisted non-live→`queued`).
- `INITIAL_TASKS`, `INITIAL_PROPOSALS`, fallback diff hunks, canned log line, `DEFAULT_PLAN_STEPS`, `recordSeqLatest=1283` now test-env-only (`import.meta.env.MODE === "test"`); prod seeds are `[]`/`0`.
- Real audit head seq via `GET /v1/audit?limit=1` (`fetchAuditEntries(limit)`).
- `onNewTask` → navigates to Tasks + focuses composer (a task exists only after a real `/v1/agent/run`).
- `TasksWorkspace` hydrates `getAgentStatus(taskId)` on selection change — live **and** persisted sessions; persisted runs (`live:false`) show a `persisted` badge, suppress approval cards/step controls, and offer `Resume session` → `POST /v1/agent/resume/{id}` → status refetch.
- Composer now sends `activeModelId` (real id) instead of the display label.
- Backend: `updated_at` added to `/v1/agent/runs` entries.
- `activeTask` nullable-safe throughout (`tasks[0]!` crash on empty list removed).

## 5. Open P0/P1 items (not yet fixed)

- **D4 no-code blueprint truthfulness** — next slice (KEEL-APP-104): render the real `compile_nocode_blueprint` response, remove fabricated preview records and client-side blueprint generation from production paths.
- **D5 token-in-URL** — needs a session-exchange design (scoped cookie or POST-issued session); documented in SECURITY_REVIEW, not yet implemented.
- **D8 platform seeds** — hydration merges but never replaces; example rows can persist alongside live data. Needs "server wins" merge or example-banner gating.
- Paper V2 layout remediation (master-detail task queue 25.2, workspace+timeline+inspector 25.3) — design conformance pass pending.

## 6. Evidence

- `npx tsc --noEmit` clean; `npx vitest run` 197/197 (32 files), 0 unhandled errors.
- `npm run build` → `core/dev_app_dist` regenerated (tracked).
- Backend: `pytest tests/test_agent_session_persistence.py tests/test_agent_loop.py` 15 passed.
- Live app previously audited at `http://127.0.0.1:7420/app?view=nocode&section=tasks`: shell renders, console clean, no failed XHR observed.
