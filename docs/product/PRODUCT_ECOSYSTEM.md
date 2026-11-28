# Keelway Product Ecosystem

> Canonical surface map. Companion to `docs/audits/LOCAL_FIRST_PRODUCT_AUDIT.md`.
> Labels: **[VERIFIED]** built & exercised · **[PARTIAL]** exists, incomplete ·
> **[PROPOSED]** designed, not built · **[MISSING]** absent.

## 1. Surfaces

### Keelway Runtime — the canonical engine [VERIFIED]

`core/` + `keelway/` + `keelway_core/`. FastAPI server over SQLite WAL.
Owns: agent lifecycle, tool execution, model routing (hybrid open-weight +
frontier), local memory (`keelway memory`), context, permissions,
sandboxing (seatbelt/bwrap), execution history (Merkle flight recorder +
crypto receipts), event streaming (SSE), MCP integration, skill/extension
execution (`core/khub`, `core/plugins`, `extensions/`).

**There is one runtime.** Desktop, CLI, dev-app and mobile are clients —
no parallel execution engines (per `ADR-0045` single API authority).

### Keelway CLI [VERIFIED]

`cli.py`, `keelway/cli/main.py`, `core/cli_*.py`. Terminal interface to the
runtime: `dev`, `doctor`, `chat`, `memory`, `eval`, `token`, `pair`,
sandbox/eval/harness/diagnostics commands. Distributed via Homebrew
(`Formula/keelway.rb`, v1.1.0). Users: terminal-first developers, CI/CD.

### Keelway Dev App [VERIFIED — local web UI]

`dev-app/` (Vite+React "Unified 12-View") → `core/dev_app_dist`, served by
the local server. Local repository/workspace UI: agents, chat, home
overview, execution drawers, approvals (P-10 gates), permissions, audit
ledger. **This is the desktop candidate UI** — it is not yet wrapped in a
native shell.

### Keelway Desktop [MISSING — proposed wrapper]

No Electron/Tauri/native binary exists. Strategy: wrap `core/dev_app_dist`
+ bundled runtime in Tauri — see `docs/engineering/DESKTOP_DISTRIBUTION.md`.
Responsibilities when shipped: everything the dev-app does plus install,
update, OS integration (keychain, notifications, deep links `keelway://`).

### Keelway Mobile [VERIFIED — companion only]

`mobile/` Expo 58 Mission Control. Read/act on a *paired* local server:
approvals, sessions, receipts. Not a standalone product — pairs via
`POST /v1/auth/pair` into a phone-role token scoped to `PHONE_ROUTES`.

### Keelway Cloud [MISSING — private-preview concept]

Does not exist beyond the waitlist intake (`/api/early-access` → private
webhook). Proposed responsibilities ONLY: accounts, hosted inference,
remote execution, sync, billing, team/org admin. Spec in
`docs/architecture/IDENTITY_ARCHITECTURE.md` §5 and
`docs/product/PRODUCT_OPERATING_MODES.md`.

### Keelway Self-Host / Cluster [VERIFIED]

`deploy/` (helm, k8s, terraform) + `core/cluster/` (postgres adapter,
`keelway_tenant_budgets`, tenant audit chain). The enterprise sovereign
path — customer-owned infra, not Keelway Cloud.

### Developer Ecosystem [VERIFIED]

`sdk/` (`@keelway/sdk` zero-dep), `keelway-go`, `core/sdk`, MCP servers,
`core/khub` skills, `extensions/`, `examples/`, `openapi.json`,
`docs/agent-operations` board. Marketplace tier modeled
(`subscription.py` 85/15) — [PARTIAL], no commerce rail.

## 2. Responsibility matrix

| Capability | Runtime | CLI | Dev App | Desktop | Mobile | Cloud |
|---|---|---|---|---|---|---|
| Agent execution | owns | drives | drives | drives | approve | (remote exec, proposed) |
| Repository access | owns | opens | opens | opens | — | — |
| Model routing | owns | configures | configures | configures | view | hosted inference (proposed) |
| Permissions/approvals | owns (P-10) | approves | approves | approves | approves | — |
| Execution history | owns (Merkle) | reads | reads | reads | reads | export (proposed) |
| Accounts | — | — | — | — | — | owns (proposed) |
| Billing/entitlements | enforces (offline certs) | activates | shows tier | shows tier | — | billing (proposed) |
| Sync | — | — | — | — | — | owns (proposed) |

## 3. Interop contracts

- **CLI ↔ dev-app ↔ mobile**: all speak the same `/v1/*` API to the same
  runtime (`ADR-0045`). Sessions, config, providers, skills and history are
  shared because they live in one SQLite store — no sync needed for
  simultaneous use; the server serializes access (WAL).
- **Credentials**: provider keys and tokens are runtime-side; clients never
  hold raw provider credentials (mobile holds only its scoped phone token).
- **Conflicting state**: last-writer-wins per resource inside the runtime;
  P-10 gates are single-approval (first approve/reject settles the gate).

## 4. Web application role (audit §13 decision)

- `web-next/` stays **marketing + docs + account portal (future)**.
- The dev-app is the **local web interface** — it must NOT be re-hosted as
  a cloud app. A future "browser workspace" for remote execution is a
  separate Mode-C surface and is not committed.
- Avoid duplicating the dev-app feature set in the cloud portal; the portal
  owns account/billing/org only.

## 5. Commercial model per surface

| Surface | Model | Status |
|---|---|---|
| Community core (runtime+CLI+dev-app) | Apache-2.0, free, accountless | [VERIFIED] |
| BYOM / Pro seats | $15 / $29 per seat-mo, offline licence certs | [PARTIAL] — signing key empty |
| Enterprise | Sovereign VPC/self-host, contract | [PARTIAL] — deploy exists |
| Keelway Cloud | Hosted inference + remote exec, usage-based | [MISSING] |
| Marketplace | 85/15 creator split | [PARTIAL] — modeled, no rail |
| Mobile companion | Bundled with the paired server's tier | [VERIFIED] |

## 6. Design-drift rule

Every UI surface (dev-app, future desktop shell, future cloud portal,
website) consumes `dev-app/tokens.css` KDS tokens — no independent visual
identity (per `ADR-0046` KDS foundation and `DESIGN.md`).
