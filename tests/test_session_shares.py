"""KEEL-COL-003: session share tokens and the scoped observer SSE channel."""

import json
import time

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.api import routes


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    from core.storage.workspace_fs import WorkspaceFilesystem
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.py").write_text("print('hi')\n")
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    with TestClient(app) as c:
        yield c


def run(client, task="t1", **extra):
    return client.post("/v1/agent/run", json={
        "task_id": task, "goal": "add a file", "steps": ["write the file", "verify"],
        "policy": "confirm_all", **extra,
    })


def share(client, task="t1", **body):
    return client.post(f"/v1/agent/sessions/{task}/share", json=body or None)


def data_frames(lines):
    return [json.loads(line[5:]) for line in lines if line.startswith("data:")]


def stream_deadline(start: float, timeout_sec: float = 30.0) -> None:
    """Fail fast instead of hanging the job when an SSE frame never arrives.

    ``iter_lines`` blocks inside ``next()``; the observe endpoint emits ``: ping``
    keepalives every ~0.5s so each iteration returns promptly and this check
    runs often enough to bound the wait. Without it a missed broadcast hangs
    until the CI job timeout (observed: ~40min cancelled run).
    """
    if time.monotonic() - start > timeout_sec:
        pytest.fail(f"timed out after {timeout_sec:.0f}s waiting for SSE frame")


def test_share_lifecycle_create_list_revoke(client, tmp_path):
    assert run(client).status_code == 200

    created = share(client, label="reviewer-laptop")
    assert created.status_code == 200, created.text
    payload = created.json()
    token = payload["token"]
    assert token.startswith("ks_")
    view = payload["share"]
    assert view["task_id"] == "t1" and view["scope"] == "observer" and view["active"] is True
    assert view["label"] == "reviewer-laptop"
    assert "token_hash" not in json.dumps(view)
    assert payload["observe_url"].endswith(f"/v1/agent/observe/t1?share={token}")

    # Raw token must never touch disk — only the hash.
    share_file = tmp_path / ".keelway" / "shares" / f"{view['share_id']}.json"
    raw = share_file.read_text()
    assert token not in raw and "token_hash" in raw

    listed = client.get("/v1/agent/sessions/t1/shares").json()["shares"]
    assert len(listed) == 1 and listed[0]["share_id"] == view["share_id"]
    assert "token_hash" not in json.dumps(listed)

    revoked = client.delete(f"/v1/agent/sessions/t1/shares/{view['share_id']}")
    assert revoked.status_code == 200
    assert revoked.json()["share"]["active"] is False
    assert revoked.json()["share"]["revoked_at"] is not None

    # Revocation is idempotent.
    again = client.delete(f"/v1/agent/sessions/t1/shares/{view['share_id']}")
    assert again.status_code == 200


def test_share_requires_existing_session(client):
    assert share(client, task="ghost").status_code == 404
    assert run(client).status_code == 200
    assert share(client, task="ghost").status_code == 404


def test_share_rejects_unsupported_scope_and_bad_space(client):
    assert run(client).status_code == 200
    assert share(client, scope="intervener").status_code == 400
    assert share(client, space_id="no-such-space").status_code == 400


def test_share_binds_to_kspace(client):
    assert client.post("/v1/kspaces", json={
        "space_id": "sp1", "name": "Space One", "owner_id": "local",
    }).status_code in (200, 201)
    assert run(client).status_code == 200
    created = share(client, space_id="sp1")
    assert created.status_code == 200
    assert created.json()["share"]["space_id"] == "sp1"


def test_expired_share_fails_closed(client, tmp_path):
    assert run(client).status_code == 200
    created = share(client, ttl_seconds=60).json()
    share_id = created["share"]["share_id"]
    # Forge expiry into the past, as if the TTL had elapsed.
    path = tmp_path / ".keelway" / "shares" / f"{share_id}.json"
    record = json.loads(path.read_text())
    record["expires_at"] = time.time() - 1
    path.write_text(json.dumps(record))
    resp = client.get(f"/v1/agent/observe/t1?share={created['token']}", follow_redirects=False)
    assert resp.status_code == 403


