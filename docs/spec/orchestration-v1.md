# Multi-Agent Orchestration Specification — `keelway.orchestration-spec/v1`

KEEL-COMP-001 WS-F. Honest capability contract for Keelway's multi-agent
orchestration surface, exposed at `GET /v1/platform/orchestration/spec`
and built by `core.orchestration.orchestration_spec.orchestration_spec`.

## Scope

Two real orchestration substrates exist today:

| substrate | location | nature |
|---|---|---|
| Team workflow engine | `core/orchestration/multi_agent.py` | In-memory `TeamExecutionPlan` DAGs over 4 fixed roles (architect → coder → reviewer → verifier); deterministic role dispatch, sequential ready-node execution, flight-tape recorded |
| Durable workflow DAG | `core/orchestration/dag.py` | `keelway.workflow-dag/v1` immutable `name@version` definitions; nodes are real agent runs via `_execute_agent_run` |

Supporting machinery: `EphemeralWorktreeManager` (`worktree.py`,
`/v1/worktrees` endpoints), `FlowScheduler` (`scheduler.py`),
`AgentMeshDispatcher` (`mesh.py`), `FlightRecorder` tapes, and the WS-D
durable entities (sessions, attempts, artifacts, approvals, checkpoints)
that every DAG node agent run inherits.

## Capability scores

| capability | status | honest note |
|---|---|---|
| sequential_execution | supported | topological order + dep gating in both engines |
| parallel_execution | supported | durable-DAG nodes are real concurrent agent sessions bounded by definition-level `max_concurrency`, refilled on every publish/reconcile/cancel; single-host asyncio, no batching/priorities |
| supervisor_worker | supported | `supervisor` role decomposes its goal into `work_items` at runtime; `_spawn_declared_workers` validates (unique ids, known roles, resolvable acyclic deps, ≤16/dispatch, ≤64/plan) and materializes real plan nodes mid-execution; generic `worker` role executes deterministic file-inspection reports; spawned nodes inherit durability/cancellation. Decomposition is spec-driven, not LLM-planned; workers are in-process role dispatches, not separate agent processes |
| dag_definition | supported | `TeamExecutionPlan` custom DAGs + `workflow-dag/v1` durable definitions |
| worktree_isolation | supported | DAG nodes opt into `isolation: "worktree"` → dedicated git worktree+branch per node, agent fs + command runner scoped to it, checkout released at terminal (branch kept), resume restores scope; requires git workspace; team-plan nodes unbound |
| context_handoff | supported | team nodes inherit dep outputs in-process; durable-DAG dependents get bounded completed-dep step observations from session snapshots injected into their goal at launch (`context_handoff_from` stamped); free-text, not typed artifacts |
| budget_allocation | supported | per-node `budget.max_tool_calls` in immutable DAG definitions → forwarded to each node's agent run → enforced by the loop guard; token/cost/wall-clock budgets still unallocated |
| loop_guards | supported | acyclic DAGs (≤32 nodes) + per-task `max_tool_calls` cap enforced at the tool funnel and restored on resume + approval gates; the cap counts invocations, not semantic repetition |
| durability | supported | durable DAG runs (`workflow-run/v1`) + team plans (`team-plan/v1` snapshots at every node transition under `.keelway/team-plans/`); `POST /v1/orchestration/team/resume/{team_id}` reconciles interrupted nodes (stuck `running` → `failed`, never re-run) and continues pending work under a fresh `<team_id>_resume<N>` tape; single-host |
| cancellation | supported | `POST /v1/workflows/dag/runs/{id}/cancel` end-to-end + `POST /v1/orchestration/team/cancel/{team_id}` (live plans flagged via in-process registry, honoured between node dispatches; persisted inactive plans resolved terminally); in-flight team node completes honestly, single-process |
| observability | supported | hash-chained flight tapes at team/node/tool granularity |
| scheduling | supported | `FlowScheduler` interval schedules + on-demand DAG runs |

## WS-F follow-ups this spec exposes

- **Parallel execution (remaining dimension)** — `max_concurrency`
  shipped for durable DAGs; batching, priority queues, and
  distributed workers remain future work.
- **Worktree binding (remaining dimension)** — durable-DAG nodes can
  opt into `isolation: "worktree"`; `TeamExecutionPlan` nodes and
  automated branch merge-back remain unbound.
- **Budget allocation (remaining dimension)** — per-node
  `budget.max_tool_calls` shipped; token/cost/wall-clock caps wired to
  the WS-C usage meter and model cost ledger are still missing.
- **Supervisor-worker (remaining dimensions)** — dynamic spawning
  shipped: a `supervisor` node emits a `spawn_nodes` spec that is
  validated and materialized mid-execution (bounded: 16 workers per
  dispatch, 64 nodes per plan). Remaining gaps: decomposition is
  deterministic (`work_items` input, or a single default worker) rather
  than LLM-planned; workers are in-process role dispatches sharing the
  coordinator's workspace, not isolated agent processes; no
  supervisor→worker feedback loop (a worker cannot request re-planning).
- **Team-plan cancel granularity** — cancel is honoured between node
  dispatches; an in-flight role dispatch (e.g. the verifier running the
  test suite) completes before the plan stops. No mid-dispatch
  interruption exists.
- **Team-plan resume limits** — resume continues pending nodes but does
  not retry failed/interrupted nodes (they stay `failed`); plans are
  single-process, single-host.
