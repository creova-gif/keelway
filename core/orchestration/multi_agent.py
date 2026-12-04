"""
Keelway Multi-Agent Coordination & Execution Engine.

Implements deterministic multi-agent teams with role specialization, DAG-based
task decomposition, context handoffs, security review gates, and unified
flight-tape auditing.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import re
import sys
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.config import legacy_aware
from core.orchestration.flight_recorder import FlightRecorder
from core.orchestration.project_adapter import ProjectAdapter
from core.security.firewall import SecurityGateway
from core.storage.ast_index import CodebaseSemanticIndex
from core.storage.workspace_fs import WorkspaceFilesystem

logger = logging.getLogger(__name__)

TEAM_PLANS_DIR = legacy_aware(Path(".keelway/team-plans"), Path(".kora/team-plans"))
_TEAM_PLAN_SCHEMA = "keelway.team-plan/v1"
_TEAM_ID_RE = re.compile(r"[A-Za-z0-9_.-]{1,128}")

# Live executions registered by execute_team_workflow so cancel requests can
# reach the in-memory plan object. Keyed by team_id; single-process only.
_ACTIVE_TEAM_PLANS: Dict[str, "TeamExecutionPlan"] = {}

# Supervisor-worker bounds: a single dispatch may declare at most this many
# workers, and a plan may never exceed this many total nodes.
_MAX_SPAWN_PER_DISPATCH = 16
_MAX_TEAM_NODES = 64
_SPAWN_NODE_ID_RE = re.compile(r"[A-Za-z0-9_.-]{1,64}")


def _team_plan_path(team_id: str) -> Path:
    if not _TEAM_ID_RE.fullmatch(team_id or ""):
        raise ValueError(f"Invalid team_id: {team_id!r}")
    return TEAM_PLANS_DIR / f"{team_id}.json"


def _atomic_json_write(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def save_team_plan(plan: "TeamExecutionPlan") -> None:
    """Persist a team execution plan snapshot. Fail-safe: logs and swallows errors."""
    try:
        _atomic_json_write(_team_plan_path(plan.team_id), {
            "schema": _TEAM_PLAN_SCHEMA,
            "saved_at": datetime.now(timezone.utc).isoformat(),
            "plan": plan.to_dict(),
        })
    except Exception as exc:  # noqa: BLE001 - persistence must never break execution
        logger.warning("Failed to persist team plan %s: %s", plan.team_id, exc)


def load_team_plan(team_id: str) -> Optional["TeamExecutionPlan"]:
    """Load a persisted team plan, or None if absent/corrupt."""
    path = _team_plan_path(team_id)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("schema") != _TEAM_PLAN_SCHEMA:
            return None
        return TeamExecutionPlan.from_dict(data["plan"])
    except Exception as exc:  # noqa: BLE001
        logger.warning("Failed to load team plan %s: %s", team_id, exc)
        return None


def list_team_plans() -> List[Dict[str, Any]]:
    """Summaries of all persisted team plans, newest first."""
    if not TEAM_PLANS_DIR.exists():
        return []
    summaries: List[Dict[str, Any]] = []
    for path in sorted(TEAM_PLANS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if data.get("schema") != _TEAM_PLAN_SCHEMA:
                continue
            plan = data.get("plan") or {}
            nodes = plan.get("nodes") or {}
            states: Dict[str, int] = {}
            for nd in nodes.values():
                st = (nd or {}).get("state", "unknown")
                states[st] = states.get(st, 0) + 1
            summaries.append({
                "team_id": plan.get("team_id"),
                "goal": plan.get("goal"),
                "created_at": plan.get("created_at"),
                "saved_at": data.get("saved_at"),
                "node_states": states,
                "node_count": len(nodes),
                "flight_tape_path": plan.get("flight_tape_path"),
                "resumable": any((nd or {}).get("state") in ("pending", "running") for nd in nodes.values()),
            })
        except Exception:  # noqa: BLE001 - skip corrupt records
            continue
    return summaries


def cancel_team_plan(team_id: str) -> Dict[str, Any]:
    """Request cancellation of a team workflow.

    If the plan is actively executing in this process, ``cancel_requested``
    is flagged on the live object — the loop honours it between node
    dispatches (an in-flight node runs to completion honestly). If the plan
    is only persisted (e.g. interrupted by a restart and not yet resumed),
    stale ``running`` nodes are marked failed and unfinished nodes skipped
    so the plan can never resume into execution. Raises ``ValueError`` for
    unknown or already-completed plans.
    """
    plan = _ACTIVE_TEAM_PLANS.get(team_id)
    if plan is not None:
        plan.cancel_requested = True
        save_team_plan(plan)
        return {"team_id": team_id, "cancel_requested": True, "scope": "active"}

    persisted = load_team_plan(team_id)
    if persisted is None:
        raise ValueError(f"No persisted team plan '{team_id}'")
    if persisted.is_completed():
        raise ValueError(f"Team plan '{team_id}' already completed; nothing to cancel")

    now_iso = datetime.now(timezone.utc).isoformat()
    for node in persisted.nodes.values():
        if node.state == NodeState.RUNNING:
            node.state = NodeState.FAILED
            node.error = "Cancelled while marked running (no active execution)"
            node.completed_at = now_iso
        elif node.state in (NodeState.PENDING, NodeState.BLOCKED):
            node.state = NodeState.SKIPPED
            node.error = "Cancelled by operator"
            node.completed_at = now_iso
    persisted.cancel_requested = True
    save_team_plan(persisted)
    return {
        "team_id": team_id,
        "cancel_requested": True,
        "scope": "persisted",
        "plan": persisted.to_dict(),
    }


class AgentRole(str, Enum):
    ARCHITECT = "lead-architect"
    CODER = "coder-agent"
    REVIEWER = "security-reviewer"
    VERIFIER = "test-verifier"
    SUPERVISOR = "supervisor"
    WORKER = "worker"


class NodeState(str, Enum):
    PENDING = "pending"
    READY = "ready"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    BLOCKED = "blocked"
    SKIPPED = "skipped"


@dataclass
class TeamTaskNode:
    id: str
    title: str
    role: AgentRole
    description: str
    depends_on: List[str] = field(default_factory=list)
    state: NodeState = NodeState.PENDING
    assigned_tools: List[str] = field(default_factory=list)
    inputs: Dict[str, Any] = field(default_factory=dict)
    outputs: Dict[str, Any] = field(default_factory=dict)
    error: Optional[str] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    duration_ms: float = 0.0

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["role"] = self.role.value
        d["state"] = self.state.value
        return d

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> TeamTaskNode:
        payload = dict(data)
        if isinstance(payload.get("role"), str):
            payload["role"] = AgentRole(payload["role"])
        if isinstance(payload.get("state"), str):
            payload["state"] = NodeState(payload["state"])
        return cls(**payload)


@dataclass
class TeamExecutionPlan:
    team_id: str
    goal: str
    created_at: str
    nodes: Dict[str, TeamTaskNode] = field(default_factory=dict)
    flight_tape_path: Optional[str] = None
    flight_tape_sha256: Optional[str] = None
    cancel_requested: bool = False

    def add_node(self, node: TeamTaskNode) -> None:
        self.nodes[node.id] = node

    def topological_order(self) -> List[str]:
        """Return node IDs in topological order. Raises ValueError if cycle detected."""
        in_degree: Dict[str, int] = {nid: 0 for nid in self.nodes}
        adj: Dict[str, List[str]] = {nid: [] for nid in self.nodes}

        for nid, node in self.nodes.items():
            for dep in node.depends_on:
                if dep not in self.nodes:
                    raise ValueError(f"Node '{nid}' depends on nonexistent task '{dep}'")
                adj[dep].append(nid)
                in_degree[nid] += 1

        queue = [nid for nid, deg in in_degree.items() if deg == 0]
        order: List[str] = []

        while queue:
            curr = queue.pop(0)
            order.append(curr)
            for neighbor in adj[curr]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        if len(order) != len(self.nodes):
            raise ValueError("Cycle detected in multi-agent execution DAG")

        return order

    def get_ready_nodes(self) -> List[TeamTaskNode]:
        """Return nodes that are PENDING and whose dependencies have all SUCCEEDED."""
        ready: List[TeamTaskNode] = []
        for node in self.nodes.values():
            if node.state == NodeState.PENDING:
                deps_met = all(
                    self.nodes[dep].state == NodeState.SUCCEEDED
                    for dep in node.depends_on
                    if dep in self.nodes
                )
                if deps_met:
                    ready.append(node)
        return ready

    def is_completed(self) -> bool:
        return all(n.state in (NodeState.SUCCEEDED, NodeState.FAILED, NodeState.SKIPPED) for n in self.nodes.values())

    def has_failed(self) -> bool:
        return any(n.state == NodeState.FAILED for n in self.nodes.values())

    def to_dict(self) -> Dict[str, Any]:
        return {
            "team_id": self.team_id,
            "goal": self.goal,
            "created_at": self.created_at,
            "nodes": {nid: n.to_dict() for nid, n in self.nodes.items()},
            "flight_tape_path": self.flight_tape_path,
            "flight_tape_sha256": self.flight_tape_sha256,
            "cancel_requested": self.cancel_requested,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TeamExecutionPlan":
        plan = cls(
            team_id=data["team_id"],
            goal=data["goal"],
            created_at=data["created_at"],
            flight_tape_path=data.get("flight_tape_path"),
            flight_tape_sha256=data.get("flight_tape_sha256"),
            cancel_requested=bool(data.get("cancel_requested", False)),
        )
        for nid, nd in (data.get("nodes") or {}).items():
            plan.nodes[nid] = TeamTaskNode.from_dict(nd)
        return plan


@dataclass
class TeamExecutionResult:
    team_id: str
    goal: str
    status: str  # "succeeded" | "failed" | "blocked"
    duration_ms: float
    nodes_executed: int
    plan: TeamExecutionPlan
    summary: str
    flight_tape_sha256: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "team_id": self.team_id,
            "goal": self.goal,
            "status": self.status,
            "duration_ms": round(self.duration_ms, 2),
            "nodes_executed": self.nodes_executed,
            "plan": self.plan.to_dict(),
            "summary": self.summary,
            "flight_tape_sha256": self.flight_tape_sha256,
        }


class MultiAgentCoordinator:
    """Orchestrates deterministic multi-agent teams with explicit DAG execution and handoffs."""

    def __init__(
        self,
        workspace_fs: Optional[WorkspaceFilesystem] = None,
        security_gateway: Optional[SecurityGateway] = None,
    ):
        self.fs = workspace_fs or WorkspaceFilesystem()
        self.security = security_gateway or SecurityGateway(block_on_injection=True, redact_secrets=True)
        self.semantic_index = CodebaseSemanticIndex(self.fs)

    def plan_team_workflow(
        self,
        goal: str,
        custom_subtasks: Optional[List[Dict[str, Any]]] = None,
    ) -> TeamExecutionPlan:
        """Decompose developer goal into a topologically sound multi-agent DAG."""
        team_id = f"team_{int(time.time())}_{os.urandom(3).hex()}"
        now_iso = datetime.now(timezone.utc).isoformat()
        plan = TeamExecutionPlan(team_id=team_id, goal=goal, created_at=now_iso)

        if custom_subtasks:
            for s in custom_subtasks:
                node = TeamTaskNode(
                    id=s["id"],
                    title=s.get("title", s["id"]),
                    role=AgentRole(s.get("role", AgentRole.CODER.value)),
                    description=s.get("description", ""),
                    depends_on=s.get("depends_on", []),
                    assigned_tools=s.get("assigned_tools", []),
                    inputs=s.get("inputs", {}),
                )
                plan.add_node(node)
            # Validate DAG acyclicity
            plan.topological_order()
            return plan

        # Standard 4-Agent Enterprise Crew Topology:
        # 1. Lead Architect: inspects repository context, analyzes symbols & dependencies.
        # 2. Coder Agent: implements changes, prepares atomic edits.
        # 3. Security Reviewer: scans diff for leaks, prompt injection, safety rules.
        # 4. Test Verifier: runs project test runner and confirms zero regressions.

        project_info = ProjectAdapter.inspect(self.fs.root)

        arch_node = TeamTaskNode(
            id="arch-01",
            title="Architecture & Codebase Analysis",
            role=AgentRole.ARCHITECT,
            description=f"Inspect codebase structure and plan implementation strategy for: {goal}",
            depends_on=[],
            assigned_tools=["search_codebase", "read_file", "list_dir"],
            inputs={"goal": goal},
        )
        plan.add_node(arch_node)

        code_node = TeamTaskNode(
            id="code-01",
            title="Implementation & File Editing",
            role=AgentRole.CODER,
            description=f"Implement changes for goal: {goal}",
            depends_on=["arch-01"],
            assigned_tools=["read_file", "edit_file", "write_file"],
            inputs={"goal": goal},
        )
        plan.add_node(code_node)

        sec_node = TeamTaskNode(
            id="review-01",
            title="Security & Policy Review",
            role=AgentRole.REVIEWER,
            description="Audit proposed changes for secrets, injections, and governance conformance",
            depends_on=["code-01"],
            assigned_tools=["read_file"],
            inputs={"strict_mode": True},
        )
        plan.add_node(sec_node)

        verify_node = TeamTaskNode(
            id="verify-01",
            title="Automated Test Verification",
            role=AgentRole.VERIFIER,
            description="Execute project test suite to verify changes pass all test suites",
            depends_on=["code-01", "review-01"],
            assigned_tools=["run_command"],
            inputs={"test_framework": project_info.detected_test_command},
        )
        plan.add_node(verify_node)

        # Confirm DAG acyclicity
        plan.topological_order()
        return plan

    async def execute_team_workflow(
        self,
        plan: TeamExecutionPlan,
        auto_approve: bool = True,
        persist: bool = True,
        recorder_task_id: Optional[str] = None,
    ) -> TeamExecutionResult:
        """Execute the multi-agent team DAG with deterministic context handoffs and flight recording.

        When ``persist`` is true the plan snapshot is written to
        ``.keelway/team-plans/<team_id>.json`` at start, after every node
        transition, and at completion so execution state survives restarts.
        ``recorder_task_id`` overrides the flight-tape task id (used by resume
        to keep prior attempt tapes instead of overwriting them).
        """
        start_time = time.perf_counter()
        recorder = FlightRecorder(task_id=recorder_task_id or plan.team_id)
        recorder.record_event("team_workflow_started", {
            "team_id": plan.team_id,
            "goal": plan.goal,
            "total_nodes": len(plan.nodes),
            "resumed": recorder_task_id is not None and recorder_task_id != plan.team_id,
        })
        if persist:
            save_team_plan(plan)

        _ACTIVE_TEAM_PLANS[plan.team_id] = plan
        executed_count = 0
        # On resume the plan may already carry terminal states; derive the
        # baseline status honestly instead of assuming a fresh "succeeded".
        if plan.has_failed():
            overall_status = "failed"
        elif any(n.state == NodeState.BLOCKED for n in plan.nodes.values()):
            overall_status = "blocked"
        else:
            overall_status = "succeeded"

        try:
            while not plan.is_completed():
                if plan.cancel_requested:
                    # Cancel takes effect between node dispatches: the
                    # in-flight node finishes honestly, everything not yet
                    # started is skipped.
                    for pending in plan.nodes.values():
                        if pending.state == NodeState.PENDING:
                            pending.state = NodeState.SKIPPED
                            pending.error = "Cancelled by operator"
                            pending.completed_at = datetime.now(timezone.utc).isoformat()
                    overall_status = "cancelled"
                    break
                ready_nodes = plan.get_ready_nodes()
                if not ready_nodes:
                    # If there are unfinished nodes but none are ready, we are blocked
                    unfinished = [n for n in plan.nodes.values() if n.state == NodeState.PENDING]
                    if unfinished:
                        for u in unfinished:
                            u.state = NodeState.BLOCKED
                            u.error = "Dependencies failed or blocked"
                        overall_status = "blocked"
                    break

                # Execute ready nodes
                for node in ready_nodes:
                    if plan.cancel_requested:
                        break
                    node.state = NodeState.RUNNING
                    node.started_at = datetime.now(timezone.utc).isoformat()
                    if persist:
                        save_team_plan(plan)
                    recorder.record_event(f"node_started:{node.role.value}", {
                        "node_id": node.id,
                        "title": node.title,
                        "role": node.role.value,
                        "inputs": node.inputs,
                    })

                    n_start = time.perf_counter()
                    try:
                        outputs = await self._dispatch_agent_role(node, plan, recorder)
                        spawned_ids = self._spawn_declared_workers(plan, node, outputs, recorder)
                        if spawned_ids:
                            outputs = dict(outputs)
                            outputs["spawned_worker_ids"] = spawned_ids
                        node.outputs = outputs
                        node.state = NodeState.SUCCEEDED
                        node.duration_ms = round((time.perf_counter() - n_start) * 1000.0, 2)
                        node.completed_at = datetime.now(timezone.utc).isoformat()
                        executed_count += 1

                        recorder.record_event(f"node_completed:{node.role.value}", {
                            "node_id": node.id,
                            "outputs": outputs,
                            "duration_ms": node.duration_ms,
                        })

                    except Exception as exc:
                        node.state = NodeState.FAILED
                        node.error = str(exc)
                        node.duration_ms = round((time.perf_counter() - n_start) * 1000.0, 2)
                        node.completed_at = datetime.now(timezone.utc).isoformat()
                        executed_count += 1
                        overall_status = "failed"

                        recorder.record_event(f"node_failed:{node.role.value}", {
                            "node_id": node.id,
                            "error": str(exc),
                            "duration_ms": node.duration_ms,
                        })
                        # On node failure, mark dependent nodes as BLOCKED
                        self._cascade_block(plan, node.id)
                        if persist:
                            save_team_plan(plan)
                        break
                    if persist:
                        save_team_plan(plan)
        finally:
            _ACTIVE_TEAM_PLANS.pop(plan.team_id, None)

        if persist:
            # Persist the blocked/unfinished terminal picture too.
            save_team_plan(plan)

        total_dur_ms = (time.perf_counter() - start_time) * 1000.0

        # Seal flight tape
        tape_path = recorder.save_tape()
        plan.flight_tape_path = str(tape_path)
        plan.flight_tape_sha256 = recorder.tape_sha256
        if persist:
            save_team_plan(plan)

        summary = f"Multi-agent team workflow '{plan.goal}' finished with status '{overall_status}' ({executed_count}/{len(plan.nodes)} nodes executed in {total_dur_ms:.1f}ms)."

        return TeamExecutionResult(
            team_id=plan.team_id,
            goal=plan.goal,
            status=overall_status,
            duration_ms=total_dur_ms,
            nodes_executed=executed_count,
            plan=plan,
            summary=summary,
            flight_tape_sha256=recorder.tape_sha256,
        )

    async def resume_team_workflow(
        self,
        team_id: str,
        auto_approve: bool = True,
    ) -> TeamExecutionResult:
        """Resume a persisted team plan after a restart.

        Nodes stuck in ``running`` are marked ``failed`` ("interrupted by
        restart") and their dependents cascade to ``blocked`` — an in-flight
        node is never silently re-run. ``pending`` nodes whose dependencies
        succeeded are executed normally. Each resume seals its own flight
        tape (``<team_id>_resume<N>``) so prior attempt tapes are preserved.
        Raises ``ValueError`` if no plan exists or it already completed.
        """
        plan = load_team_plan(team_id)
        if plan is None:
            raise ValueError(f"No persisted team plan '{team_id}'")
        if plan.is_completed():
            raise ValueError(f"Team plan '{team_id}' already completed; nothing to resume")

        interrupted = [n for n in plan.nodes.values() if n.state == NodeState.RUNNING]
        for node in interrupted:
            node.state = NodeState.FAILED
            node.error = "Interrupted by server restart before completion"
            node.completed_at = datetime.now(timezone.utc).isoformat()
        for node in interrupted:
            self._cascade_block(plan, node.id)
        if interrupted:
            save_team_plan(plan)

        recorder_id = self._next_resume_recorder_id(plan.team_id)
        return await self.execute_team_workflow(
            plan, auto_approve=auto_approve, persist=True, recorder_task_id=recorder_id,
        )

    @staticmethod
    def _next_resume_recorder_id(team_id: str) -> str:
        """Derive a unique flight-tape task id for a resume attempt."""
        rec_dir = legacy_aware(Path(".keelway/recordings"), Path(".kora/recordings"))
        prior = 0
        if rec_dir.is_dir():
            prior = sum(1 for p in rec_dir.glob(f"{team_id}*.flight.json"))
        return f"{team_id}_resume{prior + 1}"

    def _cascade_block(self, plan: TeamExecutionPlan, failed_node_id: str) -> None:
        """Mark all transitive downstream dependents of a failed node as BLOCKED."""
        for nid, node in plan.nodes.items():
            if failed_node_id in node.depends_on and node.state == NodeState.PENDING:
                node.state = NodeState.BLOCKED
                node.error = f"Blocked by failed dependency '{failed_node_id}'"
                self._cascade_block(plan, nid)

    def _spawn_declared_workers(
        self,
        plan: TeamExecutionPlan,
        supervisor_node: TeamTaskNode,
        outputs: Dict[str, Any],
        recorder: FlightRecorder,
    ) -> List[str]:
        """Materialize worker nodes declared by a supervisor dispatch.

        The supervisor returns a ``spawn_nodes`` spec; this validates it
        (unique ids, known roles, resolvable deps, acyclic, bounded) and
        appends real ``TeamTaskNode``s to the plan so the while-loop picks
        them up once their dependencies succeed. Any invalid spec raises,
        which fails the supervisor node honestly and cascade-blocks
        dependents. Returns the list of spawned node ids.
        """
        spec_list = outputs.get("spawn_nodes")
        if spec_list is None or supervisor_node.role != AgentRole.SUPERVISOR:
            return []
        if not isinstance(spec_list, list):
            raise ValueError("supervisor 'spawn_nodes' must be a list")
        if len(spec_list) > _MAX_SPAWN_PER_DISPATCH:
            raise ValueError(
                f"supervisor declared {len(spec_list)} workers; "
                f"maximum is {_MAX_SPAWN_PER_DISPATCH} per dispatch"
            )
        if len(plan.nodes) + len(spec_list) > _MAX_TEAM_NODES:
            raise ValueError(
                f"spawning {len(spec_list)} workers would exceed the "
                f"{_MAX_TEAM_NODES}-node plan limit"
            )

        # Pass 1: validate ids, roles, and dependency references without
        # mutating the plan, so a bad spec never leaves partial nodes.
        parsed: List[TeamTaskNode] = []
        spec_ids = set()
        for item in spec_list:
            if not isinstance(item, dict):
                raise ValueError("each spawn_nodes entry must be an object")
            nid = str(item.get("id") or "").strip()
            if not _SPAWN_NODE_ID_RE.fullmatch(nid):
                raise ValueError(f"Invalid spawned node id {nid!r}")
            if nid in plan.nodes or nid in spec_ids:
                raise ValueError(f"Duplicate spawned node id {nid!r}")
            spec_ids.add(nid)
            try:
                role = AgentRole(str(item.get("role") or AgentRole.WORKER.value))
            except ValueError:
                raise ValueError(f"Unknown spawned node role {item.get('role')!r}")
            raw_deps = item.get("depends_on")
            deps = [str(d) for d in raw_deps] if isinstance(raw_deps, list) else [supervisor_node.id]
            for dep in deps:
                if dep not in plan.nodes and dep not in spec_ids:
                    raise ValueError(f"Spawned node '{nid}' depends on unknown node '{dep}'")
            parsed.append(TeamTaskNode(
                id=nid,
                title=str(item.get("title") or nid),
                role=role,
                description=str(item.get("description") or plan.goal),
                depends_on=deps,
                assigned_tools=[str(t) for t in (item.get("assigned_tools") or [])],
                inputs=dict(item.get("inputs") or {}),
            ))

        # Pass 2: add all nodes, then verify the whole DAG still sorts.
        for node in parsed:
            plan.add_node(node)
        try:
            plan.topological_order()
        except ValueError:
            for node in parsed:
                plan.nodes.pop(node.id, None)
            raise

        spawned_ids = [n.id for n in parsed]
        recorder.record_event("supervisor_workers_spawned", {
            "supervisor_node": supervisor_node.id,
            "spawned_nodes": spawned_ids,
        })
        return spawned_ids

    async def _dispatch_agent_role(
        self,
        node: TeamTaskNode,
        plan: TeamExecutionPlan,
        recorder: FlightRecorder,
    ) -> Dict[str, Any]:
        """Execute role-specialized logic with context inheritance from upstream nodes."""
        # Inherit outputs from dependencies
        inherited_context: Dict[str, Any] = {}
        for dep in node.depends_on:
            if dep in plan.nodes:
                inherited_context[dep] = plan.nodes[dep].outputs

        if node.role == AgentRole.ARCHITECT:
            # 1. ARCHITECT: inspects codebase symbols and identifies relevant files
            if not self.semantic_index.symbols:
                try:
                    self.semantic_index.index_workspace(max_files=100)
                except Exception:
                    pass
            results = self.semantic_index.search_symbols(node.inputs.get("goal", plan.goal), top_k=5)
            symbols = [
                {"symbol": r.get("name"), "type": r.get("kind"), "file": r.get("file_path"), "score": r.get("score")}
                for r in results
            ]
            project_info = ProjectAdapter.inspect(self.fs.root)
            return {
                "relevant_symbols": symbols,
                "project_framework": project_info.detected_test_command,
                "recommended_files": list({s["file"] for s in symbols}),
                "architect_notes": f"Identified {len(symbols)} relevant symbols across {project_info.project_type} project.",
            }

        elif node.role == AgentRole.CODER:
            # 2. CODER: prepares atomic changes or locates files to modify
            arch_out = inherited_context.get("arch-01", {})
            files_to_touch = node.inputs.get("files") or arch_out.get("recommended_files") or []
            
            modified_files = []
            diff_text = ""
            if node.inputs.get("patch"):
                # Apply explicit patch if supplied in inputs
                target = node.inputs.get("target_file")
                patch_content = node.inputs.get("patch")
                if target and patch_content:
                    self.fs.write_file(target, patch_content)
                    modified_files.append(target)
                    diff_text = f"+++ {target}\n{patch_content}"

            git_diff_res = self.fs.get_git_diff()
            if git_diff_res.get("diff"):
                diff_text = git_diff_res["diff"]

            patch_hash = hashlib.sha256(diff_text.encode("utf-8")).hexdigest()
            return {
                "target_files": files_to_touch,
                "modified_files": modified_files,
                "diff_bytes": len(diff_text.encode("utf-8")),
                "diff_snippet": diff_text[:1000] if diff_text else "No uncommitted modifications.",
                "patch_hash": patch_hash,
            }

        elif node.role == AgentRole.REVIEWER:
            # 3. REVIEWER: audits diff for security violations, prompt injections, and secret leakage
            code_out = inherited_context.get("code-01", {})
            diff_text = code_out.get("diff_snippet", "")

            # Security inspection
            sec_res = self.security.inspect_and_sanitize(diff_text)
            if not sec_res.is_safe:
                raise ValueError(f"Security Reviewer Gate Rejected: {sec_res.blocked_reason}")

            return {
                "approved": True,
                "security_scan": "PASS",
                "sanitized_diff_bytes": len(sec_res.sanitized_text.encode("utf-8")),
                "violations_found": 0,
                "governance_verdict": "APPROVED",
            }

        elif node.role == AgentRole.VERIFIER:
            # 4. VERIFIER: executes project test command and confirms zero regressions
            test_cmd = node.inputs.get("test_framework") or ProjectAdapter.inspect(self.fs.root).detected_test_command
            if not test_cmd:
                return {"test_status": "SKIPPED", "reason": "No test framework detected"}

            if test_cmd.startswith("python3 "):
                test_cmd = f"{sys.executable} {test_cmd[8:]}"
            elif test_cmd.startswith("python "):
                test_cmd = f"{sys.executable} {test_cmd[7:]}"
            elif test_cmd == "pytest" or test_cmd.startswith("pytest "):
                test_cmd = f"{sys.executable} -m pytest {test_cmd[6:]}".strip()

            from core.security.env_scrub import scrub_env
            clean_env, _ = scrub_env(dict(os.environ))
            clean_env["PYTHONPATH"] = f".:{clean_env.get('PYTHONPATH', '')}".rstrip(":")

            proc = await asyncio.create_subprocess_shell(
                test_cmd,
                cwd=str(self.fs.root),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env=clean_env,
            )
            stdout_b, stderr_b = await proc.communicate()
            exit_code = proc.returncode or 0
            stdout = stdout_b.decode("utf-8", errors="replace")
            stderr = stderr_b.decode("utf-8", errors="replace")

            if exit_code != 0:
                raise RuntimeError(
                    f"Test Verifier Failure (exit code {exit_code}): "
                    f"{stderr.strip() or stdout.strip() or 'Test suite failed'}"
                )

            return {
                "test_status": "PASSED",
                "exit_code": exit_code,
                "stdout_summary": stdout[:500],
            }

        elif node.role == AgentRole.SUPERVISOR:
            # SUPERVISOR: decomposes the goal into worker subtasks at runtime.
            # The returned ``spawn_nodes`` spec is validated and materialized
            # into real plan nodes by ``_spawn_declared_workers`` — the DAG
            # grows mid-execution rather than being fixed at plan time.
            work_items = node.inputs.get("work_items") or []
            if not isinstance(work_items, list):
                raise ValueError("supervisor 'work_items' must be a list")
            spawn_nodes = []
            for i, item in enumerate(work_items):
                if not isinstance(item, dict):
                    raise ValueError("each supervisor work item must be an object")
                wid = str(item.get("id") or f"{node.id}-worker-{i + 1}")
                raw_deps = item.get("depends_on")
                deps = (
                    [str(d) for d in raw_deps]
                    if isinstance(raw_deps, list)
                    else [node.id]
                )
                spawn_nodes.append({
                    "id": wid,
                    "role": str(item.get("role") or AgentRole.WORKER.value),
                    "title": str(item.get("title") or wid),
                    "description": str(item.get("description") or plan.goal),
                    "depends_on": deps,
                    "assigned_tools": [str(t) for t in (item.get("assigned_tools") or [])],
                    "inputs": dict(item.get("inputs") or {}),
                })
            if not spawn_nodes:
                # No explicit work items: supervise a single generic worker
                # on the plan goal so the pattern still exercises end-to-end.
                spawn_nodes.append({
                    "id": f"{node.id}-worker-1",
                    "role": AgentRole.WORKER.value,
                    "title": f"Worker for: {plan.goal[:60]}",
                    "description": plan.goal,
                    "depends_on": [node.id],
                    "assigned_tools": [],
                    "inputs": {},
                })
            return {
                "spawn_nodes": spawn_nodes,
                "planned_workers": len(spawn_nodes),
                "supervisor_notes": (
                    f"Decomposed goal into {len(spawn_nodes)} worker node(s); "
                    "execution continues once dependencies are satisfied."
                ),
            }

        elif node.role == AgentRole.WORKER:
            # WORKER: deterministic generic executor — inspects declared input
            # files and summarizes upstream dependency outputs into a report.
            # It performs real workspace reads, not simulated LLM work.
            files = [str(f) for f in (node.inputs.get("files") or [])][:20]
            file_reports = []
            for f in files:
                try:
                    res = self.fs.read_file(f, max_bytes=50_000)
                    file_reports.append({
                        "file": f,
                        "size": res["size"],
                        "preview": res["content"][:200],
                    })
                except Exception as exc:
                    file_reports.append({"file": f, "error": str(exc)})
            dep_summaries = {
                dep: {
                    "state": plan.nodes[dep].state.value,
                    "outputs_keys": sorted((plan.nodes[dep].outputs or {}).keys()),
                }
                for dep in node.depends_on
                if dep in plan.nodes
            }
            return {
                "task": node.description,
                "status": "completed",
                "files_inspected": file_reports,
                "upstream": dep_summaries,
                "report": (
                    f"Worker '{node.id}' inspected {len(file_reports)} file(s) "
                    f"and received context from {len(dep_summaries)} upstream node(s)."
                ),
            }
