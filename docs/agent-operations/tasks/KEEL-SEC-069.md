# KEEL-SEC-069 — Single-use WS tickets eliminate `?token=` handshake fallback

| Field | Value |
|---|---|
| Status | READY_FOR_REVIEW |
| Priority | P0 (v1.0 release checklist #3) |
| Branch | `feat/sec-069-ws-ticket` |
| Program | Frontend Engineering, UX Remediation & Production Readiness V2.0 (§15 security) |
| Stacked on | `feat/app-110-e2e-suite` (PR #403) |

## Objective

SEC-068 removed `?token=` from every REST call and the page URL, but `connectStudioWebSocket` still fell back to `?token=<session-or-launch-token>` in the WS URL whenever the session exchange had not completed or had failed. A credential in a WS URL lands in browser history, proxy/server logs, and `Referer`-adjacent surfaces — the same leakage class SEC-068 closed for REST. This slice removes the fallback entirely.

## Design

Browsers cannot set headers on a WebSocket upgrade, so the session cookie alone cannot be re-presented as an explicit query credential — but it *does* ride the handshake automatically (same-origin, `SameSite=Strict`). The residual need is an explicit query credential for clients that cannot rely on the cookie. Solution: **single-use, 60-second tickets**.

1. `POST /v1/auth/ws-ticket` (authenticated via the normal `current_principal` path — cookie or `X-Studio-Token`/`Authorization` header) mints `wst_<48-hex>` bound to the caller's presented credential, TTL 60s, single-use. Audited as `ws_ticket_minted`.
2. `/v1/ws/studio` resolves auth in order: `?ticket=` (consumed once via `consume_ws_ticket`) → legacy `?token=` (retained server-side for non-browser API clients; the dev-app no longer sends it) → `token_from_headers` (cookie/header, rides the handshake).
3. `connectStudioWebSocket` awaits `studioSessionReady()`, POSTs `/v1/auth/ws-ticket`, then connects with `?ticket=` — or with **no query at all** if minting fails (cookie still authenticates; otherwise the handshake fails closed 1008 rather than leaking a credential).

## Changes

### Backend

- `core/api/auth_routes.py` — `_ws_tickets` store (monotonic-expiry, lazy sweep), `consume_ws_ticket()`, `POST /v1/auth/ws-ticket`.
- `core/api/routes.py` — WS endpoint consumes `?ticket=` before falling back to `?token=`/headers.

### Frontend

- `dev-app/src/lib/api.ts` — `mintWsTicket()` helper; WS connect uses `?ticket=` or empty query; `?token=` fallback and now-unused `studioSessionActive()` removed.

## Tests

- `tests/test_auth_session.py` (+3 tests → 10 total): mint requires auth (401); ticket authenticates WS handshake and is **single-use** (replay fails closed); cookie-authenticated mint works and bogus ticket fails closed.
- `tests/test_auth.py`, `tests/test_studio_api.py` — 44 passed (existing `?token=` WS paths still supported server-side).
- `dev-app` tsc clean; `tokens-and-badges` WS suite 17/17.

## Known limitations

- Ticket store is in-process memory — a multi-worker deployment would need a shared store (Redis) or sticky routing; acceptable for the single-process local/desktop deployment model (ADR-0047/0049).
- Server still accepts `?token=` for non-browser clients; deprecating it server-side is a separate decision (would break CLI/SDK WS consumers).
- If both ticket mint and cookie auth are unavailable, the WS simply fails closed — no degraded credential-in-URL path remains.
