# KEEL-MCP-121 — MCP Ingest Gateway (`POST /mcp`) for Attestline Handoff

- **Status**: COMPLETED
- **Agent**: Devin
- **Date**: 2026-12-19
- **Branch**: `feature/keel-mcp-ingest`

## Objective

Attestline's `handoff` bridge POSTs MCP `tools/call` JSON-RPC to
`{ATTESTLINE_KEELWAY_URL}/mcp` and expects the `-32000`/`-32004`/`-32005`
governance error contract. No such endpoint existed — Keelway consumed
external MCP servers but exposed none. Build the real gateway so the
attestline→keelway handoff produces a governed task, not a stub.

## Changes

- `core/orchestration/mcp.py` — new `MCPJSONRPCError` (code/message/data);
  `tools/call` emits it as a JSON-RPC `error` object instead of an
  `isError` result (which callers read as a completed call).
- `core/api/mcp_gateway_routes.py` (new) — `POST /mcp` streamable-HTTP
  transport: single/batch messages, notifications → 202, parse errors →
  `-32700`, 2 MiB body cap. Per-request `MCPProtocolServer` with
  `tasks__create_task`: pydantic task validation → `-32602`; role without
  `execute_agent` → `-32000`; budget above `max_cost_per_task_usd` →
  `-32004`; success creates `TaskRecord` in `awaiting_approval` + real
  `keelway_evidence` rows (classified by external kind, never VERIFIED) +
  `mcp_ingest` audit event + studio broadcast. W3C `traceparent` carried
  through payload for tape correlation.
- `core/main.py` — router mounted.
- `tests/test_mcp_gateway.py` (new) — 8 tests: auth 401, initialize,
  tools/list, gated task + evidence rows, `-32000` (auditor), `-32004`,
  `-32601`/`-32602`, `-32700`/202-notification, batch.
- `docs/decisions/ADR-0049-mcp-ingest-gateway.md` (new).

## Tests & evidence

- `pytest tests/test_mcp_gateway.py tests/test_api.py tests/test_auth.py tests/test_audit_chain.py` — **40 passed**.
- Live E2E vs attestline `.venv` binary (isolated verify-keelway instance,
  :60369): `attestline handoff REQ-b940a7 --org-id demo` → `dispatched`,
  trace `270eef95d6644428a84d7931a8ca883b`; `GET /v1/tasks` shows
  `awaiting_approval` + `mcp_ingest` payload; `keelway_evidence` has 2 rows;
  `keelway_audit_events` records the `mcp_ingest` allow with the trace;
  the artifact side stamps `handoff.status=dispatched` + a
  `keelway:<trace>` external link. Auditor-role token → `-32000` →
  attestline receipt `policy_denied`, exit 1.

## Handoff record

- **TASK ID**: KEEL-MCP-121
- **CURRENT STATUS**: COMPLETED
- **BRANCH**: `feature/keel-mcp-ingest`
- **NEXT**: merge to main; publish `tasks__create_task` name to
  Attestline ops (`ATTESTLINE_KEELWAY_TOOL=tasks__create_task`,
  `ATTESTLINE_KEELWAY_URL`, `ATTESTLINE_KEELWAY_TOKEN` — a minted
  engineer-role token, not the launch token).
