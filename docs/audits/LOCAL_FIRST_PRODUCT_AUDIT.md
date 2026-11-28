# Local-First Product Architecture Audit — KEEL-PROD-043

> **Date**: 2026-11-28 · **Status**: COMPLETE (audit) · **Scope**: product architecture,
> developer access, authentication, onboarding, distribution and commercial strategy.
> Every claim below is labeled **[VERIFIED]** (checked against code on `main`),
> **[PARTIAL]** (exists but incomplete), **[PROPOSED]** (design, not built), or
> **[MISSING]** (does not exist).

## 1. What exists today — verified inventory

| Surface | State | Evidence |
|---|---|---|
| **Local runtime** (FastAPI + SQLite WAL) | [VERIFIED] | `core/api`, `core/storage`, `keelway/`, `keelway_core/` — agent lifecycle, tool execution, model routing, Merkle flight recorder, cryptographic receipts, event streaming, MCP integration |
| **CLI** | [VERIFIED] | `cli.py` + `keelway/cli/main.py` + ~20 `core/cli_*.py` modules (`doctor`, `chat`, `memory`, `eval`, `token create`, `pair`, `dev`) |
| **Dev App** ("Unified 12-View") | [VERIFIED] as local web UI | `dev-app/` Vite+React prototype, bundled into `core/dev_app_dist` — served by the local server; **not a desktop shell** |
| **Desktop application** | [MISSING] | No Electron, Tauri or native shell anywhere in the repo (searched `tauri.conf.json`, `electron` deps) |
| **CLI distribution** | [VERIFIED] | `Formula/keelway.rb` Homebrew formula, v1.1.0, installs from git tag |
| **Mobile companion** | [VERIFIED] | `mobile/` Expo 58 "Mission Control" — pairs to a local server via `POST /v1/auth/pair` phone-role token |
| **Website** | [VERIFIED] | `web-next/` Next.js on Vercel (`kora-sable.vercel.app`) — marketing + `/signup` + `/api/early-access` |
| **Local identity/auth** | [VERIFIED] | `core/security/auth.py`: launch token (owner), named API tokens (`keelway_` prefix, SHA-256-hashed at rest), pairing codes → phone-role tokens scoped to `PHONE_ROUTES` |
| **Keelway Cloud accounts** | [MISSING] | No account system, no user DB, no SSO/OIDC, no password or session model. The website's magic-link form posts to `/api/early-access`, which forwards to a **private intake webhook** (`EARLY_ACCESS_WEBHOOK_URL`) — it is a waitlist, not authentication |
| **Tier/quota model** | [PARTIAL] | `core/platform/subscription.py`: 5 tiers (community / BYOM $15 / Pro $29 / enterprise / marketplace 85-15) + deterministic quota engine — policy only, no payment rail |
| **Offline licensing** | [PARTIAL] | `core/billing/entitlements.py`: Ed25519-signed offline entitlement certificates, grace periods, seat limits, replay-protected billing webhooks. **`licence_keys.TRUSTED_LICENCE_KEYS` is empty → every licence check refuses (fail-closed). Nothing can be licensed yet** |
| **Self-host / enterprise deploy** | [VERIFIED] | `deploy/` helm, k8s, terraform; `core/cluster/postgres_adapter` — `keelway_tenant_budgets`, tenant-scoped audit chain |
| **SDKs / ecosystem** | [VERIFIED] | `sdk/` (`@keelway/sdk`, zero-dep), `keelway-go`, `core/sdk`, `extensions/`, `core/plugins`, `core/khub` |
| **Security model** | [VERIFIED] | `core/security/`: `airgap.py` (`AirGapViolationError` → 403), `rbac.py` (5 roles), `approval_rules.py` (three-tier autonomy), `merkle_audit.py`, `sandbox` (seatbelt/bwrap), `telemetry.py`, `env_scrub.py`, `error_disclosure.py`, `origin.py` |

## 2. Answers to the primary strategic questions

**What is a user registering for?** Today there is no registration.
The `/signup` magic-link form adds an email to the private-preview waitlist
(`web-next/src/app/api/early-access/route.ts` → `EARLY_ACCESS_WEBHOOK_URL`,
fail-closed 503 when unconfigured). Nothing is provisioned.

**Which developer tools become available?** All of them without any account:
CLI (`brew install`), local runtime, dev-app UI, mobile pairing. Every
verified capability runs against the local server.

