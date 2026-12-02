# KEEL-APP-107 — Paper 25.3 Task Workspace Body (Tabs, Inspector, Exec Panel)

**Status**: READY_FOR_REVIEW
**Branch**: `feat/app-107-workspace-body` (stacked on `feat/app-106-task-queue` / PR #394)
**Depends on**: KEEL-APP-103 (live run hydration), KEEL-APP-106 (queue↔detail panes)

## Objective

Implement the Paper 25.3 workspace *body*: the tabbed pane layout
(Timeline / Conversation / Review / Logs), the ⌘\ inspector column, and the
⌘J execution panel affordance — on top of the real `/v1/agent/*` state shipped
in APP-103. Zero fabricated data: every inspector/timeline field maps to a real
prop or `AgentRunState` field.

## What changed

### `dev-app/src/components/screens/TasksWorkspace.tsx`
- New `WorkspaceTab` union (`timeline | conversation | review | logs`) +
  `WORKSPACE_TABS` tab strip rendered under the 25.3 header via Radix Tabs.
- **Timeline** (default): "Execution timeline — receipt-anchored" header with an
  honest event/receipt count, then the existing live-run panel, plan card,
  step receipts, and P-10 approval cards (the gate lives here per Paper).
- **Conversation**: message list (moved out of the shared scroll column) with
  an honest empty state; timestamps rendered when present.
- **Review**: `ReviewChangesContent` inline over the workspace's own hunk state
  (same state the legacy aside drawer uses).
- **Logs**: embedded `LogsDrawerSection` (new `embedded` variant — flexible
  height, no drawer chrome) reusing the same log/terminal/network panels.
- Composer is now pinned below the tab panes instead of scrolling with content.
- **Inspector** (⌘\, default open, `aria-label="Task inspector"`, 300px aside):
  Task card (agent, status badge, branch, task id), Dependencies (honest
  "not tracked" copy — no dependency API exists), Artifacts (real diff hunks
  with +/− counts), History (real run status/policy/event count/persisted flag
  + `taskUpdatedAtLabel`). Close button + ⌘\ toggle.
- Keyboard: ⌘\ toggles inspector; ⌘⇧A now switches to the Timeline tab before
  focusing the approval heading (cards unmount on other tabs); newly arrived
  P-10 proposals auto-switch to Timeline so gate shortcuts stay reachable;
  task switches reset the tab to Timeline.
- New optional prop `taskUpdatedAtLabel` (wired from `SidebarTaskItem.updatedAt`).

### `dev-app/src/components/screens/TasksDrawers.tsx`
- `LogsDrawerSection` gains optional `embedded` prop and optional `onClose`;
  drawer behavior (`h-[300px]`, Close button) unchanged by default.

### `dev-app/src/App.tsx`
- Passes `taskUpdatedAtLabel={activeTask?.updatedAt}`.

### `dev-app/src/__tests__/task-workspace-tabs.test.tsx` (new)
- Tab strip renders, Timeline default shows receipts + timeline header,
  inspector shows real fields, pane switching works, ⌘\ + Close toggle inspector.

## Design decisions / honesty notes
- **P-10 gate placement**: Paper shows the gate as a Timeline event; the
  existing `P10ApprovalCard` (keyboard shortcuts, scoped rules, receipts) is
  reused inline on the Timeline tab rather than duplicated.
- **Review duplication**: the Review *tab* is the workspace surface; the
  existing aside drawer (`renderReviewInShell=false` path) is preserved for
  shell-driven diff jumps — both read the same hunk state.
- **Exec panel**: ⌘J already toggles the shell/workspace logs drawer; the tab
  bar advertises `⌘\ inspector · ⌘J terminal` per Paper. The Logs *tab* embeds
  the same panels so all four Paper tabs are reachable without leaving the pane.
- **No fabricated inspector fields**: Priority / Attempt / Workspace-name /
  dependency links have no backend source — omitted or shown as honest
  "not tracked" copy rather than invented values.
- Radix `Tabs.Content` unmounts inactive panes (keeps DOM/axe surface clean);
  the auto-switch-on-arrival effect preserves approval reachability.

## Verification
- `npx tsc --noEmit` — clean.
- `npx vitest run` — **202/202 pass** (200 prior + 2 new tab/inspector tests).
- `npm run build` — regenerates tracked `core/dev_app_dist`.

## Known limitations
- Attempt count / priority / cross-task dependency graph are not modeled by
  `/v1/agent/*` — inspector shows only real fields (documented above).
- Persisted idle runs still label "Queued …" in the queue (copy nit carried
  from APP-106 live drill).
