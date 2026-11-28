# Credential Management

> What credentials exist, where they live, and the rules that bind them.

## Inventory

| Credential | Used for | Storage today | Target |
|---|---|---|---|
| Launch token | local owner API | process env (printed by `keelway dev`) | same |
| Named API tokens `keelway_` | local API, CI | SHA-256 hash at rest | same — correct |
| Pairing codes `keelway_pair_` / phone tokens | mobile pairing | hash + TTL at rest | same — correct |
| Model provider keys | BYOM inference | user-managed config | **OS secure storage** (Keychain / libsecret / DPAPI) via the desktop shell |
| Git vendor creds | repo ops | user's git config/ssh | user's domain — we don't store |
| Keelway account credential | Mode B/C/D (future) | — | scoped device cert, OS secure storage |
| Licence certs | seat entitlements | signed cert file local | same — correct (verify-only key in repo) |
| `EARLY_ACCESS_*` | intake webhook | Vercel env (`sensitive`) | same |

## Rules

1. Private keys for licence signing never enter the repo — only public
   verify keys (`licence_keys.py`). Signing runs on an isolated machine.
2. Raw tokens are shown once at mint; only hashes persist.
3. Credentials never appear in tapes, logs, error output, or diffs —
   enforced by `env_scrub.py` + `redact.py` + `error_disclosure.py`.
4. No manual credential transfer: pairing uses codes; future cloud auth
   uses device flow / deep-link — users never paste secrets between surfaces.
5. Provider keys are the user's — Keelway infrastructure never holds them.
