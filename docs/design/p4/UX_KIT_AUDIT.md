# UX Kit Audit — console surfaces vs Paper kit canon

Date: 2026-12-22 · Author: Devin · Task: KEEL-APP-124
Source of truth: Paper file `01M7T488WTKN3AQNQ2K9DB40TN` ("Keelway — Brand Kit & Homepage"), pages 10 (Product Screens), 33 (Shell Directions), 35 (Component System). Kit canon wins over generic heuristics — per the skill's own rule, the brief wins.

## 1. Kit canon (extracted)

### Chrome invariants (page 33.5 — non-negotiable, ADR-level)
1. **Titlebar carries truth** — workspace, branch, pending-gate count live in window chrome.
2. **Rail badges are live state** — every badge is a real count; "a badge that can lie makes the whole shell a liar."
3. **⌘K is the verb surface** — every shell action palette-reachable, named as a verb.
4. **Gates are unmissable** — a pending gate renders somewhere that can't be scrolled/collapsed/docked away.
5. **Evidence one chord away** — logs, tape tail, receipts always ⌘J.
6. **Status bar tells mode and health** — runtime health, mode, offline state always in the bottom bar.

### Shell decision (page 33.6)
Direction A "command deck" is the default shell: intent column + dedicated evidence column (tape/diff/context); Direction B fleet table becomes an overlay mode (⌘⇧O). Build order: (1) evidence-column slots — **already shipped** as `SessionContextPanel` (Files diffs / Activity tape / Plan + LAST RECEIPT seq deep-link); (2) ⌘⇧O fleet overlay — `FleetOverlay`, attention-first rows, bare dot+word status; (3) >3-run suggestion — `Fleet ⌘⇧O` affordance appears in the Runs header once >3 sessions run; status-bar `N running` opens it too.

### Product-screen grammar (page 10)
- Rail labels are nouns; active view gets a **brass leading rule**, never a filled chip.
- Status is **dot + word, never a badge** ("status is a dot + word, never a badge" — fig 10.2).
- Top bar = workspace + journey context + gate count only.
- Record ledger rows append-only; selected row = brass leading rule; denied entries stay visible.
- Diff = mono 13px, **±8% tinted washes** on add/remove lines, never solid fills; context lines dim.
- Never ships: decorative buttons, badge counts that open nothing, fake live data, gradient panels, avatar clusters, notification bells without a queue behind them.

### Component grammar (page 35)
- **Status chips**: dot + text, thin border, seven variants — neutral / verified / held·P-10 / failed / info / running (≤2s pulse) / gated.
- **Receipt line**: hash never truncated mid-hash; verdict chips ALLOW green / DENY red / EVAL brass; `sig ✓` + timestamp.
- **Stat card**: mono kicker + mono value + subline. `"unmeasured"` / `"not tracked"` are first-class display values — a number we don't have renders as absence, never estimated.
- **List row**: attention = accent left border + dot; meta right-aligned.
- **Loading**: skeleton mirrors final layout; no spinners except inline button submits; `aria-busy` on the region.
- **Empty**: mono kicker + one line + one action — never "nothing here".
- **Actions** (35.1): primary = brass fill, **one per view**; secondary = hairline border; tertiary = text-only accent; icon button 32px + aria-label + tooltip; destructive = error outline w/ confirm step — DENY in approval flow is **not** destructive; focus-visible = brass ring; density compresses padding, not type (13px held).

## 2. Compliance table (verified in code / live)

