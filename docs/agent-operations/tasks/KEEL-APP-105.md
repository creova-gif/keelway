# KEEL-APP-105 — Platform seed merge-over-live + simulated-execution gating

| Field | Value |
|---|---|
| Status | READY_FOR_REVIEW |
| Priority | P0 |
| Branch | `feat/app-105-platform-zero-demo` |
| Program | Frontend Engineering, UX Remediation & Production Readiness V2.0 (§10 zero-demo policy) |
| Stacked on | `feat/app-104-nocode-blueprint-truth` (PR #385) |

## Objective

Unified platform views hydrated real `/v1/platform/*` snapshots but *merged* them over hardcoded seed arrays — so a fresh production workspace still displayed `INITIAL_PM_ISSUES`, `INITIAL_PRODUCT_PRDS`, `INITIAL_DOC_GUIDES`, `INITIAL_USER_FEEDBACK`, `INITIAL_AUTOMATION_WORKFLOWS`, `INITIAL_MARKETPLACE_PACKAGES`, fake installed-package IDs, and `INITIAL_DEPLOYMENTS` as if they were live state. Mutations were also partly local-only or optimistic-without-revert, and the Operations view ran simulated workflow execution plus fabricated telemetry (quota usage, TTFT/SLO numbers, cluster/canary/settlement seeds, client-predicted "Scheduled on …" receipts).

## Changes

### `dev-app/src/components/platform/useUnifiedPlatformState.tsx`

- All seed initializers (`issues`, `prds`, `docs`, `feedback`, `workflows`, `packages`, `installedPackageIds`, `deployments`) now start **empty in production**; seeds load only under `import.meta.env.MODE === "test"`. `teams` keeps its definitional squad catalog but run statuses are normalized to `ready` outside test.
- Hydration effect: production replaces state from the server snapshot outright; test env keeps merge-by-id so fixture tests still see seeds + hydrated rows.
- Create/mutate handlers now honest in prod: `handleCreateIssue`, `handleCreatePrd`, `handleGenerateIssuesFromPrd`, `handleCreateFeedback`, `handleSaveDoc`, `handleCreateWorkflow`, `handleDispatchTeam` call the real platform APIs and refresh via `connectivityNonce` on success; failures record `api-failure` diagnostics and fabricate nothing. Test env keeps synchronous fixture behavior.
- `handleAddStepToWorkflow`, `handleRunWorkflow`, `handleRetryFailedNode` are test-only (simulated DAG execution); no-ops in prod, and the UI controls are hidden via `simulationEnabled`.
- Optimistic mutations now revert on API failure: `handleUpdateIssueStatus`, `handleUpdateIssueDetails`, `handleDelegateIssueToAgent`, `handleToggleInstallPackage` rehydrate from the server and log diagnostics when the PATCH/POST is rejected.
- `handlePublishVerifiedPackage` no longer inserts a client-fabricated package card in prod — it publishes via API and lets hydration render the server record.
- `handleConfirmP10Rollback` fabricated rollback (`v1.0.8-stable`, "just now", fake Record seq, zero API calls) is test-env only; prod records an `api-failure` diagnostic since no deployment backend exists.

### `dev-app/src/components/platform/AutomationAndOpsViews.tsx`

- `AutomationWorkspaceView` gains `simulationEnabled` prop (wired to `isTestEnv`): hides "+ Add DAG Step", "Run workflow", "Retry failed step", and shows honest copy pointing at Stream Live DAG for real execution.
- `OperationsWorkspaceView`: cluster nodes, model canaries, and settlement summary seeds are test-env only — prod starts empty and populates solely from `fetchClusterAndSettlementSnapshot`; empty states added for deployments, cluster inventory, canaries, and settlement ledger.
- Fabricated telemetry removed in prod: hardcoded `dailyUsed = 42_000` quota bar and "TTFT p50/p95 · 99.96% availability" SLO card now render "unavailable — no metering/telemetry endpoint" instead.
- `handleScheduleWorkload` no longer displays a client-computed "Scheduled on …" prediction; prod shows success only from the runtime response (`selected_node_id` or generic acceptance) and a fail-closed error on rejection.
- Drain/promote/rollback handlers revert optimistic state and log diagnostics on API failure.
- BYOM key-prefix input no longer pre-filled with a fake `sk-…` value.

## Acceptance criteria

- [x] Production platform views render only server-hydrated records; seeds confined to `MODE==="test"`.
- [x] Every shipped mutation either persists via `/v1/platform/*` or is visibly gated as simulation/unavailable.
- [x] No fabricated quota usage, SLO/TTFT metrics, settlement totals, deployment rows, or predicted scheduler receipts in prod.
- [x] `tsc --noEmit` clean; `vitest run` 197/197; `npm run build` regenerated tracked `core/dev_app_dist`.

## Known limitations / next

- `INITIAL_LIFECYCLE_AGENTS` / `INITIAL_MULTI_AGENT_TEAMS` remain as **definitional catalogs** (agent/squad templates used by pickers), not live state — documented disposition, not a violation.
- `handleToggleCriterion` (PRD acceptance-criteria checkbox) is local view state; no PRD-patch endpoint exists — flagged for backend follow-up.
- `BidirectionalKflowStudioPanel` seed graph is editor default content (`persist:false`); canvas execution path still needs real workflow-run binding (P2, §11).
- Token-in-URL (`?token=`) remains — SECURITY_REVIEW item.

## Evidence

- vitest: 32 files / 197 tests pass (seeds verified under test env: `node-metal-local-01`, canary weights, P-10 rollback flow, "Scheduled on" receipt).
- `npm run build` → `core/dev_app_dist` rebuilt cleanly.
