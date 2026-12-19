"""Tests for the MCP ingest gateway (`POST /mcp`).

Covers the streamable-HTTP JSON-RPC surface external bridges (e.g.
`attestline handoff`) use: initialize/tools-list/tools-call, the
RBAC-in-protocol denial contract (-32000/-32004/-32601/-32602/-32700),
and the awaiting_approval gate on ingested tasks.
"""

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.security.auth import launch_token

pytestmark = pytest.mark.auth

TOOL = "tasks__create_task"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def owner():
    return bearer(launch_token())


def mint(client, owner, role):
    resp = client.post("/v1/auth/tokens", json={"name": f"{role}-ingest", "role": role}, headers=owner)
    assert resp.status_code == 201, resp.text
    return bearer(resp.json()["token"])


def rpc(method, params=None, req_id="r1"):
    msg = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        msg["params"] = params
    return msg


def task_args(title="Streamline workspace invite flow", budget=None):
    args = {
        "task": {
            "artifact_id": "REQ-b940a7",
            "org_id": "demo",
            "kind": "requirement",
            "title": title,
            "body": "Invite teammates in one step.",
            "product": "billing",
            "attrs": {"rice": {"reach": 100}},
            "evidence": [
                {"kind": "insight", "ref": "INS-b1d58a", "note": "invite friction"},
                {"kind": "external", "ref": "keelway:trace-1"},
            ],
        }
    }
    if budget is not None:
        args["budget_usd"] = budget
    return args


def test_mcp_requires_auth(client):
    resp = client.post("/mcp", json=rpc("initialize", {}))
    assert resp.status_code == 401
    resp = client.post("/mcp", json=rpc("initialize", {}), headers=bearer("keelway_not-real"))
    assert resp.status_code == 401


def test_initialize_and_tools_list(client, owner):
    resp = client.post("/mcp", json=rpc("initialize", {"protocolVersion": "2025-06-18"}), headers=owner)
    assert resp.status_code == 200
    result = resp.json()["result"]
    assert result["serverInfo"]["name"] == "keelway"
    assert result["protocolVersion"] == "2025-06-18"

    tools = client.post("/mcp", json=rpc("tools/list"), headers=owner).json()["result"]["tools"]
    names = {t["name"] for t in tools}
    assert TOOL in names
    schema = next(t for t in tools if t["name"] == TOOL)["inputSchema"]
    assert "task" in schema["required"]


def test_tools_call_creates_gated_task_with_evidence(client, owner):
    traceparent = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"
    resp = client.post(
        "/mcp",
        json=rpc("tools/call", {"name": TOOL, "arguments": task_args()}),
        headers={**owner, "traceparent": traceparent},
    )
    assert resp.status_code == 200, resp.text
    result = resp.json()["result"]
    import json as _json

    payload = _json.loads(result["content"][0]["text"])
    assert payload["state"] == "awaiting_approval"
    assert payload["trace_id"] == "4bf92f3577b34da6a3ce929d0e0e4736"
    assert payload["evidence_links"] == 2

    task_id = payload["task_id"]
    got = client.get(f"/v1/tasks/{task_id}", headers=owner)
    assert got.status_code == 200
    task = got.json()
    assert task["state"] == "awaiting_approval"
    assert task["payload"]["source"] == "mcp_ingest"
    assert task["payload"]["traceparent"] == traceparent
    assert task["payload"]["task"]["artifact_id"] == "REQ-b940a7"

    # Evidence links landed as real keelway_evidence rows, classified EXTERNAL/INSIGHT.
    import asyncio

    from sqlalchemy import select

    from core.storage.database import AsyncSessionLocal
    from core.storage.models import EvidenceRecord

    async def _rows():
        async with AsyncSessionLocal() as db:
            return (
                (await db.execute(select(EvidenceRecord).where(EvidenceRecord.task_id == task_id)))
                .scalars()
                .all()
            )

    rows = asyncio.run(_rows())
    assert {r.source_uri for r in rows} == {"INS-b1d58a", "keelway:trace-1"}
    assert all(r.classification != "VERIFIED" for r in rows)


def test_role_without_execute_agent_gets_policy_denied(client, owner):
    auditor = mint(client, owner, "auditor")
    resp = client.post(
        "/mcp",
        json=rpc("tools/call", {"name": TOOL, "arguments": task_args()}),
        headers=auditor,
    )
    assert resp.status_code == 200
    err = resp.json()["error"]
    assert err["code"] == -32000
    assert err["data"]["reason"] == "policy_denied"


def test_budget_above_guardrail_denied(client, owner):
    resp = client.post(
        "/mcp",
        json=rpc("tools/call", {"name": TOOL, "arguments": task_args(budget=99.0)}),
        headers=owner,
    )
    err = resp.json()["error"]
    assert err["code"] == -32004
    assert err["data"]["reason"] == "budget_exceeded"


def test_unknown_tool_and_invalid_params(client, owner):
    resp = client.post(
        "/mcp",
        json=rpc("tools/call", {"name": "nope__nope", "arguments": {}}),
        headers=owner,
    )
    assert resp.json()["error"]["code"] == -32601

    bad = client.post(
        "/mcp",
        json=rpc("tools/call", {"name": TOOL, "arguments": {"task": {"title": "x"}}}),
        headers=owner,
    )
    assert bad.json()["error"]["code"] == -32602

    short_title = client.post(
        "/mcp",
        json=rpc(
            "tools/call",
            {"name": TOOL, "arguments": task_args(title="ab")},
        ),
        headers=owner,
    )
    assert short_title.json()["error"]["code"] == -32602


def test_parse_error_and_notification(client, owner):
    resp = client.post("/mcp", content=b"not-json{", headers={**owner, "Content-Type": "application/json"})
    assert resp.status_code == 200
    assert resp.json()["error"]["code"] == -32700

    note = client.post("/mcp", json={"jsonrpc": "2.0", "method": "notifications/initialized"}, headers=owner)
    assert note.status_code == 202
    assert not note.content


def test_batch_request(client, owner):
    resp = client.post(
        "/mcp",
        json=[
            rpc("initialize", {}, req_id="b1"),
            rpc("tools/call", {"name": TOOL, "arguments": task_args(title="Batch ingested task")}, req_id="b2"),
        ],
        headers=owner,
    )
    assert resp.status_code == 200
    replies = {r["id"]: r for r in resp.json()}
    assert "serverInfo" in replies["b1"]["result"]
    assert "content" in replies["b2"]["result"]
