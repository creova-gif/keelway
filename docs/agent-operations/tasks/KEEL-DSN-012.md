# KEEL-DSN-012 — App shell V2 spec + No-Code Tasks workspace V2 (§7–9)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `docs/brand-v2-shell-tasks`
- **Paper source**: file `01M7T488WTKN3AQNQ2K9DB40TN`, page `25 - Screens V2` (p-O-0): `25.1` frame `57F-0`, `25.2` frame `5AK-0`, `25.3` frame `5DR-0`

## Objective

V2.0 prompt §7 (app shell redesign) + §9 (special-priority No-Code Tasks workspace). Specs + hi-fi Paper artboards; no production code this slice.

## What changed

| Deliverable | Location |
|---|---|
| App shell spec — 5 fixed regions (rail/sidebar/workspace/inspector/execution panel) + unified status bar; keep/kill decisions on existing chrome (rail preserved, journey bar demoted to golden-thread scope, PlatformWorkspaceBar consolidated away); breakpoints; implementation mapping to real components | `docs/design/APP_SHELL_V2.md` |
| No-Code Tasks spec — two-level IA (new Level-1 task queue + reorganized Level-2 workspace), queue layout/filters/URL-synced state, timeline as canonical run view, inspector contents, header actions, progressive-disclosure path, honest-state requirements, implementation mapping | `docs/design/NO_CODE_TASKS_V2.md` |
| Paper page **25 - Screens V2** created with 3 artboards | `p-O-0` |

## Design decisions

- **Shell preserves shipped chrome** — 12-view `PlatformViewId` rail and `⌘K` palette stay; `PlatformWorkspaceBar` is consolidated into the sidebar header (removes a redundant header row, per §7 "eliminate redundant headers").
- **Status bar is the single connectivity truth** — replaces scattered per-view connection badges; offline → red dot + read-only + disabled-with-reason.
- **Task queue is new Level 1** — today tasks are only reachable via `?task=` deep links into the single-task `TasksWorkspace`; §9 requires the searchable/filterable operational list. Filter state syncs to URL params alongside existing routing.
- **P-10 stays per-decision** — bulk approve-all is explicitly not offered; bulk actions limited to cancel/retry/archive.
- **Timeline is receipt-anchored** — merges plan steps + step receipts + conversation + gate events chronologically; gate events render inline with decision buttons (approval never only-in-a-drawer).
- **Retry = new attempt segment** — history append-only, matching the Merkle receipt-chain model; denied tasks persist with denial receipts.

## Verification

- Specs grounded in real code: `TasksWorkspace.tsx` props, `TaskStatus`/`RailSection`/`PlatformViewId` types, `P10ApprovalProposal`/`StepReceiptItem`, `NoCodeBuilderView.tsx`, `GoldenThreadJourneyBar`, `PlatformWorkspaceBar`, `CommandPalette`.
- Paper: 1 page + 3 artboards created, all node trees returned successfully.
- Docs-only diff; no code paths touched.

## Files

- `docs/design/APP_SHELL_V2.md` (new)
- `docs/design/NO_CODE_TASKS_V2.md` (new)

## Next

- Remaining §8 priority screens (~25 more): agent command center, registry, creation wizard, workflow editor, sessions, orchestration, approval queue, logs/traces, model config, tools/MCP, skills, marketplace, schedules, cost monitoring, audit history, runtime health, settings, notifications, help, error recovery, update experience
- §10–11 website ecosystem + CLI/desktop surfaces
- §12–13 a11y annotations + implementation handoff