def test_observe_stream_shares_only_scoped_task_events(client):
    assert run(client, task="shared").status_code == 200
    assert run(client, task="other").status_code == 200
    token = share(client, task="shared").json()["token"]

    with client.stream("GET", f"/v1/agent/observe/shared?share={token}") as resp:
        assert resp.status_code == 200
        it = resp.iter_lines()
        lines = []
        stream_start = time.monotonic()
        for line in it:
            stream_deadline(stream_start)
            lines.append(line)
            frames = data_frames(lines)
            # handshake + baseline agent_loop_updated for the shared task
            if len(frames) >= 2:
                break
        frames = data_frames(lines)
        assert frames[0]["type"] == "handshake"
        assert frames[0]["scope"] == "observer"
        assert frames[0]["via"].startswith("session_share:")
        assert frames[1]["type"] == "agent_loop_updated"
        assert frames[1]["task_id"] == "shared"
        assert frames[1]["via"].startswith("session_share:")

        # A broadcast for a different task must be filtered out; only the shared
        # task's next update may surface.
        client.post("/v1/agent/step/other", json={
            "tool_name": "write_file", "arguments": {"path": "x.txt", "content": "x"}, "step_id": "s1",
        })
        client.post("/v1/agent/step/shared", json={
            "tool_name": "write_file", "arguments": {"path": "y.txt", "content": "y"}, "step_id": "s1",
        })
        deadline_frames = []
        for line in it:
            stream_deadline(stream_start)
            if not line.startswith("data:"):
                continue
            frame = json.loads(line[5:])
            deadline_frames.append(frame)
            if frame.get("type") == "agent_loop_updated":
                break
        assert deadline_frames, "expected at least one streamed frame"
        leaked = [f for f in deadline_frames if f.get("task_id") not in (None, "shared")]
        assert not leaked, f"observer saw foreign task events: {leaked}"
        assert deadline_frames[-1]["task_id"] == "shared"


def test_observe_denies_wrong_task_share_and_unknown_token(client):
    assert run(client, task="a").status_code == 200
    assert run(client, task="b").status_code == 200
    token_a = share(client, task="a").json()["token"]

    # Share bound to task 'a' cannot observe task 'b'.
    assert client.get("/v1/agent/observe/b?share=" + token_a).status_code == 403
    # Unknown share token with auth disabled falls back to local owner — but a
    # malformed token that resolves to nothing must not crash; verify via stream.
    # (auth_required=False in tests → LOCAL_OWNER path.)
    with client.stream("GET", "/v1/agent/observe/b?share=ks_bogus") as resp:
        assert resp.status_code == 200
        assert next(resp.iter_lines()).startswith("data:")


def test_observe_stream_ends_on_revoke(client):
    assert run(client, task="t1").status_code == 200
    created = share(client).json()
    token, share_id = created["token"], created["share"]["share_id"]

    with client.stream("GET", f"/v1/agent/observe/t1?share={token}") as resp:
        assert resp.status_code == 200
        it = resp.iter_lines()
        stream_start = time.monotonic()
        # Drain handshake + baseline.
        seen = 0
        for line in it:
            stream_deadline(stream_start)
            if line.startswith("data:"):
                seen += 1
            if seen >= 2:
                break
        client.delete(f"/v1/agent/sessions/t1/shares/{share_id}")
        revoked = False
        for line in it:
            stream_deadline(stream_start)
            if line.startswith("data:") and "session_share_revoked" in line:
                revoked = True
                break
        assert revoked, "observer stream did not close on revocation"


def test_observe_persisted_session_after_restart(client):
    assert run(client, task="t1").status_code == 200
    token = share(client).json()["token"]
    routes._active_agent_loops.clear()  # simulate restart

    with client.stream("GET", f"/v1/agent/observe/t1?share={token}") as resp:
        assert resp.status_code == 200
        frames = []
        stream_start = time.monotonic()
        for line in resp.iter_lines():
            stream_deadline(stream_start)
            if line.startswith("data:"):
                frames.extend(data_frames([line]))
            if len(frames) >= 2:
                break
        baseline = frames[1]
        assert baseline["type"] == "agent_loop_updated"
        assert baseline["state"].get("persisted") is True
        assert baseline["state"].get("live") is False
