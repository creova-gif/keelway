# KEEL-SEC-068 — Session exchange replaces `?token=` URL credentials

| Field | Value |
|---|---|
| Status | READY_FOR_REVIEW |
| Priority | P0 |
| Branch | `feat/sec-068-session-exchange` |
| Program | Frontend Engineering, UX Remediation & Production Readiness V2.0 (§15 security / local sovereignty) |
| Stacked on | `feat/app-105-platform-zero-demo` (PR #386) |

## Objective

The dev-app read `?token=` live from `location.search` on **every** API call (`getStudioToken()`), then propagated it into API `Authorization`/`X-Studio-Token` headers *and* `?token=` query strings across 13 fetch clients plus the WebSocket URL. That left the launch credential in browser history, copied links, screenshots, referrer headers, and server access logs — the exact leakage class §15 of the program targets. The legacy studio surface (`core/studio/assets/studio.js`) already captured-and-stripped the param once; the React app had regressed.

## Design

Session exchange, mirroring the legacy pattern:

1. `bootstrapStudioAuth()` (called in `main.tsx` before render) captures `?token=` → `sessionStorage` → `history.replaceState` strips it from the URL immediately → async `POST /v1/auth/session`.
2. Backend trades the launch/API token (request **body**, never query) for a 12h session token (`keelway_sess_` prefix), persisted as a normal `ApiTokenRecord` so revocation/TTL/audit are uniform. Returned once in the JSON body for header use **and** set as `HttpOnly; SameSite=Strict; Path=/; Max-Age=43200` cookie so header-less clients (WebSocket handshake, future SSE) authenticate without URL credentials.
3. `token_from_headers` learns to read the `keelway_session` cookie; `principal_for_token` resolves session-prefixed tokens like any other API token (role preserved — an engineer session cannot exceed engineer permissions).
4. `DELETE /v1/auth/session` revokes the session token record and clears the cookie. `session_created`/`session_revoked` audit events emitted.
5. All `?token=` query appends removed from the 12 platform API clients + `agentLoopApi.buildUrl`; the WS connect awaits `studioSessionReady()` then omits `?token=` when the cookie session is active (falls back to the legacy param only if the exchange failed — degraded but functional).

## Changes

### Backend

- `core/security/auth.py` — `SESSION_PREFIX`, `SESSION_COOKIE`, `SESSION_TTL`, `session_token()`/`create_session_token()` helpers; cookie lookup in `token_from_headers`; session-token resolution in `principal_for_token`.
- `core/api/auth_routes.py` — `POST /v1/auth/session` (`SessionCreateRequest`/`SessionResponse`), `DELETE /v1/auth/session`; imports `Request`/`Response`, `session_token`/`create_session_token`.

### Frontend

- `dev-app/src/lib/api.ts` — `bootstrapStudioAuth()`, `studioSessionReady()`, `studioSessionActive()`, `exchangeStudioSession()`; `getStudioToken()` prefers the sessionStorage-captured credential; `connectStudioWebSocket` defers connect until the exchange settles and drops `?token=` when cookie auth is active.
- `dev-app/src/main.tsx` — calls `bootstrapStudioAuth()` before render.
- `dev-app/src/lib/agentLoopApi.ts` + 12 `platform*Api.ts` clients — `?token=` query appends removed; header auth unchanged.

### Tests

- `tests/test_auth_session.py` (new, 7 tests) — exchange issues scoped session + HttpOnly/SameSite=Strict cookie; session token works via `Authorization` header and cookie alone; bad/missing token → 401/422; role preserved (engineer session cannot mint owner tokens); TTL ≈12h; `DELETE` revokes token + clears cookie; create/revoke audited.
- Frontend assertions migrated from URL-token to `Authorization`-header checks across 9 phase test files + `unified-10view-platform` + `tokens-and-badges` (WS socket creation now awaited via `vi.waitFor` since connect is deferred until the exchange settles).

## Acceptance criteria

- [x] `?token=` never persists in `location.search` after boot (stripped via `replaceState` before first render completes).
- [x] No `?token=` query string is appended to any `/v1/*` fetch URL or the WS URL when the session exchange succeeds.
- [x] Session credential is `HttpOnly; SameSite=Strict`, 12h TTL, revocable, role-preserving, and audited.
- [x] Backend: 32/32 auth tests pass (`test_auth.py` + `test_auth_session.py`).
- [x] Frontend: `tsc --noEmit` clean, vitest 197/197, `core/dev_app_dist` rebuilt.

## Known limitations / follow-ups

- If the session exchange **fails**, the WS falls back to `?token=` in the WS URL (necessary for functionality; WS URLs are not written to browser history but do appear in server access logs — documented for SECURITY_REVIEW).
- `sessionStorage` keeps the credential for the tab session; clearing site data or tab close ends it. The 12h session token itself is the durable credential.
- Live verify-keelway drill of the exchange against a running daemon still pending (queued with the resume-UI drill).
