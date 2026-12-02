# Security Review — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Scope: `dev-app/` + the auth/API surface it touches.
> Builds on `docs/engineering/SECURITY_STANDARDS.md` and AGENTS.md §6 invariants.

## Remediated this program

### SEC-068 — Token-in-URL (was P0, PR #390)

**Before**: `?token=` read live from `location.search` on every API call → propagated into fetch query strings, WS URL, browser history, server access logs.

**After**:
- `bootstrapStudioAuth()` captures `?token=` once → `sessionStorage` → `history.replaceState` strips it **before first render completes**.
- `POST /v1/auth/session` trades launch token (request body, never query) for a 12h `keelway_sess_` token + `HttpOnly; SameSite=Strict` cookie.
- All `?token=` query appends removed from 13 fetch clients; auth via `Authorization` header or cookie.
- WS connect awaits the exchange, then connects clean via cookie.
- `DELETE /v1/auth/session` revokes; `token_from_headers` reads the cookie; session tokens flow through `ApiTokenRecord` (role-preserving, TTL'd, audited `session_created`/`session_revoked`).

**Verified**: backend `tests/test_auth_session.py` 7/7 + auth suite 32/32; frontend 202/202; live drill — 68 `/v1/*` calls, **0 with `token=`**; uvicorn access log clean; cookie-only whoami 200 → revoke → 401.

## Security invariants check (AGENTS.md §6)

| Invariant | Status |
|---|---|
| Privacy fail-closed (air-gap → local models only) | ✅ `AirGapViolationError` 403; `StatusBarEgress` surfaces egress mode honestly |
| Credential redaction (no keys in tapes/logs/errors/commits) | ✅ enforced server-side; frontend sends tokens via header/cookie only; `early-access-security.test.ts` covers |
| Execution sandbox (Seatbelt/bubblewrap) | ✅ onboarding reports honestly (seatbelt ✓ / bubblewrap warned on this host) |
| Three-tier autonomy gate | ✅ P-10 card + `/v1/agent/quorum-approve` for Tier-3 |
| Merkle audit integrity | ✅ hash-chained ledger; Record view exposes inclusion proofs |

## Residual risks (documented, not hidden)

| Risk | Severity | Note |
|---|---|---|
| ~~WS fallback to `?token=` if session exchange fails~~ **RESOLVED (KEEL-SEC-069)** | — | `POST /v1/auth/ws-ticket` mints a single-use 60s `wst_` ticket; the dev-app WS connect sends `?ticket=` or no query (HttpOnly cookie rides the handshake). `?token=` remains server-side for non-browser clients only; mint failure fails closed, never leaks a credential. |
| Session token in `sessionStorage` | Low | Readable by JS (needed for WS auth before cookie). HttpOnly cookie is primary; sessionStorage is fallback for header-less paths. Consider `sessionStorage` → memory-only after WS connect. |
| No CSP/security-headers audit of `/app` | Medium | FastAPI static serving — verify `Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy` on the app route. |
| No dependency-vulnerability scan in CI for `dev-app` | Medium | `npm audit` not wired into `ci.yml` for the frontend workspace. |
| Error disclosure | Low | `ViewErrorBoundary` + diagnostics avoid stack traces to UI; server errors surface generic messages. |

## Frontend-specific checks

- **Path allowlist**: `agentLoopApi` throws on any non-`/v1/agent*` path — prevents client-side API surface expansion.
- **Input validation**: `routing.ts` bounds `q` length/charset, validates `status` against enum, `seq` numeric — no injection via URL params.
- **No `dangerouslySetInnerHTML`** in remediated surfaces; agent output rendered as text.
- **No secrets in repo**: `?token=` never committed; fixtures are test-env only.

## §22 gate status

"No unresolved critical security vulnerabilities" — **no known criticals**; token-in-URL (the last P0) is remediated and live-verified. Medium residuals above are queued, not blocking.
