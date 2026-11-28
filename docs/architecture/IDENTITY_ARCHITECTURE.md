# Identity Architecture

> Three identity domains — deliberately non-overlapping. Implementation today
> covers domain 1 fully and domain 2 partially; domain 3 is designed, not built.

## Domain 1 — Machine identity [VERIFIED]

The local runtime's principals (`core/security/auth.py`):

| Principal | Minted by | Scope | Storage |
|---|---|---|---|
| Launch token | `keelway dev` / `KEELWAY_API_TOKEN` | owner role | process env |
| Named API token `keelway_…` | `keelway token create`, `POST /v1/auth/tokens` | 1 of 5 roles (`rbac.py`) | SHA-256 hash only |
| Pairing code `keelway_pair_…` | `POST /v1/auth/pairing-codes` | one-time redeem at `/v1/auth/pair` | hash, TTL'd |
| Phone token | redeem pairing code | `PHONE_ROUTES` allowlist | hash, expiring |

Properties: no user table, no passwords, no cookies/sessions; principals are
capability-scoped, and the Merkle tape binds actions to `token_id` for
attribution.

## Domain 2 — Provider identity [VERIFIED]

User's own vendor credentials: model providers (Anthropic/OpenAI/etc.),
Ollama/vLLM endpoints, git hosts. Owned entirely by the user's relationship
with that vendor — Keelway never brokers, proxies, or marks up these calls.
Storage: OS secure storage where available, else user-managed config —
never in the flight tape (`env_scrub.py`, `redact.py` enforce).

## Domain 3 — Keelway account [PROPOSED]

Required only for Mode B/C/D capabilities (see
`docs/product/ACCOUNT_REQUIREMENTS.md`). Design:

```
user ──magic-link / OIDC──▶ Keelway identity service
        │
        ▼  device authorization (OAuth device flow OR browser→keelway:// redirect)
local runtime ◀── scoped device credential (JWT/cert, short-lived + refresh)
        │
        ▼  still enforces domain-1 token model for all local APIs
```

Key invariants:
- **Two-layer auth**: cloud credential unlocks cloud features; local API
  calls still use domain-1 tokens. Revoking cloud access degrades to Mode A —
  it can never lock a user out of their own machine.
- **IdP for Mode D**: OIDC SSO for sovereign installs is the enterprise
  path (direction draft `docs/product/SSO_MULTITENANCY_DIRECTION.md` —
  recommendation B→C: named local principals now, OIDC when enterprise
  demand is real).
- **No credential passthrough**: provider keys never transit or rest on
  Keelway infra.
- **API access**: named domain-1 tokens already cover CI/automation; cloud
  API keys (when they exist) follow the same hash-at-rest discipline.
