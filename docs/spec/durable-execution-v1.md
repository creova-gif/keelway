# Durable Execution Spec v1 (`keelway.durable-exec/v1`)

KEEL-COMP-001 WS-D. This document specifies how Keelway's durable-execution
entity model maps onto committed code, and where the honest gaps are.

The machine-readable document is emitted by
`core/orchestration/durable_spec.py::durable_execution_spec()` and served at
`GET /v1/platform/durable/spec`. Every entity and capability is scored
`supported` / `partial` / `unsupported` against real code only —
`supported` requires committed persistence *and* a working recovery path.

## Entity model

| Entity | Status | Substrate |
|---|---|---|
| definition | supported | `core/agents/manifest.py` — versioned, signable `AgentManifest` |
| revision | supported | manifest registry — immutable `name@version` records with digests; `GET /v1/agents/registry/{name}/revisions`; rollback via pinned ref; **no semantic diff view** |
| task | supported | `task_id` → `.keelway/sessions/<task_id>.json` snapshot |
| workflow | partial | `FlowScheduler` + fixed workflow runners; no user-defined durable DAG |
| run | supported | `AutonomousAgentLoop` session state (goal/plan/status) |
| attempt | supported | `core/orchestration/attempts.py` — `keelway.agent-attempt/v1` records per run/resume; `GET /v1/agent/attempts/{task_id}`; **no automatic retry policy** |
| event | supported | flight-recorder tape, hash-chained, SHA-256 verified |
| tool_invocation | supported | `tool:<name>` tape events (args + result); replayable subset only |
| artifact | supported | `core/orchestration/artifacts.py` — content-addressed registry derived from tape `write_file`/`edit_file` events; `GET /v1/agent/artifacts/{task_id}`; **file-mutating tools only** |
| approval | supported | pending-approval fingerprint matched against tape (fail-closed) |
| checkpoint | supported | `/v1/checkpoints` git-stash + untracked capture, `task_id`-linked; `POST /v1/agent/resume/{task_id}` accepts `checkpoint_id` or `restore_checkpoint: true` (explicit only) |

## Cross-cutting capabilities

| Capability | Status | Notes |
|---|---|---|
| restart_resume | supported | explicit audited `POST /v1/agent/resume/{task_id}`; never auto-resumes |
| idempotency | partial | `core/api/idempotency.py` — `idempotency_key` on agent run creation (replay/409); billing dedup + idempotent migrations; tool execution and other endpoints still lack keys |
| replay | partial | `tape_replay.py` — integrity-gated, workspace-pure tools only |
| tamper_evidence | supported | hash-chained tape + audit chain; `verify_integrity` refuses bad tapes |
| cross_process_durability | partial | per-workspace filesystem state; no replication or remote handoff |
| multi_tenant_isolation | partial | tenant governance + workspace scoping; no tenant-keyed durable store |

## Honest gaps (prioritized)

1. **automatic retry policy** — attempt records now exist for every run and
   resume, but retries are explicit operator resumes; there is no policy
   engine that automatically re-attempts failed runs.
2. **idempotency beyond run creation** — `POST /v1/agent/run` (and
   space-scoped runs) now honor `idempotency_key`; tool execution and other
   mutating endpoints still lack keys.
3. **artifact coverage** — the registry covers `write_file`/`edit_file`
   tape events only; shell-command outputs, model artifacts, and external
   side effects are not registered, and there is no cross-run artifact
   referencing or retention policy.
4. **checkpoint freshness** — resume-time checkpoint restore is explicit
   opt-in; there is no automatic checkpoint-per-attempt or drift detection
   between snapshot and restore.
5. **cross-process/multi-node durability** — state is single-host filesystem;
   no replication or worker handoff.
