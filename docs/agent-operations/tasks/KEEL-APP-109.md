# KEEL-APP-109 — P-10 approval queue surface (artboard 25.9, ACCESSIBILITY_V2 §Approval queue)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-109-approval-queue`
- **Design source**: `docs/design/SCREEN_INVENTORY_V2.md` row 14 / Paper artboard **25.9**, `docs/design/ACCESSIBILITY_V2.md` §"Approval queue (25.9)", `IMPLEMENTATION_TRACEABILITY.md` §3 item 3

## Objective

Consolidate every pending P-10 gate into one decision queue instead of requiring the user to open each task workspace. Per-decision only — no bulk approve — with risk tiers, waiting-time labels, and the full guarded decision path (preview locks, click-only external-send confirm, scoped-rule grants, receipts) identical to the workspace card.

## What changed

| File | Change |
|---|---|
| `dev-app/src/components/screens/ApprovalQueueView.tsx` | **New** — two-pane queue: left listbox of pending proposals (Tier-3 external gates sorted first, then oldest-waiting), right detail pane rendering the real `P10ApprovalCard`. `needs_approval` tasks with no proposal object are listed under "Held at workspace gate" and deep-link into the Level-2 workspace (honest — the live agent-loop gate lives there). Keyboard map per ACCESSIBILITY_V2: `j/k`/`↑↓` move, `Enter`/`v` review, `a` allow once, `s` scoped grant, `d` deny, `Esc` clear. Waiting-time label ticks every 30s. Offline renders a read-only facts panel — never the card, which would fabricate a local receipt |
| `dev-app/src/components/screens/P10ApprovalCard.tsx` | Optional `actionsRef` prop exposing guarded `allowOnce`/`openScopedRule`/`deny` so the queue can drive decisions through the same code path as pointer/keyboard — every method re-checks preview lock, click-only gate, in-flight submit, and recorded receipt |
| `dev-app/src/components/screens/TaskQueueView.tsx` | `approvalsCount` + `onOpenApprovals` props → "Approvals (N)" entry-point button in the queue header |
| `dev-app/src/lib/routing.ts` | `pane` added to `OWNED_PARAMS`, `KeelwayRoute`, parse + `applyRouteToUrl` — `?pane=approvals` deep-links the queue; serialized only when the tasks section is showing the queue pane (not the workspace) |
| `dev-app/src/lib/appStateHelpers.ts` | `readInitialUrlState` returns `pane` |
| `dev-app/src/App.tsx` | `tasksPane` state (`queue`/`approvals`), popstate + urlSync wiring, `pendingProposals` memo (`INITIAL_PROPOSALS` minus receipted), lazy `ApprovalQueueView`, render branch `taskDetailOpen ? workspace : pane === "approvals" ? queue : taskQueue` |
| `dev-app/src/__tests__/approval-queue-view.test.tsx` | **New** — 11 tests: tier ordering, text-chip risk tiers, receipt state, held-task deep-link, empty state, offline read-only (no decision surface), j/k+Enter focus, `a`/`d` guarded submissions, offline keyboard inertness, waiting label + Back |
| `core/dev_app_dist/` | Rebuilt (`npm run build`) — `ApprovalQueueView` ships as its own 8.6 kB lazy chunk |

## Design decisions

- **Pane, not rail view**: the queue is a Level-1 pane inside the existing Tasks section (`?pane=approvals`), avoiding a 10th/11th rail-view type conflict and keeping the "Tasks" mental model — approvals are gated *tasks*.
- **Real card, real guards**: decisions never bypass `P10ApprovalCard`. `actionsRef` methods no-op under the same guards as clicks; queue-level `a`/`s`/`d` additionally require `isTrustedUserEvent` and `!offline`.
- **Honest offline**: `P10ApprovalCard` records a fallback receipt even without a submit handler, so rendering it offline would fabricate a decision. Offline shows proposal facts + "decisions disabled" copy instead.
- **Held gates deep-link**: `needs_approval` sidebar tasks without a proposal object (live agent-loop `pending_approval`) get a "Held at workspace gate" section that opens the task workspace — no fabricated decision surface.
- **Attention-first ordering**: Tier-3 (external egress / regulated domain) above Tier-2, then oldest `createdAt` first — longest-unattended gates surface on top.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/approval-queue-view.test.tsx`: 11/11 pass
- `npx vitest run` (full suite): 219 passed; 6 failures in `unified-10view-platform` / `phase5` / `phase7` were 20s-timeout flakes under 34-worker contention — all 3 files pass when rerun (10/10, 5/5)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- `INITIAL_PROPOSALS` is still the single static demo proposal (`prop-csp-pytest`); the queue aggregates whatever proposals exist — wiring live `/v1` gate proposals is the parallel Frontend-V2 data-layer work (#384).
- `pane` is only honored inside the tasks section; other sections ignore it (stripped on serialize).

## Next

- `IMPLEMENTATION_TRACEABILITY.md` §3 item 4: high-contrast theme tokens (DS2 §2.1)
- §3 item 5: orchestration graph view (artboard 25.8)
