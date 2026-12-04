"""Compute dispatch for agent task execution (KEEL-COMP-001 WS-C).

Bridges the ``keelway.compute-spec/v1`` selection contract to the agent
``command_runner`` signature ``(command: str, timeout: int) -> tool result``
used by ``core.orchestration.agent_loop.AutonomousAgentLoop``.

``environment_command_runner`` provisions a Docker runner environment via
``select_compute_provider(kind="environment", probe=True)`` — never a
planned provider, never host execution. When no environment provider is
available it returns ``(None, reason)`` and the agent fails closed exactly
like the sandbox path.
"""

from __future__ import annotations

import os
import weakref
from pathlib import Path
from typing import Any, Callable, Dict, Optional, Tuple

from core.platform.compute_spec import select_compute_provider
from core.runner.environments import (
    DockerRunnerBackend,
    EnvironmentError,
    EnvironmentUnavailable,
)

CommandRunner = Callable[[str, int], Dict[str, Any]]


class DockerEnvironmentRunner:
    """A live docker environment plus the agent command_runner closure.

    The environment is created once and reused for every command in the
    task; ``close()`` destroys it (and its snapshots) honestly.
    """

    def __init__(self, backend: DockerRunnerBackend, workspace: Path,
                 image: Optional[str] = None) -> None:
        self.backend = backend
        self.env = backend.create(workspace, image=image) if image else backend.create(workspace)
        self.env_id = self.env.env_id
        # Best-effort cleanup if the runner is garbage-collected without
        # an explicit close() (e.g. agent task ends without teardown hook).
        weakref.finalize(self, backend.destroy, self.env_id)

    def __call__(self, command: str, timeout: int) -> Dict[str, Any]:
        res = self.backend.exec(
            self.env_id, ["sh", "-c", command],
            timeout=min(int(timeout), 120),
        )
        d = res.to_dict()
        result: Dict[str, Any] = {
            "command": command,
            "exit_code": d["exit_code"],
            "stdout": d["stdout"],
            "stderr": d["stderr"],
            "timed_out": d["timed_out"],
            "duration_ms": d["duration_ms"],
            "sandbox": "docker_runner",
            "env_id": self.env_id,
            "image": self.env.image,
            "network": self.env.network,
        }
        if d.get("usage"):
            result["usage"] = d["usage"]
        return result

    def close(self) -> None:
        try:
            self.backend.destroy(self.env_id)
        except Exception:
            pass


def environment_command_runner(
    workspace_root: Path,
    *,
    image: Optional[str] = None,
) -> Tuple[Optional[DockerEnvironmentRunner], str]:
    """Provision an isolated environment compute provider for agent commands.

    Returns ``(runner, detail)`` on success or ``(None, reason)`` — callers
    must treat ``None`` as fail-closed (no host-execution fallback).
    """
    sel = select_compute_provider(kind="environment", probe=True)
    if sel is None or sel["provider_id"] != "docker_runner":
        return None, "no environment compute provider satisfies requirements"
    backend = DockerRunnerBackend()
    try:
        runner = DockerEnvironmentRunner(backend, Path(workspace_root), image=image)
    except (EnvironmentUnavailable, EnvironmentError, ValueError) as exc:
        return None, str(exc)[:300]
    return runner, f"docker env {runner.env_id} (image={runner.env.image}, network={runner.env.network})"


def resolve_agent_command_runner(
    workspace_root: Path,
    *,
    prefer: Optional[str] = None,
) -> Tuple[Optional[Any], str]:
    """Unified agent command_runner resolution across compute providers.

    ``prefer`` selects the compute path (default: ``KEELWAY_AGENT_COMPUTE``
    env var, else ``"sandbox"`` — preserving prior behavior):

    - ``"sandbox"``: verified OS sandbox only (seatbelt/bubblewrap).
    - ``"environment"``: docker runner environment only; fails closed.
    - ``"auto"``: environment first, verified sandbox as fallback.

    Returns ``(runner, detail)`` compatible with
    ``AutonomousAgentLoop.command_runner`` — ``runner`` is callable
    ``(command, timeout) -> tool result`` and may carry ``.close()``
    (DockerEnvironmentRunner); ``None`` means fail closed.
    """
    mode = (prefer or os.environ.get("KEELWAY_AGENT_COMPUTE") or "sandbox").strip().lower()
    if mode == "environment":
        return environment_command_runner(workspace_root)
    if mode == "auto":
        runner, detail = environment_command_runner(workspace_root)
        if runner is not None:
            return runner, f"auto->{detail}"
    if mode not in ("sandbox", "auto"):
        return None, f"unknown KEELWAY_AGENT_COMPUTE preference: {mode!r}"
    # Lazy import: core.agents.sandbox -> (indirect) platform imports make a
    # top-level import here circular.
    from core.agents.sandbox import verified_command_runner
    return verified_command_runner(workspace_root)
