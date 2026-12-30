"""Regression gates for KEEL-REL-074 deploy/config accuracy fixes.

Covers:
- `GET /healthz` on the governance app (`keelway.api.app`) reports a real
  audit-store probe (SELECT 1) instead of a shallow HTTP-up check.
- `SQLiteAuditStore()` honors the `KEELWAY_DB_PATH` environment variable that
  Dockerfile/docker-compose set — previously dead config that silently sent
  the audit chain to ephemeral container storage.
"""

from __future__ import annotations

import os

from starlette.testclient import TestClient

from keelway.api.app import app
from keelway.audit.store import SQLiteAuditStore


def test_healthz_reports_audit_store_probe() -> None:
    client = TestClient(app)
    resp = client.get("/healthz")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "keelway-governance"
    assert body["audit_store_connected"] is True
    assert "audit_db_path" in body


def test_audit_store_honors_keelway_db_path_env(tmp_path, monkeypatch) -> None:
    target = tmp_path / "data" / "audit.db"
    target.parent.mkdir(parents=True)
    monkeypatch.setenv("KEELWAY_DB_PATH", str(target))
    store = SQLiteAuditStore()
    assert store.db_path == str(target)
    assert os.path.exists(store.db_path)


def test_audit_store_explicit_path_beats_env(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KEELWAY_DB_PATH", str(tmp_path / "env.db"))
    explicit = tmp_path / "explicit.db"
    store = SQLiteAuditStore(db_path=str(explicit))
    assert store.db_path == str(explicit)


def test_audit_store_default_path_unchanged_without_env(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("KEELWAY_DB_PATH", raising=False)
    monkeypatch.chdir(tmp_path)
    store = SQLiteAuditStore()
    assert store.db_path == "keelway_audit.db"
