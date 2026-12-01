# KEEL-APP-103 — Level-1 Task Queue view (NO_CODE_TASKS_V2 §2 / artboard 25.2)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-103-task-queue`
- **Design source**: `docs/design/NO_CODE_TASKS_V2.md` §2, Paper `p-O-0` artboard 25.2, `IMPLEMENTATION_TRACEABILITY.md` §3 item 1

## Objective

Implement the missing Level-1 operational layer for tasks: a searchable, filterable queue across all tasks, with URL-synced filter state, sitting above the existing Level-2 `TasksWorkspace`.

## What changed

| File | Change |
|---|---|
| `dev-app/src/components/screens/TaskQueueView.tsx` | NEW — queue surface: attention-first sort (needs_approval→running→queued→ready→failed→done), status checkbox rail, agent/priority/branch filters shown only when data carries the field, search, j/k/Enter/⌘F/Esc keyboard map, offline read-only mode, empty states |
| `dev-app/src/lib/types.ts` | `SidebarTaskItem` + optional honest fields `agentLabel`, `priority?: "P1"\|"P2"\|"P3"`, `receiptSealed` |
| `dev-app/src/lib/routing.ts` | Owned params `task_status`, `task_agent`, `task_priority`, `task_branch`, `task_q` + `KeelwayRoute` fields, parse/serialize |
| `dev-app/src/lib/appStateHelpers.ts` | `readInitialUrlState()` returns `queue` filter object from route |
| `dev-app/src/App.tsx` | `taskDetailOpen` level state (workspace stays default landing; queue via workspace "← Queue"); `taskQueueFilters` state seeded from URL; URL-sync writes queue params only on `view=ide&section=tasks`; popstate restores filters; lazy `TaskQueueView` chunk |
| `dev-app/src/components/screens/TasksWorkspace.tsx` | `onBackToQueue` prop + "← Queue" header button |
| `dev-app/src/__tests__/task-queue-view.test.tsx` | NEW — 9 tests: sort order, status/filter/search, honest-state column gating, offline read-only, row select, empty state, keyboard nav |
| `core/dev_app_dist/` | Rebuilt (`npm run build`); `TaskQueueView` emitted as lazy chunk |

## Design decisions

- **Workspace remains the default landing.** The spec's two-level IA is preserved (queue = Level 1, workspace = Level 2), but `section=tasks` still opens the workspace so the existing `?task=` deep-link contract and 203-test suite are unbroken. The queue is reached via the workspace "← Queue" button; flipping the default is a one-line change (`taskDetailOpen` initial state) pending product sign-off.
- **Honest-state rules (§5)**: agent/priority/branch filters and columns render only when ≥1 task reports the field; offline mode shows the runtime-unreachable callout and disables all actions; no fabricated status.
- **Component bug found by tests**: unchecking a status box in the default "all" state collapsed the filter to just that status — `toggleStatus` now seeds from the full set when selection is empty, and a full selection serializes to absent param.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run`: **212/212 passed** (33 files; +9 new queue tests)
- `npm run build`: success; `TaskQueueView-*.js` lazy chunk (8.55 kB) confirmed in `core/dev_app_dist`

## Known risks / notes

- `offline` prop is wired in the component but App does not yet pass a connectivity signal at this level (connectivity lives inside `TasksWorkspace`); queue offline mode activates once a shared signal exists — flagged for the status-bar backlog item.
- Queue filters persist in URL only while `section=tasks`; switching sections drops them from the URL but keeps in-memory state.

## Next

- `IMPLEMENTATION_TRACEABILITY.md` §3 item 2: unified status bar (APP_SHELL_V2 §4)
- Optional: CommandPalette "Task queue" entry + queue-as-landing flip on product sign-off
