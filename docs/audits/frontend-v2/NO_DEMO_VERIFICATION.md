# Frontend V2 — Zero-Demo Verification & Traceability

> Policy (§10): no hardcoded sample records, mock API responses, fake agents,
> fabricated logs/telemetry, simulated progress, random metrics, non-functional
> buttons, fake notifications, placeholder settings, inert installs, fake auth,
> unsupported providers, artificial success, or dev-only bypasses in production
> code paths. Fixtures permitted only in test/Storybook environments.

## 1. Fake-data inventory — disposition

| Surface | Fixture | Prod path? | Disposition |
|---|---|---|---|
| `INITIAL_TASKS` (2 fake tasks) | `appStateHelpers.ts:77` | was `useState` seed in `App.tsx` | **FIXED** — test-env only; prod hydrates `/v1/agent/runs` |
| `INITIAL_PROPOSALS` (fake P-10 card) | `appStateHelpers.ts:97` | was filtered per active task | **FIXED** — test-env only; real approvals via `live-` proposals |
| `task-local-N` creation | `App.tsx` `onNewTask` | created local-only rows | **FIXED** — now focuses composer; task exists after real run |
| `DEFAULT_PLAN_STEPS` (canned plan) | `TasksWorkspace.tsx` | shown for any task w/o liveRun | **FIXED** — test-env only; prod `EMPTY_PLAN_STEPS` |
| Fallback diff hunks | `apiFallbacks.ts` `getFallbackDiffHunks` | `useState` seed + `diffHunks ?? fallback` | **FIXED in App** (test-gated `[]`); TasksWorkspace fallback still reachable only when prop is `undefined` — App always passes `[]` in prod |
| Canned log line ("Seatbelt active") | `App.tsx`, `TasksWorkspace.tsx` | initial `logLines` | **FIXED** — test-env only |
| `recordSeqLatest=1283` | `App.tsx` | receipt seq candidates | **FIXED** — prod starts 0, hydrates `/v1/audit?limit=1` |
| `INITIAL_AUDIT_ENTRIES` ("1,283 entries verified") | `apiFallbacks.ts` | `getFallbackAuditEntries` | test-only fallback (verified: `shouldUseOfflineFallbackInTest` requires `MODE==="test"`) — but RecordAuditLedger may render seeded state before hydration; **OPEN** verify |
| `INITIAL_DIFF_HUNKS`, `INITIAL_SYMBOLS`, `INITIAL_FILES_TREE`, `INITIAL_DOCTOR_CHECKS`, `INITIAL_OPENCORE_WEIGHTS`, manifests, governance policy, scoped keys, webhooks, settlement summaries | `apiFallbacks.ts` | same test-only fallback path | **OPEN** — audit each consumer for pre-hydration seeded `useState` (pattern that hid D1–D3) |
| `INITIAL_PREVIEW_RECORDS` ("REQ-901 Maya Chen" invoice) | `NoCodeBuilderView.tsx` | rendered as preview data | **OPEN — P0** (KEEL-APP-104) |
| `generateLocalBlueprint` fabricated PRD/issues/workflow + dead `previewUrl` | `platformActions.ts` | displayed as "synced" blueprint | **OPEN — P0** (KEEL-APP-104) |
| `INITIAL_PM_ISSUES`/`INITIAL_PRODUCT_PRDS`/`INITIAL_AUTOMATION_WORKFLOWS`/`INITIAL_MARKETPLACE_PACKAGES`/deployments/docs/feedback + hardcoded `installedPackageIds` | `useUnifiedPlatformState.tsx:145-156` | merge-over-live seeds | **OPEN — P1** (KEEL-APP-105+) |
| `explainRouting` "simulated" preflight | `TasksWorkspace` composer | labeled simulated in UI | honest label; verify endpoint realism — **OPEN P2** |
| `activeModelId="keelway-core:7b"` / label "coder-7b v2.5.1" | `App.tsx` | default selection | plausible real default; **OPEN** — hydrate from `/v1/models` inventory |
| workspacePath `/workspace/keelway`, branch `feat/unified-dev-app` | `App.tsx` | display defaults | cosmetic defaults, not user data — **OPEN P3** |

## 2. Functionality traceability matrix (this slice)

| Screen → Component | User action | API/runtime | Persistence | Result | Test evidence |
|---|---|---|---|---|---|
| Shell sidebar → task row | click task | `GET /v1/agent/status/{id}` (hydrate) + `GET /v1/agent/runs` (poll) | `.keelway/agent-sessions/*.json` + live loops | workspace shows real plan/events/pending | vitest 197/197; backend session-persistence suite 15 |
| Tasks workspace → composer | submit goal | `POST /v1/agent/run` | session snapshot on transition | live-run panel + plan + receipts | existing agent-loop tests; manual verify pending |
| Live panel → Run step | pick tool + JSON args | `POST /v1/agent/step/{id}` | tape + session | `agent_state` replaces panel | backend step tests |
| P-10 card → approve/deny | decision (+optional scoped rule) | `POST /v1/agent/approve/{id}` | audit chain + optional standing rule | receipt sealed, loop resumes | quorum/policy suites |
| Live panel → Cancel | click | `POST /v1/agent/cancel/{id}` | session terminal | status cancelled | backend cancel tests |
| Persisted run → Resume session | click (live:false only) | `POST /v1/agent/resume/{id}` → `GET status` | re-registers loop | controls re-enabled | COL-002 restart drill (PR #371) |
| Sidebar → New task | click | — (focuses composer) | — | honest: no fake row | code review |
| App mount → audit seq | — | `GET /v1/audit?limit=1` | audit DB | `recordSeqLatest` real | typecheck + suite |

## 3. Remaining traceability gaps

- No-code blueprint: action → real API exists but UI discards response → **broken trace** (D4).
- Platform views (marketplace install, team dispatch, PRD/issue create): API calls exist (`postMarketplaceInstall`, `postTeamDispatch`, `postPlatformIssue`) but seeded lists can mask whether server state actually round-trips — needs per-action verification pass.
- Settings: scoped-rule create → `createApprovalRule` real; model select → local state only (no persistence endpoint verified).
- Onboarding modal completion → `localStorage` flag only; no backend workspace-creation step verified.

## 4. Rule for this program

Every control shipped must appear in §2 with a passing test or a documented manual-verification record in TEST_EVIDENCE.md. Unverifiable controls get hidden, flagged, or removed — never left simulating.
