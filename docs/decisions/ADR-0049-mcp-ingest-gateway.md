# ADR-0049 — MCP Ingest Gateway (`POST /mcp`): Governed Inbound Tool Calls

**Status:** Accepted
**Date:** 2026-12-19
**Deciders:** Devin (implementation), J. Mafie (sponsor)

## Context

Keelway has been an MCP *client* only: `MCPProtocolServer` serves stdio
read-only workspace tools, and `/v1/platform/mcp/call` invokes federated
servers outbound. External systems that need to file *governed* work on
Keelway — starting with Attestline's `attestline handoff` bridge — had no
server-side endpoint: the bridge's documented contract (`tools/call` on
`{url}/mcp` with `-32000`/`-32004`/`-32005` denial codes) pointed at a
gateway that did not exist.

The design question was where inbound MCP calls should land. Options:
proxy to `/v1/tasks` (a thin HTTP shim), run the agent-run loop directly
(`POST /v1/agent/run` semantics — wrong: a handoff *files* work, it does
not run an agent), or mount a real JSON-RPC server endpoint on the app's
own task ledger with protocol-level governance.

## Decision

`POST /mcp` is a streamable-HTTP transport over the existing
`MCPProtocolServer`, registered in `core/api/mcp_gateway_routes.py` and
mounted in `core/main.py`. Three boundaries are deliberately distinct:

1. **Authentication is transport-level.** `current_principal` guards the
   route — an invalid bearer token is HTTP 401, same as every `/v1/*`
   surface. Phone-role tokens stay confined to `PHONE_ROUTES`.
2. **Authorization is protocol-level.** Role checks run *inside* the tool
   handler, so denials return JSON-RPC error objects — `-32000`
   policy_denied, `-32004` budget_exceeded (checked against
   `settings.max_cost_per_task_usd`), `-32005` reserved for future
   synchronous-approval tools — instead of HTTP failures that collapse
   distinct governance outcomes into one transport error.
3. **Ingested tasks are born gated.** `tasks__create_task` creates a real
   `TaskRecord` in `awaiting_approval` — not `created`, not `running`. The
   P-10 human gate is the existing `/v1/tasks/{id}/transition` path, which
   already requires `approve_tier3` and audits every decision. Dispatch
   means *accepted into the governed queue*, never *executing*.

The bridge's `task` payload (artifact identity, spec body, attrs, evidence
links) is stored verbatim on `TaskRecord.payload` with the W3C
`traceparent`; each evidence link also becomes a `keelway_evidence` row
classified by its external kind — never `VERIFIED`, because upstream
claims are honestly unverified on arrival.

`MCPJSONRPCError` was added to `core/orchestration/mcp.py` so tool-level
governance failures emit real JSON-RPC `error` objects rather than
`isError` results — which clients correctly read as *completed* calls that
failed, not *refused* calls.

## Consequences

- `attestline handoff REQ-x` against a running Keelway produces a real
  `awaiting_approval` task with evidence rows and a trace-correlated audit
  entry — verified live 2026-12-19 (trace `270eef95…`, plus an
  auditor-token `-32000` denial).
- New inbound tools register on the same server factory
  (`_build_ingest_server`) without new transport code; the request-scoped
  build keeps `principal`/`traceparent`/db closures free of global state.
- `record_audit` must run *before* the request session opens writes —
  its own committed transaction deadlocks against SQLite otherwise
  (ordering mirrors the `require()` dependency).
- SSE (`GET /mcp`) is intentionally unimplemented: bridges only POST.
