"""
Unit tests for the KEEL-MOAT-001 M1a global emergency stop (kill-switch).
Covers governance-engine enforcement, audit-chain events, SQLite persistence
across restarts, FastAPI endpoints, and agent-loop tool-dispatch denial.
"""

import tempfile
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from core.api.governance_routes import router as governance_router, get_governance_engine
from core.orchestration.agent_loop import AutonomousAgentLoop, AutonomyPolicy
from core.security.governance_store import SQLiteGovernanceStore
from core.security.tenant_governance import (
    GovernanceError,
    TenantGovernanceEngine,
    get_governance_controller,
)
from core.storage.workspace_fs import WorkspaceFilesystem


def _evaluate_kwargs() -> dict:
    return {
        "tenant_id": "default",
        "requested_model": "keelway-core:7b",
        "provider": "local",
        "category": "open_weight",
        "estimated_cost_usd": 0.0,
        "estimated_tokens": 10,
    }


class TestEmergencyStopEngine(unittest.TestCase):
    def setUp(self):
        self.engine = TenantGovernanceEngine()

    def tearDown(self):
        self.engine.close()

    def test_engage_denies_all_governed_requests_fail_closed(self):
        self.assertFalse(self.engine.emergency_stop_engaged())
        baseline = self.engine.evaluate_request(**_evaluate_kwargs())
        self.assertTrue(baseline.allowed)

        status = self.engine.engage_emergency_stop(reason="incident response drill", actor="tester")
        self.assertTrue(status["engaged"])
        self.assertEqual(status["actor"], "tester")
        self.assertTrue(self.engine.emergency_stop_engaged())

        denied = self.engine.evaluate_request(**_evaluate_kwargs())
        self.assertFalse(denied.allowed)
        self.assertEqual(denied.status_code, 503)

        with self.assertRaises(GovernanceError) as ctx:
            self.engine.enforce_request(**_evaluate_kwargs())
        self.assertEqual(ctx.exception.status_code, 503)

    def test_engage_is_idempotent_and_audited_once(self):
        self.engine.engage_emergency_stop(reason="first", actor="a")
        count_after_first = self.engine.audit_log.count_entries()
        self.engine.engage_emergency_stop(reason="second", actor="b")
        self.assertEqual(self.engine.audit_log.count_entries(), count_after_first)
        entries = [
            e for e in self.engine.audit_log.list_entries(tenant_id="system")
            if e.action == "emergency_stop.engage"
        ]
        self.assertEqual(len(entries), 1)
        self.assertIn("first", entries[0].reason)

    def test_release_restores_execution_and_is_audited(self):
        self.engine.engage_emergency_stop(reason="halt", actor="ops")
        self.engine.release_emergency_stop(reason="all clear", actor="ops")
        self.assertFalse(self.engine.emergency_stop_engaged())
        allowed = self.engine.evaluate_request(**_evaluate_kwargs())
        self.assertTrue(allowed.allowed)
        actions = [e.action for e in self.engine.audit_log.list_entries(tenant_id="system")]
        self.assertIn("emergency_stop.release", actions)

    def test_engaged_state_survives_restart_via_sqlite_meta(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "gov.db"
            eng1 = TenantGovernanceEngine(db_path=db_path)
            eng1.engage_emergency_stop(reason="persisted halt", actor="ops")
            eng1.close()

            eng2 = TenantGovernanceEngine(db_path=db_path)
            try:
                self.assertTrue(eng2.emergency_stop_engaged())
                self.assertEqual(eng2.emergency_stop_status()["reason"], "persisted halt")
                denied = eng2.evaluate_request(**_evaluate_kwargs())
                self.assertFalse(denied.allowed)
                self.assertEqual(denied.status_code, 503)
            finally:
                eng2.release_emergency_stop(reason="test cleanup", actor="tester")
                eng2.close()

    def test_release_when_not_engaged_is_noop(self):
        status = self.engine.release_emergency_stop(reason="nothing to release")
        self.assertFalse(status["engaged"])

    def test_reason_is_dlp_redacted_before_persisting(self):
        self.engine.engage_emergency_stop(
            reason="halt kw_live_abcdef_" + "0" * 32 + " now", actor="ops"
        )
        status = self.engine.emergency_stop_status()
        self.assertNotIn("kw_live_abcdef_", status["reason"])
        self.assertIn("REDACTED", status["reason"])


class TestEmergencyStopApi(unittest.TestCase):
    def setUp(self):
        self.engine = TenantGovernanceEngine()
        app = FastAPI()
        app.include_router(governance_router)
        app.dependency_overrides[get_governance_engine] = lambda: self.engine
        self.client = TestClient(app)

    def tearDown(self):
        try:
            self.engine.release_emergency_stop(reason="test cleanup", actor="tester")
        finally:
            self.engine.close()
            self.client.close()

    def test_status_engage_release_lifecycle(self):
        res = self.client.get("/v1/governance/emergency-stop")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()["engaged"])

        res = self.client.post(
            "/v1/governance/emergency-stop/engage", json={"reason": "api drill"}
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["engaged"])
        self.assertEqual(body["actor"], "local")

        res = self.client.post(
            "/v1/governance/emergency-stop/release", json={"reason": "resolved"}
        )
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()["engaged"])

    def test_engage_requires_reason(self):
        res = self.client.post("/v1/governance/emergency-stop/engage", json={})
        self.assertEqual(res.status_code, 422)


class TestEmergencyStopAgentLoop(unittest.IsolatedAsyncioTestCase):
    async def test_tool_dispatch_denied_while_engaged(self):
        import shutil
        import tempfile

        controller = get_governance_controller()
        temp_dir = tempfile.mkdtemp()
        try:
            agent = AutonomousAgentLoop(
                task_id="estop_task",
                workspace_fs=WorkspaceFilesystem(root_dir=temp_dir),
                policy=AutonomyPolicy.AUTONOMOUS,
                record_flight=False,
            )
            controller.engage_emergency_stop(reason="loop test", actor="tester")
            try:
                res = await agent.execute_tool(
                    "write_file", {"path": "blocked.txt", "content": "no"}
                )
                self.assertEqual(res["status"], "denied_by_emergency_stop")
                self.assertFalse((Path(temp_dir) / "blocked.txt").exists())
            finally:
                controller.release_emergency_stop(reason="loop test done", actor="tester")

            res = await agent.execute_tool(
                "write_file", {"path": "allowed.txt", "content": "yes"}
            )
            self.assertEqual(res["status"], "success")
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
