"""KEEL-COMP-001 WS-N — security program spec + stream token transport tests."""
from __future__ import annotations

import pytest
from fastapi import HTTPException, WebSocketException
from fastapi.testclient import TestClient

from core.api import auth_routes
from core.api.auth_routes import consume_ws_ticket
from core.api.routes import _stream_token
from core.config import settings
from core.main import app
from core.security.auth import launch_token
from core.security.security_spec import SECURITY_CAPABILITIES, security_spec


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_security_spec_scores_all_capabilities() -> None:
    spec = security_spec()
    assert spec["schema"] == "keelway.security-spec/v1"
    assert len(spec["capabilities"]) == len(SECURITY_CAPABILITIES) == 12
    for cap in spec["capabilities"]:
        assert cap["capability"] in SECURITY_CAPABILITIES
        assert cap["status"] in ("supported", "partial", "unsupported")
        assert cap["substrate"] and cap["evidence"], f"{cap['capability']} must carry evidence"
    summary = spec["summary"]
    assert summary["total"] == 12
    assert summary["supported"] + summary["partial"] + summary["unsupported"] == 12
    # Honest scoring: token_transport stays partial while ?token=/?share= remain
    assert spec["capabilities"][0]["capability"] == "token_transport"
    assert spec["capabilities"][0]["status"] == "partial"


def test_security_spec_endpoint() -> None:
    with TestClient(app) as client:
        if settings.auth_required:
            assert client.get("/v1/platform/security/spec").status_code == 401
        res = client.get("/v1/platform/security/spec", headers=bearer(launch_token()))
        assert res.status_code == 200
        body = res.json()
        assert body["schema"] == "keelway.security-spec/v1"
        assert body["summary"]["total"] == 12


def test_stream_token_prefers_ticket_then_header_then_query(monkeypatch) -> None:
    monkeypatch.setattr(settings, "deny_query_token", False)

    # ticket wins over everything
    auth_routes._ws_tickets["wst_test1"] = ("ticket-tok", float("inf"))
    assert _stream_token({"ticket": "wst_test1", "token": "query-tok"}, {"authorization": "Bearer head-tok"}) == "ticket-tok"
    # header wins over query
    assert _stream_token({"token": "query-tok"}, {"authorization": "Bearer head-tok"}) == "head-tok"
    # legacy query fallback preserved when flag is off
    assert _stream_token({"token": "query-tok"}, {}) == "query-tok"
    # expired/unknown ticket falls through to header/query
    assert consume_ws_ticket("wst_does-not-exist") is None
    assert _stream_token({"ticket": "wst_does-not-exist", "token": "query-tok"}, {}) == "query-tok"


def test_stream_token_denies_query_when_flag_set(monkeypatch) -> None:
    monkeypatch.setattr(settings, "deny_query_token", True)
    with pytest.raises(HTTPException) as exc:
        _stream_token({"token": "query-tok"}, {})
    assert exc.value.status_code == 400
    with pytest.raises(WebSocketException):
        _stream_token({"token": "query-tok"}, {}, websocket=True)
    # header + ticket paths unaffected by the flag
    assert _stream_token({"token": "q"}, {"authorization": "Bearer head-tok"}) == "head-tok"
