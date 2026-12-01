"""KEEL-COL-004: durable approval nonces, KSpace-role approver resolution, and handoff."""

import asyncio
import hashlib
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from core.api import messaging_routes, routes
from core.api.approval_relay import ApprovalRelay, RelayConfig
from core.kspaces import kspaces_manager
from core.kspaces.models import SpaceRole
from core.main import app
from core.models.gateway import gateway
from core.orchestration import session_shares


class FakeTelegram:
    """Records outbound calls; getUpdates returns whatever button presses the test queued."""

    def __init__(self):
        self.calls, self.updates = [], []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content or b"{}")
        self.calls.append((request.url.host, request.url.path, body))
        if request.url.path.endswith("/getUpdates"):
            out, self.updates = self.updates, []
            return httpx.Response(200, json={"ok": True, "result": out})
        return httpx.Response(200, json={"ok": True, "result": {}})

    def nonce(self):
        sent = [b for _, p, b in self.calls if p.endswith("/sendMessage") and "reply_markup" in b][-1]
        return sent["reply_markup"]["inline_keyboard"][0][0]["callback_data"].split(":")[2]

    def press(self, nonce, approve=True, sender="42", chat="42"):
        self.updates.append({"update_id": len(self.calls) + 1, "callback_query": {
            "id": "cb", "data": f"kw:{'a' if approve else 'd'}:{nonce}",
            "from": {"id": int(sender)}, "message": {"chat": {"id": int(chat)}},
        }})


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    from core.storage.workspace_fs import WorkspaceFilesystem
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    fake = FakeTelegram()
    relay = messaging_routes.relay
    client = TestClient(app)
    client.__enter__()
    monkeypatch.setattr(relay, "config", RelayConfig(
        telegram_token="T", telegram_chat_id="42",
        telegram_approver_ids=["42", "viewer1", "contrib1", "mgr1", "newbie1"],
    ))
    monkeypatch.setattr(relay, "transport", httpx.MockTransport(fake))
    monkeypatch.setattr(relay, "_pending", {})
    monkeypatch.setattr(gateway.air_gap, "enabled", False)
    yield client, fake, tmp_path
    client.__exit__(None, None, None)


def _pause_write(client, task="m1", path="note.txt"):
    client.post("/v1/agent/run", json={"task_id": task, "goal": "g", "steps": ["w"]})
    r = client.post(f"/v1/agent/step/{task}", json={
        "tool_name": "write_file", "arguments": {"path": path, "content": "hi\n"}, "step_id": "step_1",
    })
    assert r.json()["step_result"]["status"] == "paused_for_approval"


def _poll():
    return asyncio.run(messaging_routes.relay.poll_telegram_once(timeout=0))


def _make_space(space_id, members):
    try:
        kspaces_manager.create_space(space_id, f"Space {space_id}", owner_id="owner")
    except ValueError:
        pass
    for user_id, role in members.items():
        kspaces_manager._spaces[space_id].members[user_id] = role


def _pending_file(tmp_path):
    return tmp_path / ".keelway" / "approvals" / "pending.json"


def test_nonce_survives_restart_and_is_hashed_at_rest(env):
    client, fake, root = env
    _pause_write(client)
    nonce = fake.nonce()

    store = _pending_file(root)
    assert store.exists()
    raw = store.read_text()
    assert nonce not in raw
    assert hashlib.sha256(nonce.encode()).hexdigest() in raw

    # Simulate restart: drop the in-memory map and reload from disk.
    relay = messaging_routes.relay
    relay._pending = {}
    relay._load_pending()
    rec = relay.claim(nonce)
    assert rec is not None and rec["task_id"] == "m1"
    assert relay.claim(nonce) is None  # one-time


def test_expired_nonce_claims_as_absent(env):
    client, fake, root = env
    _pause_write(client)
    nonce = fake.nonce()
    store = _pending_file(root)
    data = json.loads(store.read_text())
    key = hashlib.sha256(nonce.encode()).hexdigest()
    data["nonces"][key]["expires_at"] = 0
    store.write_text(json.dumps(data))

    relay = messaging_routes.relay
    relay._pending = {}
    relay._load_pending()
    assert relay.claim(nonce) is None


def test_notify_binds_space_via_active_share(env):
    client, fake, root = env
    _make_space("col004_space_b", {})
    client.post("/v1/agent/run", json={"task_id": "m9", "goal": "g", "steps": ["w"]})
    client.post("/v1/agent/sessions/m9/share", json={"space_id": "col004_space_b"})
    client.post("/v1/agent/step/m9", json={
        "tool_name": "write_file", "arguments": {"path": "n.txt", "content": "x"}, "step_id": "s1",
    })
    store = _pending_file(root)
    data = json.loads(store.read_text())
    recs = [r for r in data["nonces"].values() if r["task_id"] == "m9"]
    assert len(recs) == 1 and recs[0]["space_id"] == "col004_space_b"


