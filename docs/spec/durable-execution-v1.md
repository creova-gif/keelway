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
| workflow | supported | `core/orchestration/dag.py` — immutable `keelway.workflow-dag/v1` definitions + durable `keelway.workflow-run/v1` runs under `.keelway/workflows|workflow-runs`; nodes are real agent runs gated on deps; `POST /v1/workflows/dag`, `/{name}/run`, `/runs/{id}/reconcile`; **single-host durability, interrupted nodes need manual agent-task resume**; fixed-template runners + `FlowScheduler` remain |
| run | supported | `AutonomousAgentLoop` session state (goal/plan/status) |
| attempt | supported | `core/orchestration/attempts.py` — `keelway.agent-attempt/v1` records per run/resume; `GET /v1/agent/attempts/{task_id}`; opt-in retry policy via `core/orchestration/retry_policy.py` + `GET/PUT /v1/agent/retry-policy/{task_id}` + `POST /v1/agent/retry/{task_id}` |
| event | supported | flight-recorder tape, hash-chained, SHA-256 verified |
| tool_invocation | supported | `tool:<name>` tape events (args + result); replayable subset only |
| artifact | supported | `core/orchestration/artifacts.py` — content-addressed registry derived from tape `write_file`/`edit_file` events; `GET /v1/agent/artifacts/{task_id}`; **file-mutating tools only** |
| approval | supported | pending-approval fingerprint matched against tape (fail-closed) |
| checkpoint | supported | `/v1/checkpoints` git-stash + untracked capture, `task_id`-linked; `POST /v1/agent/resume/{task_id}` accepts `checkpoint_id` or `restore_checkpoint: true` (explicit only) |

## Cross-cutting capabilities

| Capability | Status | Notes |
|---|---|---|
| restart_resume | supported | explicit audited `POST /v1/agent/resume/{task_id}`; auto-resume only via per-task opt-in retry policy (`auto_retry`), still routed through the audited resume path as a new attempt |
| idempotency | partial | `core/api/idempotency.py` — `idempotency_key` on all agent mutating endpoints: run creation (replay/409), `/v1/agent/step` (explicit key or derived from `step_id`), `/v1/agent/approve`, `/v1/agent/cancel`, `/v1/agent/quorum-approve`; billing dedup + idempotent migrations; non-agent platform endpoints still lack keys |
| replay | partial | `tape_replay.py` — integrity-gated, workspace-pure tools only |
| tamper_evidence | supported | hash-chained tape + audit chain; `verify_integrity` refuses bad tapes |
| cross_process_durability | partial | per-workspace filesystem state; no replication or remote handoff |
| multi_tenant_isolation | partial | tenant governance + workspace scoping; no tenant-keyed durable store |

## Retry policy (`keelway.agent-retry/v1` semantics)

`core/orchestration/retry_policy.py` stores a per-task policy under
`.keelway/retries/<task_id>.json`: `enabled` (default off), `max_attempts`
(1–10, default 3), `backoff_seconds` (0–3600), `retry_on` (terminal outcomes;
`completed`/`cancelled` can never be retried), and `auto_retry` (default off).

- `GET /v1/agent/retry-policy/{task_id}` — effective policy + `can_retry` + reason.
- `PUT /v1/agent/retry-policy/{task_id}` — merge-update (EXECUTE_AGENT, audited).
- `POST /v1/agent/retry/{task_id}` — policy-gated retry; resumes the failed
  session through the audited resume path as a new `resume` attempt.
- `POST /v1/agent/resume/{task_id}` with `{"retry": true}` — same gate for
  direct callers; a `failed` snapshot is resumable *only* through this path.
- `auto_retry` schedules an in-process retry after a `failed` publish;
  single-process only — see gap 4.

## Durable workflow DAGs (`keelway.workflow-dag/v1` / `keelway.workflow-run/v1`)

`core/orchestration/dag.py` provides user-defined durable DAGs:

- `POST /v1/workflows/dag` — immutable `name@version` definition
  (`{id, goal, steps?, policy?, depends_on[]}` per node; acyclic, ≤32 nodes).
- `POST /v1/workflows/dag/{name}/run` — starts a run; every node with
  satisfied deps launches as a real agent run (`dag_<run>_<node>` task_id)
  through the shared `_execute_agent_run` path.
- Advancement is durable: `_publish_agent` syncs the node bound to a
  finished agent task, skips dependents of failed/cancelled nodes, launches
  newly-ready nodes, and resolves the run status — all persisted under
  `.keelway/workflow-runs/`.
- `GET /v1/workflows/dag/runs/{run_id}` auto-reconciles; `POST .../reconcile`
  is the explicit post-restart path (marks lost tasks failed, interrupted
  snapshots honestly as needing manual agent-task resume).
- `POST /v1/workflows/dag/runs/{run_id}/cancel` cancels live node tasks and
  resolves the run.

## Honest gaps (prioritized)

1. **idempotency beyond agent endpoints** — every agent mutating endpoint
   (`run`, `step`, `approve`, `cancel`, `quorum-approve`, space-scoped runs)
   now honors `idempotency_key`; non-agent platform endpoints still lack
   keys.
2. **artifact coverage** — the registry covers `write_file`/`edit_file`
   tape events only; shell-command outputs, model artifacts, and external
   side effects are not registered, and there is no cross-run artifact
   referencing or retention policy.
3. **checkpoint freshness** — resume-time checkpoint restore is explicit
   opt-in; there is no automatic checkpoint-per-attempt or drift detection
   between snapshot and restore.
4. **cross-process/multi-node durability** — state is single-host filesystem;
   no replication or worker handoff. The retry policy's `auto_retry` is
   in-process scheduling only (an `asyncio` task in the API process): it does
   not survive a restart and is not coordinated across nodes.
