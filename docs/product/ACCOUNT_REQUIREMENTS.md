# Account & Identity Requirements

> Capability → identity matrix. Three separate identity domains — keep them
> separate: (1) **machine identity** (local tokens, exists), (2) **provider
> identity** (user's own model/git vendor accounts, exists), (3) **Keelway
> account** (cloud, does not exist yet).

## 1. Capability → account matrix

| Capability | Keelway account needed? | Identity used | Internet? | Data stored |
|---|---|---|---|---|
| Install + run CLI/runtime | No | launch token (auto, `keelway dev`) | No | local SQLite |
| Open dev-app workspace | No | launch token | No | local |
| Local inference (Ollama/vLLM) | No | none | No | local |
| BYOM inference (frontier APIs) | No | user's provider key | Yes → provider | key in OS secure store; requests egress to provider |
| Agent exec, approvals, audit, receipts | No | machine tokens / roles | No | local Merkle tape |
| Mobile pairing | No | pairing code → phone token | LAN to server | scoped token, hashed |
| Git provider integration | No | user's git vendor auth | Yes → git host | vendor creds (user-managed) |
| Skills/extensions from khub | No (local) | — | optional | local |
| Licence activation (Pro/BYOM seats) | Key, not login | offline licence cert (Ed25519) | No for check; optional refresh | cert locally |
| Cloud waitlist | email intake | magic-link (preview) | Yes | intake webhook only |
| Hosted inference (future) | Yes | Keelway account + device token | Yes | account + usage remotely |
| Remote execution (future) | Yes | account + workspace grant | Yes | remote workspace |
| Sync (future) | Yes | account | Yes | chosen scope remotely |
| Org admin / SSO (future) | Org-issued | IdP (OIDC) | Yes | per policy |
| Billing (future) | Yes | account | Yes | billing processor |

## 2. Why an account (when one finally exists)

An account is justified only when it buys something the local machine
cannot provide: **metered hosted inference, remote compute, cross-device
sync, team/org administration, billing**. None of these ship yet — which is
why there is no registration flow.

## 3. Local profiles (accountless)

For Mode A, identity needs are already met: role-scoped API tokens
(`keelway_…`, hashed at rest) act as *local principals* — per-human audit
attribution is a Mode-B enhancement (named principals, option B in the SSO
draft), not an account.

## 4. Auth architecture (current) — `core/security/auth.py`

- **Launch token**: printed by `keelway dev` or `KEELWAY_API_TOKEN`; owner role.
- **Named tokens**: `keelway token create` / `POST /v1/auth/tokens`; SHA-256
  at rest; role-scoped (5 roles in `rbac.py`).
- **Pairing codes**: `POST /v1/auth/pairing-codes` → `keelway_pair_…` code,
  redeemed once at `POST /v1/auth/pair` → phone-role token, expiring,
  hard-scoped to `PHONE_ROUTES` (verified: 403 outside the allowlist).
- No passwords, no sessions, no cookies, no user table — by design.

## 5. Cloud auth (proposed)

- Magic-link or OIDC → Keelway account → **device authorization grant**
  (OAuth 2.0 Device Flow or browser redirect back to `keelway://` deep
  link, already registered for mobile pairing).
- Cloud issues a *scoped device credential* the local runtime stores; the
  local server keeps enforcing its own token model on top — two-layer,
  so revoking cloud access cannot lock the user out of Mode A.
- Never require manual credential transfer; never hold provider keys in
  the Keelway account.
- Disconnect flow signs the device out and downgrades to Mode A — local
  projects untouched (`docs/product/ONBOARDING_OFFBOARDING.md`).
