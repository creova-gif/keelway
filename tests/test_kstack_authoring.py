"""Custom-skill authoring: /v1/kstack/skills/validate + /author endpoints
and authored-skill durability across registry restarts."""

import asyncio

from httpx import ASGITransport, AsyncClient

import core.kstack
from core.kstack.registry import KStackRegistry
from core.main import app


VALID_SKILL = """---
name: kestrel/custom-report
version: 1.2.0
role: reviewer
description: Test-authored skill for custom reporting.
permissions:
  - read
inputs:
  goal: free-text objective
outputs:
  report: free-text result
---

Summarize the given goal into a short report.
"""


def _swap_registry(monkeypatch, tmp_path):
    reg = KStackRegistry(storage_dir=tmp_path / "kstack")
    monkeypatch.setattr(core.kstack, "kstack_registry", reg)
    return reg


def test_validate_endpoint_reports_contract(monkeypatch, tmp_path):
    _swap_registry(monkeypatch, tmp_path)

    async def _run():
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            r = await client.post(
                "/v1/kstack/skills/validate", json={"content": VALID_SKILL}
            )
            assert r.status_code == 200
            body = r.json()
            assert body["valid"] is True
            assert body["errors"] == []
            assert body["skill"]["name"] == "kestrel/custom-report"
            assert body["skill"]["role"] == "reviewer"
            assert len(body["skill"]["digest_sha256"]) == 64

    asyncio.run(_run())


def test_validate_endpoint_reports_errors(monkeypatch, tmp_path):
    _swap_registry(monkeypatch, tmp_path)

    async def _run():
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            r = await client.post(
                "/v1/kstack/skills/validate", json={"content": "no frontmatter"}
            )
            assert r.status_code == 200
            body = r.json()
            assert body["valid"] is False
            assert body["errors"]
            assert body["skill"] is None

    asyncio.run(_run())


def test_author_endpoint_registers_and_persists(monkeypatch, tmp_path):
    reg = _swap_registry(monkeypatch, tmp_path)

    async def _run():
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            r = await client.post(
                "/v1/kstack/skills/author", json={"content": VALID_SKILL}
            )
            assert r.status_code == 200
            body = r.json()
            assert body["name"] == "kestrel/custom-report"
            assert len(body["digest_sha256"]) == 64

    asyncio.run(_run())

    skill = reg.get_skill("kestrel/custom-report")
    assert skill is not None
    persisted = tmp_path / "kstack" / "imported" / "kestrel_custom-report.md"
    assert persisted.exists()
    assert "custom reporting" in persisted.read_text()

    # Restart durability: a fresh registry over the same storage dir reloads it.
    reg2 = KStackRegistry(storage_dir=tmp_path / "kstack")
    reloaded = reg2.get_skill("kestrel/custom-report")
    assert reloaded is not None
    assert reloaded.instructions.startswith("Summarize")


def test_author_endpoint_rejects_invalid_source(monkeypatch, tmp_path):
    reg = _swap_registry(monkeypatch, tmp_path)

    async def _run():
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            r = await client.post(
                "/v1/kstack/skills/author",
                json={"content": "---\nrole: bogus\n---\n\n"},
            )
            assert r.status_code == 422
            assert "validation" in r.json()["detail"].lower()

    asyncio.run(_run())
    assert reg.get_skill("unnamed-skill") is None
    assert not (tmp_path / "kstack" / "imported").exists()
