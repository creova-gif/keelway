# KEEL-APP-117 — Receipt-joined timeline (traceability §3-4)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-04
- **Branch**: `feature/keel-app-117-receipt-timeline`
- **Design source**: `IMPLEMENTATION_TRACEABILITY.md` §2 rows "Task workspace reorganize" / "Receipt-anchored timeline" / "P-10 inline decisions" + §3 item 4

## Objective

Make the task workspace's live-run presentation a single canonical chronological timeline that merges every real data source — conversation, plan, tool receipts, and gate/approval events — instead of three disconnected sections (plan card, receipts list, message/proposal stack).

## What changed

| File | Change |
|---|---|
| `dev-app/src/lib/taskTimeline.ts` | **New** — pure `buildTaskTimeline(input)` model. Entries: `message` (ISO ts, untimestamped → top), `plan` (anchored at last `plan_initialized`, live step status), `receipt` (`tool_call` paired FIFO-per-tool with `tool_success`/`tool_error`; unpaired calls stay `running`, orphan results render honestly), `gate_event` (compact rows for `approval_granted/denied/auto_granted`, `quorum_*`, `policy_denied`, `diff_proposed`, `task_cancelled`), `gate_proposal` (interactive P-10 slot). Unknown event types skipped — nothing fabricated. |
| `dev-app/src/components/screens/TaskTimeline.tsx` | **New** — `TaskTimeline` renderer (`<ol aria-label="Session timeline">`, per-entry `HH:MM:SS` chips, tone-coded gate rows). `StepReceiptRow` + `resolveStepBadgeKind` moved here and exported so the static path shares one implementation. `TimelinePlanBlock` preserves the existing collapse-on-pending behavior. |
| `dev-app/src/components/screens/TasksWorkspace.tsx` | Live-run path (`liveRun != null`) now renders `TaskTimeline` in place of the plan card + receipts section + conversation stack; static/demo path pixel-identical. `renderProposalCard` extracted so the same `P10ApprovalCard` wiring (heading ref, ⌘⇧A shortcut focus, decided-receipt lookup, live approve/deny → `/v1/agent/approve`) serves both paths. Composer messages now carry `timestamp`. |
| `dev-app/src/__tests__/task-timeline.test.tsx` | **New** — 8 tests: merge ordering, call→result pairing (incl. FIFO + orphan result), pending card at request event + scroll-off fallback, gate/policy row labels+tones, unknown-event skip, static proposal/receipt interleave, component render + axe, empty state. |
| `dev-app/src/__tests__/live-agent-run.test.tsx` | "Live execution events" heading assertion → `Session timeline` list landmark (heading intentionally retired). |
| `docs/design/IMPLEMENTATION_TRACEABILITY.md` | §2 rows 49–51 → ✅; §3 item 4 struck — **§3 backlog fully closed**. |
| `docs/agent-operations/ACTIVE_TASKS.md` | APP-117 row added; stale statuses corrected (APP-103 → MERGED #384, APP-116 → MERGED #415, WEB-061 → MERGED #417). |
| `core/dev_app_dist/` | Rebuilt via `npm run build`. |

## Design decisions

- **Live path only**: the timeline is canonical where real chronology exists (`/v1/agent/*` state). Fixture/demo data lacks timestamps, so the static path keeps its existing sections — no fabricated ordering.
- **P-10 inline (P-10 spec)**: the pending approval's card renders at its `approval_requested`/`quorum_approval_requested` event timestamp. If the request scrolled out of `recent_events` (last-10 window), the card appends at `now` rather than disappearing. Quorum pendings still show the honest note in the run panel — no single-approver card, matching prior behavior.
- **Pairing honesty**: `tool_success`/`tool_error` events carry no `step_id`/`arguments`, so pairing is FIFO per tool name against the sorted event stream; the receipt keeps the *call's* target/path and adopts the *result's* status/output/duration.
- **Timestamps**: event `timestamp` is unix seconds → ms; messages/proposals use ISO → ms; missing ts sorts first (pre-run context).

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run`: **293/293 pass** (42 files; +8 new)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- `recent_events` is a last-10 window — early-run entries age out of the timeline on long sessions (backend limitation, same as the previous receipts section; a fuller event feed is a backend follow-up, not fabricated client-side).
- Messages created before this change (fixtures, restored sessions) have no timestamp and cluster at the top — honest "pre-run context" placement.
