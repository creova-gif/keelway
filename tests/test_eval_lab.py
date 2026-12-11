"""KEEL-COMP-001 WS-T — evaluation laboratory tests."""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from core.api.platform_mcp_routes import (
    get_eval_lab,
    router as platform_mcp_router,
)
from core.api.platform_runtime_routes import (
    get_rbac_controller,
    router as platform_runtime_router,
)
from core.eval.eval_spec import EVAL_CAPABILITIES, eval_spec
from core.eval.lab import EvalLab, LabOutcome, LabWorkload, register_builtin_workloads
from core.platform.rbac_webhooks import WorkspaceRbacController
from core.security.auth import launch_token


def _w(wid: str, layer: str = "platform", score: float = 1.0, passed: bool = True) -> LabWorkload:
    return LabWorkload(
        workload_id=wid, version=1, layer=layer, title=wid, description=wid,
        executor=lambda: LabOutcome(score=score, passed=passed, evidence="ok"),
    )


@pytest.fixture
def lab(tmp_path: Path) -> EvalLab:
    lab = EvalLab(db_path=tmp_path / "lab.db")
    yield lab
    lab.close()


def test_register_and_run_persists_sealed_receipt(lab: EvalLab) -> None:
    lab.register(_w("w-one"))
    lab.register(_w("w-two", score=0.5))
    report = lab.run(run_by="tester")
    assert report["receipt_sha256"] and len(report["receipt_sha256"]) == 64
    assert len(report["results"]) == 2
    assert report["summary"]["platform"]["passed"] == 2
    # persisted: second instance sees the same rows
    again = EvalLab(db_path=lab._db_path)
    try:
        assert len(again.history("w-one")) == 1
    finally:
        again.close()


def test_executor_exception_becomes_failed_row(lab: EvalLab) -> None:
    def boom() -> LabOutcome:
        raise RuntimeError("kaboom")

    lab.register(LabWorkload("w-crash", 1, "infra", "crash", "crash", boom))
    report = lab.run()
    res = report["results"][0]
    assert res["passed"] is False and res["score"] == 0.0
    assert "kaboom" in res["evidence"]


def test_version_bump_required(lab: EvalLab) -> None:
    lab.register(_w("w-v"))
    with pytest.raises(ValueError):
        lab.register(_w("w-v"))


def test_layer_filter_and_unknown_selection(lab: EvalLab) -> None:
    lab.register(_w("w-infra", layer="infra"))
    report = lab.run(layer="infra")
    assert [r["workload_id"] for r in report["results"]] == ["w-infra"]
    with pytest.raises(ValueError):
        lab.run(layer="ui")
    with pytest.raises(ValueError):
        lab.run(workload_ids=["nope"])


def test_scorecard_marks_unmeasured_layers(lab: EvalLab) -> None:
    lab.register(_w("w-infra", layer="infra"))
    lab.run()
    card = lab.scorecard()
    assert card["schema"] == "keelway.eval-scorecard/v1"
    assert card["layers"]["infra"]["runs"] == 1 and card["layers"]["infra"]["unmeasured"] is False
    for layer in ("model", "harness", "platform", "ui"):
        assert card["layers"][layer]["unmeasured"] is True


def test_history_comparable_across_runs(lab: EvalLab) -> None:
    lab.register(_w("w-hist"))
    lab.run()
    lab.run()
    hist = lab.history("w-hist")
    assert len(hist) == 2
    assert hist[0]["run_id"] != hist[1]["run_id"]


def test_builtin_workloads_execute(tmp_path: Path) -> None:
    lab = EvalLab(db_path=tmp_path / "builtins.db")
    try:
        register_builtin_workloads(lab)
        ids = {w["workload_id"] for w in lab.list_workloads()}
        assert ids == {
            "platform-golden-suite", "model-benchmark-mock",
            "harness-interface-conformance", "infra-store-durability",
        }
        # infra + harness are cheap and real; run just those two
        report = lab.run(workload_ids=["infra-store-durability", "harness-interface-conformance"])
        assert all(r["passed"] for r in report["results"])
        card = lab.scorecard()
        assert card["layers"]["ui"]["unmeasured"] is True
    finally:
        lab.close()


@pytest.fixture
def api_client(tmp_path: Path) -> TestClient:
    rbac = WorkspaceRbacController(db_path=tmp_path / "rbac.db")
    lab = EvalLab(db_path=tmp_path / "lab.db")
    lab.register(_w("w-api", layer="infra"))
    test_app = FastAPI()
    test_app.include_router(platform_runtime_router)
    test_app.include_router(platform_mcp_router)
    test_app.dependency_overrides[get_rbac_controller] = lambda: rbac
    test_app.dependency_overrides[get_eval_lab] = lambda: lab
    with TestClient(test_app) as client:
        yield client
    lab.close()


def test_lab_endpoints_roundtrip(api_client: TestClient) -> None:
    headers = {"Authorization": f"Bearer {launch_token()}"}
    wl = api_client.get("/v1/platform/evals/lab/workloads", headers=headers)
    assert wl.status_code == 200
    assert any(w["workload_id"] == "w-api" for w in wl.json()["workloads"])

    run = api_client.post("/v1/platform/evals/lab/run", headers=headers, json={"layer": "infra"})
    assert run.status_code == 200, run.text
    assert run.json()["results"][0]["passed"] is True
    assert len(run.json()["receipt_sha256"]) == 64

    card = api_client.get("/v1/platform/evals/lab/scorecard", headers=headers)
    assert card.status_code == 200
    assert card.json()["layers"]["infra"]["runs"] == 1
    assert card.json()["layers"]["ui"]["unmeasured"] is True

    hist = api_client.get(
        "/v1/platform/evals/lab/history", headers=headers, params={"workload_id": "w-api"}
    )
    assert hist.status_code == 200 and len(hist.json()["history"]) == 1

    viewer = {**headers, "X-Keelway-Role": "viewer"}
    denied = api_client.post("/v1/platform/evals/lab/run", headers=viewer, json={})
    assert denied.status_code == 403


def test_eval_spec_scoring() -> None:
    spec = eval_spec()
    assert spec["schema"] == "keelway.eval-spec/v1"
    assert len(spec["capabilities"]) == len(EVAL_CAPABILITIES) == 10
    by_name = {c["capability"]: c for c in spec["capabilities"]}
    assert by_name["ui_attribution"]["status"] == "unsupported"
    assert spec["summary"] == {"total": 10, "supported": 9, "partial": 0, "unsupported": 1}
