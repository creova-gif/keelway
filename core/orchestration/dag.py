"""User-defined durable workflow DAGs (KEEL-COMP-001 WS-D).

A ``keelway.workflow-dag/v1`` definition is a named, versioned, immutable DAG
of agent-run nodes. A ``keelway.workflow-run/v1`` record under
``.keelway/workflow-runs/`` tracks per-node status durably: node states are
synced from the agent task lifecycle and the run advances when dependencies
complete. All state is per-workspace filesystem JSON with atomic writes —
the same single-host durability boundary as the rest of WS-D (no replication,
no multi-node coordination).

Node semantics:
- ``pending`` → ``ready`` (all deps ``completed``) → ``running`` (agent task
  launched) → ``completed`` | ``failed`` | ``cancelled``.
- A failed/cancelled node marks its dependents ``skipped``.
- Run status: ``running`` until every node is terminal, then ``completed``
  (all nodes completed), ``failed`` (any failed/skipped), or ``cancelled``
  (any cancelled and nothing failed).
"""

import hashlib
import json
import os
import re
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

from core.config import legacy_aware

DAG_SCHEMA = "keelway.workflow-dag/v1"
RUN_SCHEMA = "keelway.workflow-run/v1"

WORKFLOWS_DIR = legacy_aware(Path(".keelway/workflows"), Path(".kora/workflows"))
RUNS_DIR = legacy_aware(Path(".keelway/workflow-runs"), Path(".kora/workflow-runs"))

_NAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")
_VERSION_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$")
_NODE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")
MAX_NODES = 32
TERMINAL_NODE = {"completed", "failed", "cancelled", "skipped"}
RUN_TERMINAL = {"completed", "failed", "cancelled"}
NODE_LIFECYCLE = {"completed": "completed", "failed": "failed", "cancelled": "cancelled"}


class DagError(ValueError):
    """Definition or run validation failure."""