| Kit rule | Current state | Verdict |
|---|---|---|
| Rail active = brass leading rule | `PlatformViewList` `border-s-2 border-s-accent` on active | PASS |
| ⌘J logs / ⌘K palette | `DevAppShell` keymap: ⌘J logs, ⌘K palette, ⌘⇧A gates, ⌘⇧R record | PASS |
| Diff tinted washes | `--diff-add-bg` 12% / `--diff-del-bg` 14% alpha | PASS (slightly hot vs 8%) |
| Notification queue honesty | `InboxPopover` backed by real pending gates | PASS |
| Status = dot + word | `VerdictBadge`/`SemanticBadge` lead with 8px dot; `bare` dot+word in dense rows | PASS (U1) |
| One primary per view | Audited across all destinations; secondary actions demoted to hairline | PASS (U1) |
| Empty-state grammar | `EmptyState` kicker + title + action across all surfaces; rail empties converted | PASS (U2) |
| Loading = layout-mirroring skeleton | `kw-skeleton` static blocks + `aria-busy`; Evidence rail, DataTable, Skills grid, `SurfaceState kind="loading"` | PASS (U2) |
| Hash never truncated | `HashCode` primitive — full value, mono scroll, optional copy; applied to ledger rows, receipt rows, Merkle proofs, chain banners, tape detail | PASS (U3) |
| Gates unmissable in chrome | Status-bar `N gates` warning chip → queue; `document.title` carries `· N gates`; rail badge retained | PASS (U4) |
| Titlebar truth | `DesktopTitleBar` composes `Keelway · workspace · ⎇ branch · N gates`; web tab title carries destination · gates | PASS (U4) |
| Skeleton stat values | Stat strip shows real values; honest `unmeasured` for egress | PASS |
| Skeleton loading regions | — | FAIL (above) |
| Mono kickers | Eyebrows `RUNS · N SESSIONS`, `VERIFICATION HEALTH` match kit style | PASS |

## 3. Competitor benchmark (2026-12)

Benchmarked against Devin Desktop, Google Antigravity, Capy, Qoder, and Kilo Code. Principles worth adopting, mapped to Keelway surfaces:

| Product | Principle | Detail |
|---|---|---|
| Antigravity | **Attention-first grouping** | Agent Manager inbox groups threads by state — needs input / running / unread / idle — never by recency. "Keep the work that needs you in front; background tasks take a backseat." |
| Devin Desktop | **Spaces group the unit of work** | A space = sessions + PRs + files + shared context for one task. Sessions grouped by workspace, not a flat list. |
| Devin Desktop | **Status columns over lists** | Board groups sessions under Running / Waiting for review / Done — state is the grouping axis. |
| Devin Desktop | **Session lock while running** | Running sessions render greyed + read-only until the agent finishes — no accidental edits into a live run. |
| Capy | **Pre-spend approval cards** | Approval card shows goal, budget, estimate, crew size, models, and the proof per step — "nothing starts until you approve." Budget extension = second card showing what's in use vs what each choice adds. |
| Capy | **Live goal tabs** | A goal opens as a pinnable live tab beside chat: current value, per-part progress, chart over time, budget spent. |
| Capy | **Quiet batching** | Crew completions batch into a single wake — "swarms stay quieter as they scale." One notification per session per need (Devin does the same). |
| Qoder | **Three-column delegation** | Task list · conversation · deliverables (Summary checklist + Changed Files + diff). "Define the goal. Review the result." |
| Qoder | **Strong folding** | Conversation aggressively collapses thinking/tool noise — only core progress nodes stay visible. |
| Qoder | **Spec review with annotations** | Structured Spec artifact reviewed in-place; annotate specific sections, feedback goes straight to the agent. |
| Kilo Code | **Granular per-tool permissions** | Allow/Ask/Deny per tool with glob rules; enforcement fails closed when policy can't be verified — mirrors our P-10/APPROVE_AGENT_STEPS posture. |
| Kilo Code | **Activity + context strip** | Task timeline bar colored by activity type (read/write/tool/error) + context-window segments (used/reserved/available) atop the chat. |
| Devin Desktop | **One notification per session** | Single OS notification when a session finishes or needs input — no per-event spam. |

