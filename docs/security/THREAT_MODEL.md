# Keelway Threat Model — Local Control Plane

> KEEL-COMP-001 WS-N. STRIDE-lite assessment of the local API/runtime
> surface → current control → honest state. Complements
> `PERMISSION_MODEL.md`, `CREDENTIAL_MANAGEMENT.md`, and
> `package-c-fail-closed.md`.

## Assets

- **API launch token / scoped API keys** — bearer credential for all `/v1` routes.
- **Tenant payloads & conversations** — sovereign data; must never egress to cloud providers when flagged private/air-gap.
- **Flight-recorder tapes & Merkle audit ledger** — integrity evidence; tampering breaks the hash chain.
- **Operator workspace filesystem** — repos, dotfiles, local secrets the agent can touch.
- **Signed builtin manifests** — skill/agent catalog integrity.

## Threats → controls

| # | Threat | Vector | Control | State |
|---|--------|--------|---------|-------|
| T1 | Credential capture | `?token=`/`?share=` credentials in URLs leak via access logs, browser history, `Referer` | Single-use 60s `?ticket=` (`POST /v1/auth/ws-ticket`); `deny_query_token` setting rejects `?token=` on all stream endpoints; dev-app strips launch `?token=` into sessionStorage + Bearer | [PARTIAL] — `?token=` still accepted by default for compat; `?share=` observer tokens remain query-scoped |
| T2 | Cross-site request forgery | Browser page on another origin driving the local API | `origin_allowed()` check on WS + SSE stream endpoints; session cookie `httponly`, `samesite="strict"` | [VERIFIED] |
| T3 | SSRF via operator-configured hooks | Malicious MCP/webhook URL reaching internal hosts | `_BLOCKED_SSRF_HOSTS` loopback/metadata blocklist + URL validation in `core/platform/rbac_webhooks.py`, `mcp_registry.py` | [VERIFIED] |
| T4 | Path traversal | Workspace/file endpoints escaping the configured root | `resolve_safe_path` containment checks; MCP registry subpath blocking | [VERIFIED] |
| T5 | Secret leakage into logs/tapes | API keys landing in flight tapes, audit events, error payloads | `core/security/firewall.py` DLP scanner + inline-key redaction in tape/audit writers; `env_scrub` for subprocess env | [VERIFIED] |
| T6 | Prompt injection → tool abuse | Adversarial content steering the agent to dangerous tool calls | Prompt-injection scoring in `firewall.py`; Tier-3 actions require human approval nonce; unified policy engine gates every governed action | [PARTIAL] — heuristic, not a guarantee |
| T7 | Supply-chain tampering | Modified builtin skills/agents, malicious package pins | `require_signed_manifests` + `verify_manifest` on builtins; `keelway.lock` + `scripts/check_python_lock.sh`; SBOM generation | [VERIFIED] |
| T8 | Session token theft / replay | Stolen ticket or token replayed to stream endpoints | WS/SSE tickets are single-use, 60s TTL, consumed-on-read; session cookie httponly+strict-samesite | [VERIFIED] |
| T9 | Sandbox escape via tool exec | Tool/shell calls reaching outside the worktree | seatbelt (macOS) / bubblewrap (Linux) / docker exec isolation; `--dangerous` mode is explicit opt-in | [VERIFIED] |
| T10 | Audit tampering | Rewriting history to hide actions | `HashChainedGovernanceAuditLog` append-only hash chain; `verify_chain` on read paths | [VERIFIED] |

## Explicitly out of scope / known residual

- **Local physical access**: an attacker with the operator's OS account can read sessionStorage and the hashed-token file; mitigation is OS-level (FileVault, account lock).
- **`?token=` compat window**: until `deny_query_token` defaults true, stream clients may still send query credentials. Set `DENY_QUERY_TOKEN=1` to close.
- **Injection scoring is best-effort**: T6 reduces risk; it cannot prove an agent won't be steered. Tier-3 gating is the hard boundary.
- **DoS on the local API**: no rate limit on local stream connects (authenticated-only); operator LAN is assumed trusted for availability, not for authority.

## Verification hooks

- `GET /v1/platform/security/spec` — machine-readable scoring of this model (`keelway.security-spec/v1`).
- `pytest tests/test_security_spec.py tests/test_auth.py` — ticket lifecycle, origin enforcement, spec scoring.
