"""KEEL-COMP-001 WS-F — multi-agent orchestration capability spec.

Emits a deterministic ``keelway.orchestration-spec/v1`` document scoring
Keelway's orchestration capabilities against committed code: execution
patterns (sequential / parallel / supervisor-worker), DAG definition,
worktree isolation, context handoff, budget allocation, loop guards,
durability, cancellation, observability, and scheduling.

Honesty contract: ``supported`` requires a committed, working mechanism;
``partial`` means a real but incomplete path; ``unsupported`` means no
code implements it. Every entry carries ``evidence`` pointers — nothing
is scored on intention.
"""

from __future__ import annotations

from typing import Any, Dict, List

ORCHESTRATION_SPEC_SCHEMA = "keelway.orchestration-spec/v1"

# WS-F mandated orchestration capabilities.
ORCHESTRATION_CAPABILITIES = (
    "sequential_execution",
    "parallel_execution",
    "supervisor_worker",
    "dag_definition",
    "worktree_isolation",
    "context_handoff",
    "budget_allocation",
    "loop_guards",
    "durability",
    "cancellation",
    "observability",
    "scheduling",
)

_STATUSES = ("supported", "partial", "unsupported")

# capability -> (status, substrate, evidence, notes)
_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "sequential_execution": {
        "status": "supported",
        "substrate": "team_plan_and_dag",
        "evidence": "core/orchestration/multi_agent.py:TeamExecutionPlan.topological_order/get_ready_nodes; core/orchestration/dag.py dep gating",
        "notes": "Both engines execute dependency-ordered; durable DAG launches a node only after all deps reach completed.",
    },
    "parallel_execution": {
        "status": "supported",
        "substrate": "bounded_concurrent_dag_nodes",
        "evidence": "core/api/routes.py: _launch_ready_dag_nodes launches ready nodes as real concurrent agent runs bounded by definition-level max_concurrency, refilled on every publish/reconcile/cancel; core/orchestration/dag.py: ready_nodes dep gating + immutable max_concurrency in definitions",
        "notes": "Durable-DAG nodes run as genuinely concurrent agent sessions with a definition-level concurrency cap and dependency gating. Single-host in-process asyncio only — no distributed workers; advancement is synchronous per publish (a node finishing while the server is down waits for reconcile); no batching or priority queues. MultiAgentCoordinator team plans remain sequential.",
    },
    "supervisor_worker": {
        "status": "supported",
        "substrate": "supervisor_spawn + worker_role",
        "evidence": "core/orchestration/multi_agent.py:AgentRole.SUPERVISOR/WORKER, supervisor 'spawn_nodes' dispatch, _spawn_declared_workers (validated mid-execution DAG growth, caps: 16/dispatch, 64/plan)",
        "notes": "A supervisor node decomposes its goal into worker subtasks at runtime and _spawn_declared_workers materializes them as real plan nodes (unique ids, known roles, resolvable acyclic deps, bounded). Workers execute via the same role-dispatch path as the fixed pipeline. Honest limits: decomposition is deterministic/spec-driven (work_items input or single default worker), not LLM-planned; workers are in-process role dispatches, not separate agent processes; spawned nodes inherit team-plan durability/cancellation.",
    },
    "dag_definition": {
        "status": "supported",
        "substrate": "team_plan_and_workflow_dag",
        "evidence": "core/orchestration/multi_agent.py:TeamExecutionPlan (custom_subtasks, acyclic validation); core/orchestration/dag.py:keelway.workflow-dag/v1 (immutable name@version, ≤32 nodes)",
        "notes": "Two real DAG substrates: in-memory team plans and durable signed workflow definitions.",
    },
    "worktree_isolation": {
        "status": "supported",
        "substrate": "dag_node_worktree_binding",
        "evidence": "core/orchestration/dag.py: node isolation='worktree' in immutable definitions; core/api/routes.py: _launch_dag_node provisions a git worktree+branch per node, scopes the agent's WorkspaceFilesystem and command runner to it, releases the checkout at terminal state (branch retained); resume restores the scope via snapshot workspace_root",
        "notes": "Durable-DAG nodes can opt into isolated git worktrees so parallel nodes cannot collide; durable state (tapes/sessions/attempts) stays central since those paths are cwd-relative. Requires a git workspace (fails closed otherwise). Team-plan (MultiAgentCoordinator) nodes are NOT worktree-bound, and there is no automated merge-back of node branches.",
    },
    "context_handoff": {
        "status": "supported",
        "substrate": "dep_output_inheritance_and_snapshot_handoff",
        "evidence": "core/orchestration/multi_agent.py:_dispatch_agent_role inherited_context; core/api/routes.py: _dag_dep_context injects completed deps' session-snapshot plan observations into the dependent node's goal at launch, stamped as context_handoff_from on node state",
        "notes": "Team nodes inherit upstream outputs in-process; durable-DAG dependents receive bounded (4KB) completed-dep step observations from durable session snapshots at launch. Handoff is free-text observations, not typed artifact passing — structured outputs still flow via the artifact registry.",
    },
    "budget_allocation": {
        "status": "supported",
        "substrate": "per_node_tool_call_budgets",
        "evidence": "core/orchestration/dag.py: node-level budget.max_tool_calls validated into immutable definitions and stamped on run node state; core/api/routes.py: _launch_dag_node forwards it as the agent run's max_tool_calls; enforced by the agent loop guard",
        "notes": "Durable-DAG nodes can each carry a tool-call budget allocated in the versioned definition and enforced fail-closed by the loop guard. Token, cost, and wall-clock budgets are NOT allocated — usage metering (WS-C) records samples but nothing caps spend.",
    },
    "loop_guards": {
        "status": "supported",
        "substrate": "acyclic_dags_tool_call_cap_and_approval_gates",
        "evidence": "core/orchestration/dag.py: acyclic ≤32-node validation; core/orchestration/agent_loop.py: max_tool_calls cap enforced in _run_approved_tool, persisted via session snapshots, restored on resume; ApprovalPolicy gates",
        "notes": "Orchestration-level cycles impossible (DAGs validated acyclic); every agent loop has a hard per-task tool-call cap (payload max_tool_calls or KEELWAY_AGENT_MAX_TOOL_CALLS) enforced at the single execution funnel and carried across restarts via snapshots. The cap counts tool invocations — it is not a semantic repetition detector.",
    },
    "durability": {
        "status": "supported",
        "substrate": "durable_workflow_runs_and_team_plans",
        "evidence": "core/orchestration/dag.py:keelway.workflow-run/v1 under .keelway/workflow-runs/; core/orchestration/multi_agent.py:keelway.team-plan/v1 snapshots under .keelway/team-plans/ saved at every node transition; POST /v1/orchestration/team/resume/{team_id} reconciles interrupted nodes and continues pending work under a fresh tape",
        "notes": "Both orchestration substrates survive restarts (single-host). Team-plan resume marks nodes stuck 'running' as failed (never silently re-run), cascade-blocks dependents, and executes pending nodes whose deps succeeded; each resume seals its own flight tape. Failed nodes are not retried — resume continues, it does not restart.",
    },
    "cancellation": {
        "status": "supported",
        "substrate": "dag_run_cancel_and_team_plan_cancel",
        "evidence": "core/orchestration/dag.py + routes: POST /v1/workflows/dag/runs/{id}/cancel cancels live node tasks; core/orchestration/multi_agent.py:cancel_team_plan + POST /v1/orchestration/team/cancel/{team_id} flags live plans via _ACTIVE_TEAM_PLANS or resolves persisted plans terminally",
        "notes": "Both orchestration substrates cancellable. Team-plan cancel takes effect between node dispatches — an in-flight role dispatch runs to completion honestly; persisted inactive plans mark stale running nodes failed and unfinished nodes skipped. Single-process registry: cancel cannot reach executions on other hosts.",
    },
    "observability": {
        "status": "supported",
        "substrate": "flight_recorder_and_tapes",
        "evidence": "core/orchestration/flight_recorder.py; multi_agent records team_workflow/node events; durable nodes get full agent tapes/artifacts/attempts",
        "notes": "Hash-chained tapes at team, node, and tool-invocation granularity.",
    },
    "scheduling": {
        "status": "supported",
        "substrate": "flow_scheduler",
        "evidence": "core/orchestration/scheduler.py:FlowScheduler interval schedules, optional persistence",
        "notes": "Interval-based flow scheduling with durable schedule records; durable DAG runs launch on demand.",
    },
}


def orchestration_spec() -> Dict[str, Any]:
    """Build the deterministic ``keelway.orchestration-spec/v1`` document."""
    capabilities = []
    for name in ORCHESTRATION_CAPABILITIES:
        entry = _CAPABILITY_MAP[name]
        capabilities.append({
            "capability": name,
            "status": entry["status"],
            "substrate": entry["substrate"],
            "evidence": entry["evidence"],
            "notes": entry["notes"],
        })
    statuses = [c["status"] for c in capabilities]
    return {
        "schema": ORCHESTRATION_SPEC_SCHEMA,
        "capabilities": capabilities,
        "summary": {
            "supported": statuses.count("supported"),
            "partial": statuses.count("partial"),
            "unsupported": statuses.count("unsupported"),
            "total": len(capabilities),
        },
    }


def spec_statuses() -> List[str]:
    return list(_STATUSES)