Already aligned: one accent = next step (Capy/Devin restraint ≙ kit's one-brass-primary); three-column workspaces (Evidence workspace ≙ Qoder delegation layout); approval gating (P-10 ≙ Capy pre-spend card, Kilo fail-closed).

## 4. Fix backlog (stage order)

- **U1 — Status grammar**: add leading status dot to `VerdictBadge`/`SemanticBadge`; downgrade pill-badges to dot+word where the kit grammar applies (list rows, ledger, table cells). Cap one brass-primary per view — demote secondary filled buttons to hairline. **[DONE]**
- **U2 — Empty + loading grammar**: `SurfaceState` loading → skeleton that mirrors final layout (`aria-busy`); empty states → mono kicker + one line + one action. **[DONE]**
- **U3 — Receipt/hash integrity**: never truncate mid-hash — mono scroll or copy affordance (kit's receipt-line pattern) on all `#seq`/receipt-hash displays. **[DONE]**
- **U4 — Chrome truth**: pending-gate count into the top/status chrome; verify titlebar carries workspace · branch · gates per invariant 1. **[DONE]**
- **U5 — Shell direction A**: evidence-column slots on the Runs workspace (tape/diff/receipt ride the right edge), ⌘⇧O fleet overlay — the 33.6 build order. Larger slice; after U1–U4. **[DONE]** — slot (1) pre-existed as `SessionContextPanel`; shipped `FleetOverlay` (⌘⇧O, attention-first) + >3-run suggestion + status-bar `N running` opener.
- **U6 — Attention triage** *(Antigravity/Devin)*: group the Tasks queue and Approvals queue by attention state — needs-you (pending gates, failed) / running / done — not recency. Section headers with real counts, no fabricated groups. **[DONE]** — `TaskQueueView` renders `Needs you / Working / Queued / Done` groups (`role="group"` + count kickers); the sort is group-first so roving-index order always equals DOM order. Approvals queue was already attention-scoped (pending + held-at-gate).
- **U7 — Approval decision context** *(Capy)* — **DONE**: pending P-10 card dl now carries Blast radius (diff-line count · edited target · shell cwd · egress host), Budget (`≤ N B outbound` when estimated), and Record plan (`Decision → platform tape #N`, candidate non-link while pending). Goal = title/summary/why (pre-existing); nothing executes until approve (gate unchanged). Budget-extension re-ask (in-use vs added) has no runtime data source — deferred to T6.
- **U8 — Deliverables + strong folding** *(Qoder/Antigravity)* — **DONE**: `TaskTimeline` folds consecutive observation receipts (read/searched) into `N inspection steps` milestone nodes, collapsed by default, expandable to the verbatim rows; deliverable/verifiable receipts (edited/command/test), plan, gates and messages always render inline. Deliverables lane already satisfied by `SessionContextPanel` (Files = changed hunks per path, Activity = receipts + tape, Plan = spec); verified in U5.
- **U9 — Notification discipline** *(Devin/Capy)* — **DONE**: `NotificationItem.group` dedup key + `hasUnreadNotificationGroup` — queue growth pushes one approvals wake while unread; new `session-completions` group batches task→done transitions into a single "N sessions completed" wake targeting the runs view. Per-event chrome removed: `ToastViewport` deleted (toasts still record into the persistent center via the existing bridge; center = the only queue).
- **U10 — Session lock + activity strip** *(Devin/Kilo)* — **DONE**: `segmentActivity` buckets real tool events into read/write/tool/error; live-run header renders the segmented strip + legend plus `context · unmeasured` (no token fields on `AgentRunState` — honest). Session lock: `ReviewChangesContent.sessionLocked` disables Keep/Revert/Ask while a live run can still write; running queue rows carry the `locked` badge.
- **T6 — Live approval contract** *(F-3)* — **DONE**: live decisions post `{approved, remember?, arguments?, reason?}` through `/v1/agent/approve`. Edit-then-approve is now real: `approve_pending` re-checks edited args against manifest + policy fail-closed, restores the pending on refusal (`arguments_rejected`), refuses edits on quorum-gated calls, and tapes `arguments_modified` + `original_arguments` on `approval_granted`. Deny `reason` tapes verbatim. UI: refusal throws → card `submitError`, gate stays pending — the previous path sealed a *decided* receipt on server rejection. `P10ApprovalReceipt.recordSeq` optional — live receipts render "recorded — see tape" instead of the magic `1284`.

## 5. Non-goals

- No color/token changes — canvas/ink/brass already match kit tokens exactly.
- Uppercase mono kickers are kit house style (eyebrows) — keep; not slop here.
- No marketing-site work in this task.
