# No-Code Tasks Workspace V2 — §9 Spec

> KEEL-DSN-012 · 2026-12-01 · Redesigns the Tasks experience into a professional operational workspace. Grounded in shipped code: `TasksWorkspace.tsx` (single-task run surface: plan steps, step receipts, P-10 proposals, review drawer, sandbox terminal, logs), `NoCodeBuilderView.tsx` (idea → blueprint generator), `TaskStatus` enum, `P10ApprovalProposal`/`P10ApprovalReceipt`, `StepReceiptItem`, `RailSection="tasks"`.

## 1. Information architecture

The Tasks surface has **two levels**, not one:

```
LEVEL 1 — TASK QUEUE (new)
  searchable/filterable list of all tasks across agents
      │ select
      ▼
LEVEL 2 — TASK WORKSPACE (existing TasksWorkspace, reorganized)
  plan · receipts · conversation · review · terminal · logs
```

Today only Level 2 exists (one task at a time, reached via `?task=` deep link). Level 1 is the missing operational layer §9 requires.

## 2. Level 1 — Task Queue layout

```
┌─────────────────────────────────────────────────────────────┐
│ TASKS                                    [+ New task] [⌘K]  │
├──────────────┬──────────────────────────────────────────────┤
│ FILTERS      │ LIST                                    ⌘F   │
│ Status       │ ┌──────────────────────────────────────────┐ │
│  ● needs     │ │ ▸ Fix flaky CSP test        review-bot   │ │
│    approval  │ │   needs_approval · P1 · 2m ago           │ │
│  ● running   │ ├──────────────────────────────────────────┤ │
│  ● queued    │ │ ▸ Rotate vault keys          maintainer  │ │
│  ● done      │ │   running · P2 · step 3/7 · receipt chain │ │
│  ● failed    │ ├──────────────────────────────────────────┤ │
│ Agent ▾      │ │ ▸ Draft release notes       writer-agent │ │
│ Priority ▾   │ │   done · receipt rcpt_9f2… verified      │ │
│ Workspace ▾  │ └──────────────────────────────────────────┘ │
│ [search box] │                                            │
└──────────────┴──────────────────────────────────────────────┘
```

- **Search**: title, task ID, agent name, branch — client-side filter, `⌘F` focuses.
- **Filters**: status (TaskStatus), priority, agent, workspace/branch. Filter state in URL (`?status=&agent=`) so views are shareable — extends existing `?task=` routing.
- **Row anatomy**: status dot + title + agent name + status chip + priority + relative time + receipt-chain indicator (`chain ✓` when sealed). Attention rows (`needs_approval`) get `--accent` left border — they sort first.
- **Bulk actions**: select → approve-all-eligible is **never** offered (P-10 is per-decision); bulk = cancel/retry/archive only.
- **Empty state**: "No tasks yet" + two paths — create manually or describe an outcome and let the planner propose (progressive disclosure, §9 requirement).
- **First-use state**: single primary action "Describe a task" → opens guided composer; advanced fields (agent, branch, model) collapsed under "Details".

## 3. Level 2 — Task Workspace reorganization

Existing `TasksWorkspace` keeps its engine (plan steps, receipts, P-10, review, terminal, logs) but regroups into tabs/panels:

| Region | Contents | Default |
|---|---|---|
| Header | title · task ID mono · agent · branch · status chip · Stop/Retry/Cancel | always |
| Main column | **Timeline** (default) — execution timeline merging plan steps + step receipts + conversation turns + gate events in one chronological strip | open |
| | Conversation (composer + messages) | tab |
| | Review (diff hunks) | tab, auto-opens on `awaiting_approval` |
| Right inspector | task metadata, dependencies, artifacts, history | collapsed |
| Bottom panel | sandbox terminal + logs (merged, tabbed) | collapsed |

- **Execution timeline** is the new canonical view: each row = timestamp + actor (user/agent/gate/system) + action + receipt link. This is what competitors call "run trace" — Keelway's version is receipt-anchored.
- **Approval requirements** surface inline in the timeline at gate events AND pinned in inspector — never only in a drawer.
- **Dependencies**: shown in inspector as a mini-list (blocked-by / blocks) — honest `waiting-on` states.
- **Retry/cancel**: header actions with confirm for cancel; retry preserves task ID and appends a new attempt segment to the timeline (history is append-only, matching the receipt-chain model).
- **Failure explanation**: failed tasks show a plain-language cause line + the failing step receipt + "what to try" — never a raw stack trace (error_disclosure rules).
- **Keyboard**: `j/k` or arrows move through queue rows; `Enter` opens; `Esc` back to queue; `a` approve / `d` deny when a P-10 gate is focused; `?` shortcut sheet. Full map in §13 handoff.

## 4. Progressive disclosure (no-code promise)

- Beginner path: "Describe a task" → planner proposes steps → user approves plan once → runs with gates as needed. No exposure to agents/workflows/receipts unless opened.
- The queue's default columns hide mono metadata (receipt IDs, branch) behind the inspector — visible on demand, not by default.
- Advanced concepts (workflows, KFlow, multi-agent) live in their own views; Tasks links to them contextually ("open in workflow canvas") rather than duplicating.

## 5. Honest-state requirements (non-negotiable)

- A task shows `running` only while a live run exists (state-honesty contract §8.1).
- `offline` queue = read-only banner + disabled actions; queued tasks show "will resume on reconnect" only if the runtime actually queues them — otherwise "paused — runtime unreachable".
- Denied tasks stay in history with the denial receipt — never deleted or silently retried.
- Dry-run/preview tasks are labeled as such; they produce no receipts.

## 6. Implementation mapping

| Spec element | Existing code | Gap |
|---|---|---|
| Level-1 queue | none — tasks reached via deep links | **new** `TaskQueueView` + URL filter params |
| Timeline | `stepReceipts` + conversation + proposals exist as separate streams | **new** merged timeline component |
| Inspector | `LiveExecutionDrawer`, AgentProfilePanel | unify task-scoped inspector |
| Header actions | Stop exists; Retry/Cancel missing | add with confirm flows |
| Failure explanation | error states exist per-component | add cause-line + suggestion pattern |
| Filters/search | none | new, URL-synced |
| Bosun | `BosunDock` on workspace | extend to queue (aggregate state = worst-of-visible) |
