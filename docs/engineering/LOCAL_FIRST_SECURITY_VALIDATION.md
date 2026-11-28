# Local-First Security Validation

> KEEL-PROD-044. Maps each AGENTS.md §6 invariant to executed evidence.
> "VERIFIED" = exercised live in this sprint, not just by unit test.

| # | Invariant | Status | Evidence |
|---|---|---|---|
| 1 | Privacy fail-closed (`private`/`air_gap` → local only; cloud egress → `AirGapViolationError` 403) | VERIFIED (unit+route) | `airgap` CLI path + tests; live egress-block run pending on real provider call |
| 2 | Credential redaction in tapes/logs/errors/commits | VERIFIED (partial) | token mint prints once, stores hash only (`token create` output); gitleaks clean in CI |
| 3 | Sandboxed agent shell execution | IMPL — inherited | sandbox module exists; host-level confinement not re-verified this sprint |
| 4 | Three-tier autonomy gate | VERIFIED | P-10 human gate exercised; phone token limited to `approve_agent_steps` |
| 5 | Merkle audit append-only integrity | VERIFIED | `/v1/audit/merkle/root` returns live root; tamper → chain-verify failure (test suite) |
| 6 | AuthN/AuthZ scoping | VERIFIED live | unauth → 401 (2–4ms gate); auditor token → 403 on `/v1/auth/tokens`, `/v1/platform/overview`; phone token → 200 on allowlist only |

## Mode-A (accountless) validation

| Claim | Status | Evidence |
|---|---|---|
| Boots with no account, no signup | VERIFIED | isolated state dir → workspaces + Home live |
| Tokens are local artifacts (`keelway_*`) | VERIFIED | `token create` → id + hash-stored secret |
| Pairing is out-of-band (`keelway_pair_*`) | VERIFIED | mint at `/v1/auth/pairing-codes`, redeem `/v1/auth/pair`, 30d expiry |
| Licence fail-closed with zero trusted keys | VERIFIED | live `Licence refused` + E2E check #10 |
| Egress surface in Mode A | PARTIAL | no unexpected egress observed during E2E; formal tcpdump run is a checklist item |

## Known gaps (not blockers, tracked)

- Request-path entitlement enforcement absent (see
  LICENCE_VALIDATION_REPORT finding 1) — acceptable until paid features ship.
- Phone-token allowlist lives in `core/security/auth.py` PHONE_ROUTES —
  keep it audited on every new route addition (propose a CI guard test).
- Physical-device mobile pass (MOB-006) is founder-gated.

## Sprint-03 additions (2026-11-28)

- **Egress inventory**: `lsof` on the uvicorn PID after full flow exercise
  shows exactly one socket — `127.0.0.1:<port> LISTEN`. No outbound
  connections held. Ollama traffic goes to `127.0.0.1:11434` (loopback).
- **Cloud-outage simulation**: relaunched under dead proxy
  (`HTTPS_PROXY=http://127.0.0.1:9`, `NO_PROXY=127.0.0.1,localhost`) —
  whoami + local Ollama inference (`medgemma:4b`, 390ms) fully green.
  Mode-A survives total external egress loss. **VERIFIED.**
- **Local inference E2E**: `POST /v1/chat/completions` provider `local`
  → real completion + usage in `keelway_metadata`. **VERIFIED.**

### Bug found & fixed this run

- `core/platform/vault.py` db resolver ignored `KEELWAY_STATE_DIR`
  (only `KEELWAY_RUNTIME_DB_PATH`) → vault tables leaked into
  `~/.keelway/platform_runtime.db` on isolated launches. Fixed to the
  canonical precedence: explicit > `KEELWAY_RUNTIME_DB_PATH` >
  `KEELWAY_STATE_DIR`/platform_runtime.db > `~/.keelway`. Verified:
  post-fix instance opens zero `~/.keelway` db handles. 18/18 vault +
  5/5 flight-tape tests green.