**Are agents executed locally or remotely?** Locally, always. There is no
remote execution infrastructure. Inference is hybrid: local open-weight via
Ollama/vLLM or frontier APIs via the user's own keys (`docs/architecture/
HYBRID_AI_ARCHITECTURE.md`).

**Can users access local functionality without an account?** Yes — that is
the only mode that exists. The launch token is printed by `keelway dev`;
no identity is ever asked for.

**Does the web application duplicate the desktop application?** Neither is a
desktop app. `web-next` is a marketing site; `dev-app` is the local web UI.
There is no duplication problem today, but the dev-app *is* the candidate
UI layer for a future desktop shell (see `docs/engineering/
DESKTOP_DISTRIBUTION.md`).

**Which functionality requires Keelway infrastructure?** None currently.
Only the website intake webhook is Keelway-hosted. Everything else runs
against the user's own machine or their self-hosted cluster.

**Why should a user create an account?** Today: to join the private-preview
waitlist for Keelway Cloud. Once cloud exists: hosted inference, remote
execution, sync, teams — see `docs/product/ACCOUNT_REQUIREMENTS.md`.

**Which capabilities should generate recurring revenue?** Seat tiers
(BYOM/Pro) and enterprise already modeled in `subscription.py`; offline
licence certs already modeled in `entitlements.py`. Analysis in
`docs/product/FEATURE_ENTITLEMENTS.md`.

## 3. Architectural inconsistencies vs local-first positioning

1. **No desktop shell.** Positioning says "Download Keelway" implies a
   desktop app; the dev-app is browser-served. Recommended: wrap the existing
   local UI in Tauri (see `docs/engineering/DESKTOP_DISTRIBUTION.md`) —
   do NOT build a second UI.
2. **"Cloud" ahead of "local" in narrative only.** The site already leads
   with self-hosted install on `/signup`; keep Cloud behind "private
   preview" until a control plane exists (`docs/product/WEBSITE_STRATEGY.md`).
3. **Monetization is fail-closed.** `TRUSTED_LICENCE_KEYS = {}` means every
   licence check refuses. That is correct security behavior but means no
   paid tier is sellable until a signing ceremony is run on an isolated key
   machine (`docs/product/FEATURE_ENTITLEMENTS.md` §5).
4. **No account boundary defined.** The three identity domains (machine
   tokens, provider keys, future Keelway account) must stay separate —
   specified in `docs/architecture/IDENTITY_ARCHITECTURE.md`.
5. **Two UI surfaces risk drifting.** `dev-app` (local) and any future cloud
   control plane must share KDS tokens/components — rule in
   `docs/product/PRODUCT_ECOSYSTEM.md` §6.

## 4. Recommended architecture (summary)

- **Runtime is canonical.** Desktop, CLI, dev-app UI and mobile are all
  clients of the same local server (`ADR-0045` single API authority already
  enforces this). Keep it.
- **Accountless-by-default.** Mode A (local-only) requires zero accounts,
  zero network. Provider keys are the user's own, stored via OS secure
  storage (keychain) — never in the Merkle tape.
- **Keelway account = Mode B/C/D credential only.** Required for hosted
  inference, remote execution, sync, org admin — never for local files,
  local agents, or local models.
- **Offline-first licensing.** Pro/BYOM entitlements via Ed25519 offline
  certificates (infrastructure already written), refreshed opportunistically,
  grace-period on expiry — never a hard cloud check to run local features.

## 5. Implementation roadmap (release-critical)

| # | Item | Gate |
|---|---|---|
| 1 | Licence signing ceremony → populate `TRUSTED_LICENCE_KEYS` | Owner (key machine) |
| 2 | Tauri shell around `core/dev_app_dist` (Mode A distribution) | Eng |
| 3 | Desktop onboarding journey per `docs/product/ONBOARDING_OFFBOARDING.md` | Eng |
| 4 | Keelway Cloud identity (magic-link → device tokens) per `docs/architecture/IDENTITY_ARCHITECTURE.md` | Product decision: SSO direction (draft `docs/product/SSO_MULTITENANCY_DIRECTION.md`) |
| 5 | Remote execution (Mode C) | Blocked on 4 |
| 6 | `EARLY_ACCESS_WEBHOOK_URL` value | Owner |

## 6. Beta-readiness assessment

**Local product**: near-beta. Runtime, CLI, dev-app, mobile pairing all
verified in CI; the missing pieces for a public "download" story are a
desktop shell (or an explicit decision to ship CLI+dev-app only for beta)
and the licence signing key.

**Cloud product**: pre-alpha. There is intentionally nothing to ship until
the SSO/multi-tenancy direction is decided.

See `docs/engineering/BETA_RELEASE_CHECKLIST.md` for the verification matrix.