def test_space_bound_nonce_enforces_member_roles(env):
    client, fake, root = env
    _make_space("col004_space_c", {
        "viewer1": SpaceRole.VIEWER,
        "contrib1": SpaceRole.CONTRIBUTOR,
        "mgr1": SpaceRole.AGENT_MANAGER,
    })
    client.post("/v1/agent/run", json={"task_id": "m10", "goal": "g", "steps": ["w"]})
    client.post("/v1/agent/sessions/m10/share", json={"space_id": "col004_space_c"})
    client.post("/v1/agent/step/m10", json={
        "tool_name": "write_file", "arguments": {"path": "r.txt", "content": "x"}, "step_id": "s1",
    })
    nonce = fake.nonce()

    # Non-member channel identity is denied (and the nonce is not burned).
    import asyncio as _aio
    out = _aio.run(messaging_routes.apply_remote_decision(nonce, True, "telegram:9999"))
    assert "not a member" in out
    assert not (root / "r.txt").exists()

    # Viewer member is denied — again without consuming the nonce.
    out = _aio.run(messaging_routes.apply_remote_decision(nonce, True, "telegram:viewer1"))
    assert "Viewers" in out
    assert not (root / "r.txt").exists()

    # Contributor member is allowed and the step executes.
    out = _aio.run(messaging_routes.apply_remote_decision(nonce, True, "telegram:contrib1"))
    assert out.startswith("Approved")
    assert (root / "r.txt").read_text() == "x"


def test_handoff_reissues_bound_nonce(env):
    client, fake, root = env
    _make_space("col004_space_d", {
        "contrib1": SpaceRole.CONTRIBUTOR,
        "newbie1": SpaceRole.CONTRIBUTOR,
        "viewer1": SpaceRole.VIEWER,
    })
    _pause_write(client, task="m11", path="h.txt")
    old_nonce = fake.nonce()

    # Viewer cannot receive stewardship.
    r = client.post("/v1/agent/sessions/m11/handoff", json={"space_id": "col004_space_d", "to_member": "viewer1"})
    assert r.status_code == 403
    # Unknown member / space rejected.
    assert client.post("/v1/agent/sessions/m11/handoff", json={"space_id": "col004_space_d", "to_member": "ghost"}).status_code == 400
    assert client.post("/v1/agent/sessions/m11/handoff", json={"space_id": "nope", "to_member": "contrib1"}).status_code == 400

    r = client.post("/v1/agent/sessions/m11/handoff", json={"space_id": "col004_space_d", "to_member": "newbie1"})
    assert r.status_code == 200, r.text
    assert r.json()["notified"] is True

    # Old nonce is dead; the new bound nonce works only for the new steward.
    fake.press(old_nonce, sender="42")
    _poll()
    assert not (root / "h.txt").exists()

    new_nonce = fake.nonce()
    relay = messaging_routes.relay
    import asyncio as _aio
    out = _aio.run(messaging_routes.apply_remote_decision(new_nonce, True, "telegram:contrib1"))
    assert "handed to" in out
    assert not (root / "h.txt").exists()
    out = _aio.run(messaging_routes.apply_remote_decision(new_nonce, True, "telegram:newbie1"))
    assert out.startswith("Approved")
    assert (root / "h.txt").read_text() == "hi\n"


def test_handoff_requires_pending_and_live_session(env):
    client, fake, root = env
    _make_space("col004_space_e", {"contrib1": SpaceRole.CONTRIBUTOR})
    # No session at all.
    assert client.post("/v1/agent/sessions/ghost/handoff", json={"space_id": "col004_space_e", "to_member": "contrib1"}).status_code == 404
    # Live session without pending approval.
    client.post("/v1/agent/run", json={"task_id": "m12", "goal": "g", "steps": ["w"]})
    assert client.post("/v1/agent/sessions/m12/handoff", json={"space_id": "col004_space_e", "to_member": "contrib1"}).status_code == 409


def test_airgap_still_refuses_remote_answers_with_persisted_nonce(env, monkeypatch):
    client, fake, root = env
    _pause_write(client)
    nonce = fake.nonce()
    monkeypatch.setattr(gateway.air_gap, "enabled", True)
    fake.press(nonce)
    assert _poll() == 0
    assert not (root / "note.txt").exists()
    # The nonce survives on disk but cannot be claimed while air-gapped decisions refuse.
    relay = messaging_routes.relay
    relay._pending = {}
    relay._load_pending()
    assert relay.claim(nonce) is not None
