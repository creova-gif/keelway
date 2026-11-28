# ADR-0047 — Local-first product surfaces and identity domains

**Status**: Accepted (audit ratified) · **Date**: 2026-11-28 · **Task**: KEEL-PROD-043

## Decision

1. **One runtime, many clients.** The local FastAPI+SQLite runtime remains
   the single execution engine (reaffirming ADR-0045). CLI, dev-app, mobile,
   and any future desktop shell are API clients — no parallel engines.
2. **Accountless-by-default.** Local functionality requires no Keelway
   account. Accounts are required only for capabilities a local machine
   cannot provide (hosted inference, remote compute, sync, org admin,
   billing) — Modes B/C/D in `docs/product/PRODUCT_OPERATING_MODES.md`.
3. **Three separate identity domains** — machine tokens, user provider
   credentials, Keelway account — never merged; cloud auth sits on top of
   local auth so revoking it degrades to Mode A rather than locking users
   out (`docs/architecture/IDENTITY_ARCHITECTURE.md`).
4. **Desktop = shell, not rewrite.** When shipped, the desktop app wraps the
   existing `dev_app_dist` UI in Tauri with the Python runtime as a sidecar
   (`docs/engineering/DESKTOP_DISTRIBUTION.md`). No parallel UI, no Electron.
5. **Offline licensing over online checks.** Paid seats verify via Ed25519
   offline certs (`core/billing/entitlements.py`); a cloud outage never
   freezes local work.

## Consequences

- Website leads with install, not signup (WEBSITE_STRATEGY).
- No Mode-C marketing until remote execution exists.
- Licence signing key ceremony is the single unblock for paid tiers.
- Enterprise/SSO direction stays an open product decision (SSO draft doc);
  Mode-D identity is designed to accept OIDC later without re-architecture.

## Alternatives considered

- *Mandatory cloud account at install* — rejected: violates positioning,
  adds zero user value for local work.
- *Electron desktop* — rejected: memory/surface cost, no benefit over Tauri
  for a webview-served UI.
- *Online licence checks* — rejected: couples local work to Keelway uptime.
