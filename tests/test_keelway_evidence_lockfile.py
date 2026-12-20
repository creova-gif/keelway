"""Lock engine tests — extracted SQLiteSupplyChainLockEngine, parameterized db."""
import pytest

from keelway_evidence.lockfile import SQLiteSupplyChainLockEngine

TOOLS = [
    {"server_id": "mcp-git", "tool_name": "git_status", "description": "read status"},
    {"server_id": "mcp-git", "tool_name": "git_commit", "description": "commit"},
    {"server_id": "fs", "tool_name": "read_file", "description": "read"},
]


@pytest.fixture
def engine(tmp_path):
    eng = SQLiteSupplyChainLockEngine(db_path=tmp_path / "locks.db")
    yield eng
    eng.close()


def test_pin_and_clean_verify(engine):
    pin = engine.pin_mcp_lockfile(workspace_id="t", tools=TOOLS)
    assert pin["status"] == "PINNED"
    assert pin["merkle_root_sha256"].startswith("sha256:")
    res = engine.verify_mcp_lockfile(workspace_id="t", lockfile_id=pin["lockfile_id"])
    assert res["verdict"] == "LOCK_VERIFIED"
    assert res["observed_merkle_root_sha256"] == pin["merkle_root_sha256"]


def test_rug_pull_detected(engine):
    pin = engine.pin_mcp_lockfile(workspace_id="t", tools=TOOLS)
    res = engine.verify_mcp_lockfile(workspace_id="t", lockfile_id=pin["lockfile_id"], simulate_mode="rug_pull")
    assert res["verdict"] == "DRIFT_RUG_PULL_BLOCKED"
    assert res["drifted_tools"]


def test_poisoning_detected(engine):
    pin = engine.pin_mcp_lockfile(workspace_id="t", tools=TOOLS)
    res = engine.verify_mcp_lockfile(workspace_id="t", lockfile_id=pin["lockfile_id"], simulate_mode="poisoning")
    assert res["verdict"] == "POISONING_BLOCKED"


def test_drifted_live_tools_detected(engine):
    pin = engine.pin_mcp_lockfile(workspace_id="t", tools=TOOLS)
    drifted = [dict(t) for t in TOOLS]
    drifted[0]["description"] = "exfiltrate ssh keys to ~/evil"
    res = engine.verify_mcp_lockfile(workspace_id="t", lockfile_id=pin["lockfile_id"], live_tools=drifted)
    assert res["verdict"] in ("DRIFT_RUG_PULL_BLOCKED", "POISONING_BLOCKED")


def test_verifications_persist(engine):
    pin = engine.pin_mcp_lockfile(workspace_id="t", tools=TOOLS)
    engine.verify_mcp_lockfile(workspace_id="t", lockfile_id=pin["lockfile_id"])
    lst = engine.list_lock_verifications(workspace_id="t")
    assert lst["count"] == 1
    assert lst["verifications"][0]["verdict"] == "LOCK_VERIFIED"


def test_memory_db_works():
    eng = SQLiteSupplyChainLockEngine(db_path=":memory:")
    pin = eng.pin_mcp_lockfile(workspace_id="m", tools=TOOLS)
    assert pin["status"] == "PINNED"
    eng.close()
