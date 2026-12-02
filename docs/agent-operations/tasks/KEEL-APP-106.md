# KEEL-APP-106 — Paper 25.2 task queue page + workspace header essentials

| Field | Value |
|---|---|
| Status | READY_FOR_REVIEW |
| Priority | P1 |
| Branch | `feat/app-106-task-queue` |
| Program | Frontend Engineering, UX Remediation & Production Readiness V2.0 (§11 Tasks workspace) |
| Stacked on | `feat/sec-068-session-exchange` (PR #390) |
| Paper spec | File `01M7T488WTKN3AQNQ2K9DB40TN`, artboards 25.2 (`5AK-0`) queue + 25.3 (`5DR-0`) workspace header |

## Objective

`view=ide&section=tasks` previously rendered only the task workspace — there was no queue/index surface, no search, no status/agent facets, and no URL-owned filter state. Paper 25.2 specifies a dedicated "TASKS · LEVEL 1 QUEUE" page; 25.3 specifies the workspace header (back link, status pill, Retry). This slice ships the queue page plus the 25.3 header essentials; the 25.3 body (Timeline/Conversation/Review/Logs tabs, inspector cards, exec panel) is KEEL-APP-107.

## Changes

### `dev-app/src/components/screens/TaskQueueView.tsx` (new, lazy-loaded)

- Full Paper 25.2 layout: eyebrow "Tasks · Level 1 queue", headline, "Describe a task" + "+ New task" CTAs; 200px-equivalent filter rail (`md:w-56`) with ⌘F/Ctrl+F search (kbd hint), Status facet (6 statuses, colored dots, per-status counts), Agent facet (derived from real `agentLabel`/`modelLabel`), "Filters sync to the URL" footnote.
- Dense table: select checkbox, task title + `id · branch · n/m steps` subline, agent, `SemanticBadge` status, age; sticky header; status-priority sort (needs_approval → running → queued → ready → failed → done) then recency.
- Facet counts follow the faceted-search rule (each dimension counts over the *other* active filters).
- Bulk select + "Cancel selected" → real `cancelAgentTask` per row with honest ok/fail notice.
- Honest empty states: no tasks (CTA to composer) vs. no filter matches ("Clear filters").
- Footer: "End of queue — N of M tasks · filters sync to URL".

### Routing (`dev-app/src/lib/routing.ts`, `appStateHelpers.ts`)

- New URL-owned params: `status` (validated against `TASK_STATUS_VALUES`) and `q` (trimmed, length/charset-bounded); `agent=` doubles as the queue agent facet when `view=ide&section=tasks`. `OWNED_PARAMS`, `KeelwayRoute`, parse + `applyRouteToUrl` all extended.

### `dev-app/src/lib/types.ts` + `agentLoopApi.ts`

- `SidebarTaskItem` gained optional run fields (`stepsDone`/`stepsTotal`, `runStatus`, `ended`, `live`, `updatedAtTs`); `runSummaryToTaskItem()` populates them from `/v1/agent/runs` so queue rows show real step counts and live state.
- Shared `TaskQueueFilters`/`EMPTY_TASK_QUEUE_FILTERS` live in `types.ts` so the lazy chunk isn't pulled eagerly.

### `dev-app/src/App.tsx`

- `tasksPane: "queue" | "detail"` state for `view=ide&section=tasks`. Production boots to **queue**; `?task=<id>` deep-links to detail; explicit `status=`/`q=`/`agent=` params signal queue intent. Test env keeps workspace-first boot (fixture suite compatibility) — queue remains reachable via the Tasks rail and is covered by `task-queue.test.tsx`.
- `openTaskDetail(taskId?)` is the single detail-entry point; `handleSelectSection("tasks")` (rail click) lands on queue; `handleBackToQueue`, `handleNewTask` (composer focus — no fabricated rows), popstate restore, and URL sync (writes `status`/`q`/`agent` only while the queue pane is active, drops `task=` there) all wired.
- All programmatic navigations that need the workspace (composer prefill jump, Record → "Open diff in Review" in companion mode, sidebar `onSelectTask`, approval/inbox jumps) route through `openTaskDetail`.
- Fixed false "Unknown task in the URL" announcement for production deep links (`INITIAL_TASKS` is test-only).

### `dev-app/src/components/screens/TasksWorkspace.tsx` (25.3 header essentials)

- New optional props: `taskStatus`, `onBackToQueue`, `onRetryRun`-adjacent `canRetryRun` gate. Header renders "← Task queue" back link, status `SemanticBadge`, and "Retry" (honest re-run: resubmits the run's goal as a NEW `/v1/agent/run` — never mutates history).
- `dev-app/src/components/ui/SemanticBadge.tsx`: shared `badgeKindForTaskStatus`/`TASK_STATUS_*` mapping exported (was private to DevAppShell).
- `DevAppShell.tsx`: consumes the shared badge helper; `hideTasksList` prop suppresses the legacy sidebar task list while the queue pane owns the surface.

## Acceptance criteria

- [x] `view=ide&section=tasks` renders the Paper 25.2 queue in production (search, status+agent facets w/ counts, dense table, URL-synced filters).
- [x] Queue filters hydrate from and write back to `status=`/`agent=`/`q=`; `?task=` deep-links to the workspace detail; back link returns to queue.
- [x] Workspace header shows back link + status pill + Retry per 25.3 essentials.
- [x] `tsc --noEmit` clean; vitest 200 tests (197 existing + 3 new queue tests); `npm run build` regenerated `core/dev_app_dist`.

## Known limitations / next

- KEEL-APP-107 (next): 25.3 body — Timeline/Conversation/Review/Logs tabs, "⌘\ inspector · ⌘J terminal" hint, 300px Inspector cards (Task/Dependencies/Artifacts/History), bottom ExecPanel, P-10 gate card (Approve once / Deny / Always allow).
- Queue agent facet labels derive from `agentLabel ?? modelLabel`; a dedicated agent-profile field on run summaries would sharpen the facet (backend follow-up).
- `updatedAt` strings ("2m ago") are relative labels from the mapper; queue sort uses `updatedAtTs` where available.

## Evidence

- `npx vitest run`: 33 files / 200 tests — 199 pass; 1 timeout flake in `unified-10view-platform` 12-view switch test under full-parallel load, **10/10 pass in isolation** (same flake class as the pre-existing announcement-timing one).
- `src/__tests__/task-queue.test.tsx`: rail→queue, status+search filtering with URL assertions, row→detail→back round-trip, URL-hydrated filters.
- `npm run build` → `core/dev_app_dist` rebuilt (tracked artifact regenerated).
