# CUSTOMER JOURNEYS — Test Contracts

Six journeys from the P0 directive as executable acceptance criteria. Each names the current verdict (audited) and what must be true for it to pass. Journeys run on the isolated stack (`control-keelway`) against real DBs — never fabricated.

## Journey A — First-time developer
Install/open → configure model → connect repo → create task → observe execution → review changes → done.

| Step | Current state | Required |
|---|---|---|
| Model setup | ● onboarding step 2 real | keep |
| Connect repo | ○ absent (workspace bind is a path input prefilled wrong — D-019) | real open/clone + GitHub connect |
| Create task | ● composer → live run | keep |
| Observe execution | ○ manual step-driving; plan stalls at 0/4 (D-013); Bosun can hang (D-014) | auto-advancing plan, live step feed |
| Review changes | ◐ Files/diff real but nothing produces changes in this journey | diff populated by real run output |

## Journey B — Parallel development
Two isolated sessions → independent tasks → inspect → resolve conflicts → review.

| Current | Required |
|---|---|
| ○ 1 session/queue exists; parallel isolation not exposed in UI | Sessions list with 2 concurrent runs (worktree isolation exists backend-side — verify binding) |

## Journey C — Governed execution
Task requiring approval → review proposed action → approve/deny → verify audit record.

| Step | Current | Required |
|---|---|---|
| Submit gated task | ● run dispatch real | keep |
| Approval card | ◐ real card UI, but a **fabricated** pending approval ships in the queue (D-003) | approvals sourced from sessions only |
| Approve | ● p10.held→approved proven in earlier demo footage | same, plus receipt links to tape seq |
| Audit record | ● real hash-chained ledger + verify | keep |

## Journey D — Workflow automation
Create supported workflow → validate → execute → inspect → recover from controlled failure.

| Current | Required |
|---|---|
| ◐ KFlow studio (AST-centric) + real DAG engine + 6-template catalog (`/v1/workflows/catalog`) | Template install → run → scorecard (`/v1/workflows/dag/runs/{id}/scorecard` exists) surfaced in Workflows UI |

## Journey E — Extension lifecycle
Discover → inspect permissions/provenance → install → use → uninstall.

| Current | Required |
|---|---|
| ◐ KHub verified catalog (real digests); no visible install/config/uninstall flow; fake publisher tiers (D-012) | Extension detail page w/ permissions + signature verification + working install/uninstall |

## Journey F — Sovereign operation
Run local-only task → inspect actual outbound activity → review policy decisions → handle unavailable external services.

| Current | Required |
|---|---|
| ○ "sent: unmeasured"/"No counter yet" (D-018); "Offline (setting)" vs "Egress open" contradiction (D-011); SSE-failure fabricates success (D-004) | Real egress counter + policy decisions in Activity; unreachable-backend = explicit error state |

## Verification harness
Each journey = one Playwright spec under `dev-app/e2e/` driving the isolated stack; final step asserts a tape-verified receipt via `GET /v1/audit/verify` + task flight file. Journey runs are also the "after" evidence for END_TO_END_EVIDENCE.md.
