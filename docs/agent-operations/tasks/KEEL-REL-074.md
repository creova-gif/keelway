# KEEL-REL-074 — Deploy/config accuracy: health probes, audit DB path, env template

**Status**: READY_FOR_REVIEW
**Agent**: Devin
**Date**: 2026-12-30
**Branch**: `fix/keel-ops-config-accuracy`

## Objective
Phase D fixes for three deploy-accuracy defects found in the Phase B
engineering audit — cases where configuration *looked* correct but the
code did not honor it, or probes reported healthy while the service was
actually degraded.

## Defects fixed

| # | Defect | Fix |
|---|---|---|
| 1 | `Dockerfile` HEALTHCHECK probed `/` (Studio HTML on the governance app) — reports healthy while the audit DB is down | New `GET /healthz` on `keelway.api.app` probes the audit store via `SELECT 1`; HEALTHCHECK now targets it |
| 2 | `KEELWAY_DB_PATH` env var set in Dockerfile + compose but `SHARED_AUDIT_STORE = SQLiteAuditStore("keelway_audit.db")` hardcoded the path — the audit chain silently wrote to ephemeral container FS instead of the `/data` volume | `SQLiteAuditStore` default now resolves `KEELWAY_DB_PATH`; explicit `db_path` arg still wins |
| 3 | `env.example`/`​.env.example` documented ~10 dead vars (`GOOGLE_API_KEY`, `*_MODEL`, `NVIDIA_API_KEY`, `LOCAL_MODEL_*`, `DEFAULT_MODEL*`) — a user following the template configures nothing real | Rewrote the provider section with the names the adapters actually resolve (`GEMINI_API_KEY`, `OLLAMA_BASE_URL`, `DEFAULT_LOCAL_MODEL`, `LOCAL_API`); documented `KEELWAY_DB_PATH` |

## Design decisions
- `/healthz` mounted on the app, **not** the `/v1` router — orchestrator
  probes (Docker HEALTHCHECK, k8s) must not depend on API versioning.
- `SQLiteAuditStore.check_health()` added as a public probe so the HTTP
  layer doesn't reach into `_get_connection()`.
- Compose: `keelway-platform` gets its own probe (`:7420/health` — the
  core app's real check) since the image HEALTHCHECK targets :8000;
  `keelway-runner` daemon disables the inherited probe (no HTTP
  listener); `keelway-control-plane` intentionally inherits the image
  HEALTHCHECK.

## Files modified
- `keelway/api/app.py` — `/healthz` route + `datetime`/`SHARED_AUDIT_STORE` top-level imports
- `keelway/api/routes.py` — `SHARED_AUDIT_STORE = SQLiteAuditStore()` (env-aware default)
- `keelway/audit/store.py` — `KEELWAY_DB_PATH` env resolution + `check_health()`
- `Dockerfile` — HEALTHCHECK → `/healthz`
- `docker-compose.yml` — platform healthcheck override, runner disable
- `env.example`, `.env.example` — dead vars replaced with real names; `KEELWAY_DB_PATH` documented (files kept byte-identical)
- `tests/test_governance_healthz.py` — NEW: 4 tests (probe response, env honored, explicit-arg precedence, default unchanged)
- `tests/test_dockerfile_and_early_access_security.py` — healthcheck-target assertions

## Tests executed & evidence
- `pytest tests/test_governance_healthz.py tests/test_dockerfile_and_early_access_security.py tests/test_audit_store.py tests/test_audit_export.py tests/test_end_to_end_workflow.py` — **17 passed in 13.24s**
- `pytest tests/test_audit_chain.py tests/test_github_webhooks.py tests/test_m6_fault_injection_and_perf.py tests/test_mcp_bridge.py tests/test_migrations.py tests/test_package_a_safety_negatives.py tests/test_package_c_fail_closed.py tests/test_quarantine.py tests/test_runner_daemon.py` — **76 passed in 31.71s**
- `ruff check` on all touched files — clean
- `mypy keelway/api/app.py keelway/api/routes.py keelway/audit/store.py` — no issues (3 files)
- All under the canonical locked venv (`/tmp/keel-locked-venv`, `requirements.lock`)

## Known limitations
- No docker build was executed locally (no daemon-verified image); probe
  correctness is pinned by the new file-content regression tests and the
  route-level TestClient tests.
- P3 env-drift check (suite sensitivity to stale httpx) remains
  documented-only, as scoped in Phase B.
