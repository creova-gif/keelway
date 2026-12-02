# Agent Lifecycle — Keelway Autonomous Agent Loop

> Program V2.0 deliverable · 2026-12-14 · Source: `core/api/routes.py` (`/v1/agent/*`), `core/agents/`, `dev-app/src/lib/agentLoopApi.ts`, `TasksWorkspace.tsx`.

## Endpoints

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/v1/agent/run` | `EXECUTE_AGENT` | Start a run (goal + model_id + workspace); signed-manifest path supported |
| GET | `/v1/agent/runs` | principal | List runs (live + persisted); returns `updated_at` (added APP-103) |
| GET | `/v1/agent/status/{id}` | principal | Full run state: plan, steps, messages, events, receipts, `live`/`resumable` flags |
| POST | `/v1/agent/step/{id}` | `EXECUTE_AGENT` | Advance one plan step |
| POST | `/v1/agent/approve/{id}` | `APPROVE_AGENT_STEPS` | P-10 gate decision |
| POST | `/v1/agent/cancel/{id}` | `EXECUTE_AGENT` | Cancel run |
| POST | `/v1/agent/resume/{id}` | `EXECUTE_AGENT` | Resume persisted session (COL-002) |
| POST | `/v1/agent/quorum-approve/{id}` | `APPROVE_TIER3` | Tier-3 quorum approval |
| GET | `/v1/agent/observe/{id}` | — | SSE live event stream |
| POST/GET/DELETE | `/v1/agent/sessions/{id}/share(s)` | `EXECUTE_AGENT` | Session sharing |
| POST | `/v1/agent/sessions/{id}/handoff` | `EXECUTE_AGENT` | Session handoff |
| POST | `/v1/agent/builder/{templates,scaffold,pack,unpack}` | mixed | Agent builder pipeline |
| GET/POST | `/v1/agents/registry[...]` | mixed | Signed agent manifest registry |

## Lifecycle states

The loop has **no explicit COMPLETED status** — `_agent_run_lifecycle()` derives it:

```
run created ──► running ──► awaiting_approval ──► running ──► completed
                  │              (P-10 gate)          │
                  ├──► failed                     ├──► failed
                  └──► cancelled                  └──► cancelled
```

- `completed` = every plan step `status==="completed"`.
- `awaiting_approval` surfaces the P-10 gate card on the workspace **Timeline** tab.
- Server restart → runs persist with `live:false, resumable:true` → UI shows **PERSISTED** badge + **Resume session** (verified live).

## Frontend mapping

| Backend state | UI |
|---|---|
| `live:true` + running | Live panel, plan steps, event receipts streaming |
| `live:false, resumable:true` | "persisted" badge, controls suppressed, Resume button |
| `awaiting_approval` | P-10 card on Timeline; ⌘⇧A jumps to it |
| plan steps | Step list with per-step status; `{N} events · policy {policy}` meta |
| receipts | Receipt-anchored timeline rows ("Execution timeline — receipt-anchored") |

## Governance hooks

- **Three-tier autonomy** (AGENTS.md §6): Tier-3 actions need cryptographic human approval nonce → `/v1/agent/quorum-approve`.
- **Signed manifests**: `require_signed_manifests` mode rejects unsigned manifests (422/400).
- **KSpace linkage** (COL-005): lifecycle transitions mirror into space task status + timelines via `_record_space_run_events`.
- **Audit**: `agent_run_manifest` audit events with manifest digest; Merkle-chained ledger.
- **Sandbox**: tool execution inside Seatbelt (macOS) / bubblewrap (Linux) — onboarding reports seatbelt ✓ / bubblewrap honestly.

## Verified evidence

- Backend: agent suite 15 green; auth suite 32 green (incl. 7 session tests).
- Frontend: `live-agent-run.test.tsx`, `p10-approval-safety.test.tsx`, `task-workspace-tabs.test.tsx`.
- Live drill (`/tmp/keelway-evidence-sec068/`): real run → planning → `list_dir` step → restart → resume.
