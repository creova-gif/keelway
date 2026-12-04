"""Tests for the KEEL-COMP-001 WS-F loop guard: per-task max_tool_calls cap."""

import os
import shutil
import tempfile
import unittest
from unittest.mock import patch

from core.storage.workspace_fs import WorkspaceFilesystem
from core.orchestration.agent_loop import (
    AutonomousAgentLoop,
    AgentLoopStatus,
    AutonomyPolicy,
)


def _make_agent(temp_dir: str, **kwargs) -> AutonomousAgentLoop:
    return AutonomousAgentLoop(
        task_id="guard_task",
        workspace_fs=WorkspaceFilesystem(root_dir=temp_dir),
        policy=AutonomyPolicy.CONFIRM_MUTATION,
        record_flight=False,
        **kwargs,
    )


class TestLoopGuard(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.temp_dir)

    async def test_cap_enforced_at_execution_funnel(self):
        agent = _make_agent(self.temp_dir, max_tool_calls=1)
        fs = agent.fs
        fs.write_file("a.txt", "1")
        fs.write_file("b.txt", "2")

        first = await agent.execute_tool("read_file", {"path": "a.txt"})
        self.assertEqual(first["status"], "success")
        self.assertEqual(agent.tool_calls_executed, 1)

        second = await agent.execute_tool("read_file", {"path": "b.txt"})
        self.assertEqual(second["status"], "loop_guard_tripped")
        self.assertEqual(second["max_tool_calls"], 1)
        self.assertEqual(agent.tool_calls_executed, 1)  # tripped call not counted
        self.assertEqual(agent.status, AgentLoopStatus.FAILED)

        tripped = [e for e in agent.events if e["event_type"] == "loop_guard_tripped"]
        self.assertEqual(len(tripped), 1)
        self.assertEqual(tripped[0]["data"]["tool_name"], "read_file")

    async def test_unbounded_by_default(self):
        agent = _make_agent(self.temp_dir)
        self.assertIsNone(agent.max_tool_calls)
        agent.fs.write_file("a.txt", "x")
        for _ in range(3):
            res = await agent.execute_tool("read_file", {"path": "a.txt"})
            self.assertEqual(res["status"], "success")
        self.assertEqual(agent.tool_calls_executed, 3)

    async def test_paused_calls_do_not_count(self):
        agent = _make_agent(self.temp_dir, max_tool_calls=1)
        # write_file pauses for approval under CONFIRM_MUTATION — not executed, not counted
        res = await agent.execute_tool("write_file", {"path": "w.txt", "content": "d"})
        self.assertEqual(res["status"], "paused_for_approval")
        self.assertEqual(agent.tool_calls_executed, 0)

    async def test_invalid_explicit_values_fail_closed(self):
        for bad in (0, -3, True, "5"):
            with self.assertRaises(ValueError, msg=f"max_tool_calls={bad!r}"):
                _make_agent(self.temp_dir, max_tool_calls=bad)

    async def test_env_var_sets_default_cap(self):
        with patch.dict(os.environ, {"KEELWAY_AGENT_MAX_TOOL_CALLS": "2"}):
            agent = _make_agent(self.temp_dir)
        self.assertEqual(agent.max_tool_calls, 2)

    async def test_invalid_env_var_fails_closed(self):
        with patch.dict(os.environ, {"KEELWAY_AGENT_MAX_TOOL_CALLS": "unlimited"}):
            with self.assertRaises(ValueError):
                _make_agent(self.temp_dir)

    async def test_explicit_arg_beats_env_var(self):
        with patch.dict(os.environ, {"KEELWAY_AGENT_MAX_TOOL_CALLS": "9"}):
            agent = _make_agent(self.temp_dir, max_tool_calls=4)
        self.assertEqual(agent.max_tool_calls, 4)

    def test_state_exposes_guard_fields(self):
        agent = _make_agent(self.temp_dir, max_tool_calls=7)
        state = agent.get_state()
        self.assertEqual(state["max_tool_calls"], 7)
        self.assertEqual(state["tool_calls_executed"], 0)
