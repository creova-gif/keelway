# COMPETITIVE UX MATRIX — AI Engineering Products

**Basis**: publicly documented product behavior (docs, changelogs, public demos) + observed conventions. Depth marked per row; where a claim is unverified it's labeled. Wappalyzer CSVs (where supplied) treated as architecture signals, not implementation proof — per brief.

Legend: ● strong · ◐ partial/adequate · ○ weak/absent · — unverified

## Core journey comparison

| Product | Time-to-first-task | Onboarding | Session model | Parallel agents | Review/diff | Approvals | Terminal | Shortcuts/palette |
|---|---|---|---|---|---|---|---|---|
| **Devin** | 1 prompt after repo connect | Connect repo → prompt | Long-running session, live activity feed | Multiple Devin sessions | PR-style diff review | Plan confirmation + command approval | Built-in | ◐ |
| **Cursor** | Instant (open repo → Cmd-K/Agent) | Install → open folder | In-IDE agent + inline edits | Background agents (web/PR-based) | Inline diff + review pane | Tool-call approval toggles | Integrated | ● (inherits VS Code) |
| **Windsurf** | Instant | Install → open folder | Cascade agent flow | ◐ | Inline diffs | Command approval prompts | Integrated | ● |
| **Claude Code** | One command in terminal | `claude` → auth → prompt | Terminal session, todo-tracked | Worktree subagents | Diff on request / PR | Permission prompts w/ allow-always scopes | Native | ◐ (CLI) |
| **Codex** | One prompt | Sign in → prompt | Cloud sandbox tasks | Parallel cloud tasks | PR/diff per task | Environment approval modes | Cloud env | ○ |
| **Linear** (PM) | n/a (issue = unit) | Workspace → team → issue | Issues as units | n/a | n/a | n/a | n/a | ● (Cmd-K exemplar) |
| **VS Code** | Open folder → edit | Editor-first | Copilot chat/edits panel | ○ | SCM diff | Copilot approval prompts | Integrated | ● |
| **GitHub** | Open repo → issue/PR | Repo → code → PR | Copilot Workspace/agents | Copilot coding agent tasks | PR review (industry standard) | Branch protection/required reviews | Codespaces | ◐ |

## Patterns worth adopting (not copying)

1. **Devin**: activity feed = the trust surface. Keelway's flight tape is *stronger* — surface it as "Session Activity" per run, not a global ledger tab.
2. **Cursor/Windsurf**: zero-nav-to-first-edit. Keelway equivalent: Home → New Session → prompt → live run in one shell.
3. **Claude Code**: honesty in the small — permission prompts name the exact command + cwd. Keelway's P-10 card already does this; keep and elevate.
4. **Linear**: keyboard-first speed + calm density. Keelway has ⌘K already; needs Linear's restraint (fewer statuses/badges per row).
5. **Devin/Factory/Conductor**: session list IS the sidebar. Keelway's 12-view rail should collapse into the Sessions list.

## Where Keelway can legitimately win (verified capabilities)

| Differentiator | Competitor baseline | Keelway today |
|---|---|---|
| Human-gated execution w/ receipts | Approval prompts w/o cryptographic receipt | P-10 + sha256 tape receipts (**real** — but D-004 must go before it's a claim) |
| Local-first sovereign execution | Mostly cloud | OpenCore local path (real); air-gap checks (real) |
| Deterministic workflows | Prompted agents | KFlow DAG engine (real, needs UX) |
| Audit ledger | Logs | Hash-chained `keelway_audit_events` (real) |
| Supply-chain verification | Marketplaces w/o sigs | KHub signed bundles (real — presentation too raw) |

**Honesty note**: none of these differentiators can be marketed while the UI fabricates parallel state (D-001..006). Fix truth first; the moat is real enough to sell on its own.

## Anti-patterns to avoid
- Devin's black-box opacity when sessions stall (Bosun's silent "Running" is the same trap).
- Cursor's notification noise — Keelway already over-notifies (Alerts+Notifications+Inbox+status chips).
- GitHub's tab sprawl — the 12-view sibling list reproduces it; consolidate.