def _atomic_write(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def _definition_path(name: str, version: str) -> Path:
    return WORKFLOWS_DIR / f"{name}@{version}.json"


def _run_path(run_id: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,128}", run_id or ""):
        raise DagError(f"Invalid workflow run_id: {run_id!r}")
    return RUNS_DIR / f"{run_id}.json"


def validate_definition(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and normalize a workflow-dag definition. Returns the canonical dict."""
    if not isinstance(raw, dict):
        raise DagError("Definition must be a JSON object.")
    name = str(raw.get("name") or "").strip()
    version = str(raw.get("version") or "").strip()
    if not _NAME_PATTERN.fullmatch(name):
        raise DagError("name must match ^[a-z0-9][a-z0-9-]{0,62}$")
    if not _VERSION_PATTERN.fullmatch(version):
        raise DagError("version must be 1-32 chars of [A-Za-z0-9._-]")
    nodes_raw = raw.get("nodes")
    if not isinstance(nodes_raw, list) or not nodes_raw:
        raise DagError("nodes must be a non-empty list")
    if len(nodes_raw) > MAX_NODES:
        raise DagError(f"at most {MAX_NODES} nodes per workflow")

    nodes: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    for idx, n in enumerate(nodes_raw):
        if not isinstance(n, dict):
            raise DagError(f"node {idx} must be an object")
        nid = str(n.get("id") or "").strip()
        if not _NODE_ID_PATTERN.fullmatch(nid):
            raise DagError(f"node id {nid!r} must match {_NODE_ID_PATTERN.pattern}")
        if nid in seen:
            raise DagError(f"duplicate node id {nid!r}")
        seen.add(nid)
        goal = str(n.get("goal") or "").strip()
        if not goal:
            raise DagError(f"node {nid!r} requires a non-empty goal")
        deps = n.get("depends_on") or []
        if not isinstance(deps, list) or any(not isinstance(d, str) for d in deps):
            raise DagError(f"node {nid!r} depends_on must be a list of node ids")
        node = {
            "id": nid,
            "goal": goal,
            "depends_on": [str(d) for d in deps],
        }
        if n.get("steps") is not None:
            steps = n["steps"]
            if not isinstance(steps, list) or any(not isinstance(s, str) for s in steps):
                raise DagError(f"node {nid!r} steps must be a list of strings")
            node["steps"] = steps
        if n.get("policy") is not None:
            node["policy"] = str(n["policy"])
        budget = n.get("budget")
        if budget is not None:
            if not isinstance(budget, dict):
                raise DagError(f"node {nid!r} budget must be an object")
            unknown = set(budget) - {"max_tool_calls"}
            if unknown:
                raise DagError(f"node {nid!r} budget has unsupported keys: {sorted(unknown)}")
            mtc = budget.get("max_tool_calls")
            if mtc is not None and (not isinstance(mtc, int) or isinstance(mtc, bool) or mtc < 1):
                raise DagError(f"node {nid!r} budget.max_tool_calls must be a positive integer")
            if mtc is not None:
                node["budget"] = {"max_tool_calls": mtc}
        isolation = n.get("isolation")
        if isolation is not None:
            if isolation != "worktree":
                raise DagError(f"node {nid!r} isolation must be 'worktree' when set")
            node["isolation"] = "worktree"
        nodes.append(node)

    ids = {n["id"] for n in nodes}
    for n in nodes:
        for dep in n["depends_on"]:
            if dep not in ids:
                raise DagError(f"node {n['id']!r} depends on unknown node {dep!r}")
            if dep == n["id"]:
                raise DagError(f"node {n['id']!r} cannot depend on itself")

    # Cycle check via Kahn's algorithm.
    indegree = {n["id"]: 0 for n in nodes}
    children: Dict[str, List[str]] = {n["id"]: [] for n in nodes}
    for n in nodes:
        for dep in n["depends_on"]:
            indegree[n["id"]] += 1
            children[dep].append(n["id"])
    queue = [nid for nid, d in indegree.items() if d == 0]
    visited = 0
    while queue:
        cur = queue.pop()
        visited += 1
        for child in children[cur]:
            indegree[child] -= 1
            if indegree[child] == 0:
                queue.append(child)
    if visited != len(nodes):
        raise DagError("workflow DAG contains a cycle")

    max_concurrency = raw.get("max_concurrency")
    if max_concurrency is not None and (
        not isinstance(max_concurrency, int) or isinstance(max_concurrency, bool) or max_concurrency < 1
    ):
        raise DagError("max_concurrency must be a positive integer")

    canonical = {
        "schema": DAG_SCHEMA,
        "name": name,
        "version": version,
        "description": str(raw.get("description") or "")[:500],
        "nodes": nodes,
    }
    if max_concurrency is not None:
        canonical["max_concurrency"] = max_concurrency
    canonical["digest"] = hashlib.sha256(
        json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    return canonical


def put_definition(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and persist a definition. name@version is immutable: an
    identical re-put is a no-op, different content raises DagError."""
    definition = validate_definition(raw)
    path = _definition_path(definition["name"], definition["version"])
    if path.exists():
        existing = json.loads(path.read_text(encoding="utf-8"))
        if existing.get("digest") != definition["digest"]:
            raise DagError(
                f"workflow {definition['name']}@{definition['version']} already exists with different content; bump the version"
            )
        return existing
    _atomic_write(path, definition)
    return definition


def list_definitions() -> List[Dict[str, Any]]:
    out = []
    for path in sorted(WORKFLOWS_DIR.glob("*@*.json")) if WORKFLOWS_DIR.exists() else []:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("schema") == DAG_SCHEMA:
                out.append({
                    "name": data.get("name"),
                    "version": data.get("version"),
                    "description": data.get("description"),
                    "node_count": len(data.get("nodes") or []),
                    "digest": data.get("digest"),
                })
        except Exception:
            continue
    return out


def get_definition(name: str, version: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if version:
        path = _definition_path(name, version)
        if not path.exists():
            return None
        return json.loads(path.read_text(encoding="utf-8"))
    candidates = sorted(WORKFLOWS_DIR.glob(f"{name}@*.json")) if WORKFLOWS_DIR.exists() else []
    if not candidates:
        return None
    # Highest version wins (lexicographic on the version segment).
    return json.loads(candidates[-1].read_text(encoding="utf-8"))


def _new_run(definition: Dict[str, Any], created_by: Dict[str, str]) -> Dict[str, Any]:
    run_id = f"wfr_{uuid.uuid4().hex[:20]}"
    nodes = {
        n["id"]: {
            "status": "pending",
            "task_id": None,
            "detail": None,
            "started_at": None,
            "ended_at": None,
        }
        for n in definition["nodes"]
    }
    return {
        "schema": RUN_SCHEMA,
        "run_id": run_id,
        "definition": {
            "name": definition["name"],
            "version": definition["version"],
            "digest": definition["digest"],
        },
        "created_by": created_by,
        "status": "running",
        "max_concurrency": definition.get("max_concurrency"),
        "nodes": nodes,
        "created_at": time.time(),
        "updated_at": time.time(),
    }


def create_run(definition: Dict[str, Any], created_by: Dict[str, str]) -> Dict[str, Any]:
    run = _new_run(definition, created_by)
    _atomic_write(_run_path(run["run_id"]), run)
    return run


def load_run(run_id: str) -> Optional[Dict[str, Any]]:
    path = _run_path(run_id)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    return data if isinstance(data, dict) and data.get("schema") == RUN_SCHEMA else None


def save_run(run: Dict[str, Any]) -> None:
    run["updated_at"] = time.time()
    _atomic_write(_run_path(run["run_id"]), run)


def list_runs(limit: int = 50) -> List[Dict[str, Any]]:
    out = []
    for path in sorted(RUNS_DIR.glob("wfr_*.json"), key=lambda p: p.stat().st_mtime, reverse=True) if RUNS_DIR.exists() else []:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("schema") == RUN_SCHEMA:
                out.append({
                    "run_id": data.get("run_id"),
                    "definition": data.get("definition"),
                    "status": data.get("status"),
                    "created_at": data.get("created_at"),
                    "updated_at": data.get("updated_at"),
                })
        except Exception:
            continue
        if len(out) >= limit:
            break
    return out


def ready_nodes(run: Dict[str, Any], definition: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Nodes whose deps are all completed and which are not yet launched."""
    nodes_by_id = {n["id"]: n for n in definition["nodes"]}
    state = run["nodes"]
    ready = []
    for nid, node in nodes_by_id.items():
        st = state.get(nid) or {}
        if st.get("status") != "pending":
            continue
        deps = node.get("depends_on") or []
        if all((state.get(d) or {}).get("status") == "completed" for d in deps):
            ready.append(node)
    return ready


def blocked_dependents(run: Dict[str, Any], definition: Dict[str, Any]) -> List[str]:
    """Pending nodes that can never run because a dep reached a non-completed
    terminal state. Returns node ids to mark ``skipped``."""
    state = run["nodes"]
    skipped: List[str] = []
    changed = True
    while changed:
        changed = False
        for n in definition["nodes"]:
            nid = n["id"]
            if (state.get(nid) or {}).get("status") != "pending":
                continue
            deps = n.get("depends_on") or []
            dep_states = [(state.get(d) or {}).get("status") for d in deps]
            if any(s in ("failed", "cancelled", "skipped") for s in dep_states):
                state[nid]["status"] = "skipped"
                state[nid]["detail"] = "dependency did not complete"
                state[nid]["ended_at"] = time.time()
                skipped.append(nid)
                changed = True
    return skipped


def resolve_run_status(run: Dict[str, Any]) -> Optional[str]:
    """Terminal run status once every node is terminal, else None."""
    states = [ (n or {}).get("status") for n in (run.get("nodes") or {}).values() ]
    if not states or any(s not in TERMINAL_NODE for s in states):
        return None
    if any(s == "failed" for s in states):
        return "failed"
    if any(s == "cancelled" for s in states):
        return "cancelled"
    if any(s == "skipped" for s in states):
        return "failed"
    return "completed"


def mark_node_launched(run: Dict[str, Any], node_id: str, task_id: str,
                       budget: Optional[Dict[str, Any]] = None) -> None:
    st = run["nodes"][node_id]
    st["status"] = "running"
    st["task_id"] = task_id
    st["started_at"] = time.time()
    st["detail"] = None
    if budget:
        st["budget"] = dict(budget)


def sync_node_from_lifecycle(run: Dict[str, Any], task_id: str, lifecycle: str) -> Optional[str]:
    """Update the node bound to ``task_id`` from an agent lifecycle event.
    Returns the node_id that changed, or None."""
    for nid, st in (run.get("nodes") or {}).items():
        if st.get("task_id") == task_id and st.get("status") == "running":
            mapped = NODE_LIFECYCLE.get(lifecycle)
            if mapped is None:
                return None
            st["status"] = mapped
            st["ended_at"] = time.time()
            st["detail"] = f"agent task {task_id} ended {lifecycle}"
            return nid
    return None


def node_task_id(run_id: str, node_id: str) -> str:
    """Deterministic agent task_id for a DAG node (safe for tape paths)."""
    safe_node = re.sub(r"[^A-Za-z0-9_.-]", "_", node_id)
    return f"dag_{run_id}_{safe_node}"


def find_run_for_task(task_id: str) -> Optional[str]:
    """Return the run_id whose nodes reference ``task_id``, or None."""
    if not RUNS_DIR.exists():
        return None
    for path in RUNS_DIR.glob("wfr_*.json"):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(data, dict):
            continue
        for st in (data.get("nodes") or {}).values():
            if st.get("task_id") == task_id:
                return data.get("run_id")
    return None
