"""Session exchange: ?token= URL credentials -> short-lived cookie session."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.security.auth import SESSION_COOKIE, SESSION_TTL, launch_token

pytestmark = pytest.mark.auth


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def owner():
    return bearer(launch_token())


def test_exchange_issues_scoped_session_token_and_cookie(client, owner):
    resp = client.post("/v1/auth/session", json={"token": launch_token()})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["token"].startswith("keelway_")
    assert body["role"] == "owner"
    assert body["actor"] == "launch-token"

    # HttpOnly SameSite=Strict cookie carries the session credential
    cookie = resp.headers["set-cookie"]
    assert f"{SESSION_COOKIE}={body['token']}" in cookie
    assert "httponly" in cookie.lower()
    assert "samesite=strict" in cookie.lower()

    # Session token works via Authorization header...
    me = client.get("/v1/auth/whoami", headers=bearer(body["token"]))
    assert me.status_code == 200
    assert me.json()["actor"] == "session:launch-token"

    # ...and via the cookie alone (header-less clients: WS/SSE/fetch)
    jar = TestClient(app)
    jar.cookies.set(SESSION_COOKIE, body["token"])
    assert jar.get("/v1/auth/whoami").json()["role"] == "owner"


def test_exchange_rejects_bad_or_missing_token(client):
    assert client.post("/v1/auth/session", json={"token": "keelway_nope"}).status_code == 401
    assert client.post("/v1/auth/session", json={}).status_code == 422


def test_exchange_preserves_caller_role(client, owner):
    minted = client.post("/v1/auth/tokens", json={"name": "eng", "role": "engineer"}, headers=owner)
    assert minted.status_code == 201
    eng_token = minted.json()["token"]

    resp = client.post("/v1/auth/session", json={"token": eng_token})
    assert resp.status_code == 200
    assert resp.json()["role"] == "engineer"

    # Engineer session cannot exceed engineer permissions
    session = bearer(resp.json()["token"])
    assert client.post("/v1/auth/tokens", json={"name": "x", "role": "owner"}, headers=session).status_code == 403


def test_session_token_expires_with_ttl(client):
    from datetime import datetime, timezone

    resp = client.post("/v1/auth/session", json={"token": launch_token()})
    expires_at = datetime.fromisoformat(resp.json()["expires_at"].replace("Z", "+00:00"))
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    ttl = expires_at - datetime.now(timezone.utc)
    assert timedelta(hours=11) < ttl <= SESSION_TTL


def test_revoke_session_clears_cookie_and_kills_token(client, owner):
    resp = client.post("/v1/auth/session", json={"token": launch_token()})
    token = resp.json()["token"]
    assert client.get("/v1/auth/whoami", headers=bearer(token)).status_code == 200

    # TestClient shares the cookie jar, so DELETE revokes the cookie session
    deleted = client.delete("/v1/auth/session")
    assert deleted.status_code == 204
    assert "Max-Age=0" in deleted.headers.get("set-cookie", "") or SESSION_COOKIE in deleted.headers.get("set-cookie", "")

    # The session token itself is now revoked
    assert client.get("/v1/auth/whoami", headers=bearer(token)).status_code == 401


def test_revoke_session_without_cookie_is_harmless(client):
    resp = client.delete("/v1/auth/session")
    assert resp.status_code == 204


def test_session_created_and_revoked_are_audited(client, owner):
    client.post("/v1/auth/session", json={"token": launch_token()})
    client.delete("/v1/auth/session")
    events = client.get("/v1/audit?limit=10", headers=owner).json()
    actions = [e["action"] for e in events]
    assert "session_created" in actions
    assert "session_revoked" in actions


def test_ws_ticket_mint_requires_auth(client):
    assert client.post("/v1/auth/ws-ticket").status_code == 401


def test_ws_ticket_single_use_authenticates_ws(client, owner):
    from starlette.websockets import WebSocketDisconnect

    minted = client.post("/v1/auth/ws-ticket", headers=owner)
    assert minted.status_code == 200, minted.text
    ticket = minted.json()["ticket"]
    assert ticket.startswith("wst_")

    # First presentation authenticates the handshake
    with client.websocket_connect(f"/v1/ws/studio?ticket={ticket}") as ws:
        assert ws.receive_json()["type"] == "handshake"

    # Single-use: replaying the same ticket fails closed
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/v1/ws/studio?ticket={ticket}"):
            pass


def test_ws_ticket_via_session_cookie(client):
    from starlette.websockets import WebSocketDisconnect

    resp = client.post("/v1/auth/session", json={"token": launch_token()})
    session_token = resp.json()["token"]

    # Cookie alone authorizes ticket mint (header-less browser path)
    jar = TestClient(app)
    jar.cookies.set(SESSION_COOKIE, session_token)
    minted = jar.post("/v1/auth/ws-ticket")
    assert minted.status_code == 200, minted.text
    ticket = minted.json()["ticket"]

    # The ticket resolves to the session principal on the WS handshake
    with jar.websocket_connect(f"/v1/ws/studio?ticket={ticket}") as ws:
        assert ws.receive_json()["type"] == "handshake"

    # A bogus ticket with no other credential fails closed. (With a live
    # session cookie the handshake still succeeds — cookie auth is the
    # designed fallback, exercised above.)
    anon = TestClient(app)
    with pytest.raises(WebSocketDisconnect):
        with anon.websocket_connect("/v1/ws/studio?ticket=wst_bogus"):
            pass
