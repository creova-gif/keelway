# KEEL-COMP-001 / WS-A — Repository Reality Audit

**Date**: 2026-12-03 · **Agent**: Devin · **Branch evidence**: `feat/comp-001-template-bundles` @ `3ade530` (PR #427 stack)
**Method**: consolidation of verified prior audits (`docs/beta/01_REPOSITORY_AUDIT.md`, `docs/audits/MOAT_M0_SOVEREIGNTY_AUDIT.md`, `docs/audits/RELEASE_READINESS_2026-11-16.md`) plus targeted re-verification of claims against current `core/`, `cli.py`, `sdk/` on the §8 stack. Statuses cite real modules/endpoints; nothing here is doc-trust.

## 1. Surface inventory (all Keelway repos/apps/services in this monorepo)

| Surface | Path | State | Evidence |
|---|---|---|---|
| Product UI (React dev-app) | `dev-app/` → `core/dev_app_dist` | WORKING | 10+ views; build+typecheck green per 01_REPOSITORY_AUDIT |
| Studio console | `core/studio/` | WORKING | generated `studio.css` freshness gate (`make studio-css-check`) |
| Backend API | `core/api/` FastAPI (`core.main:app`) | WORKING | ~30 route modules; REST + SSE; RBAC `Permission` deps |
| Sovereign CLI | `cli.py` (~4k LOC) | WORKING | `agent` (validate/sign/verify/register/list/templates/init/pack/export/unpack/import/**catalog/tpl-export/tpl-install**), `integrations list`, plus pilot/eval/tape/mcp/plugins/hub/etc. |
| Agent runtime | `core/agents/`, `core/orchestration/`, `core/runner/` | WORKING | sandboxed execution (Seatbelt/Bubblewrap/Docker), flight-recorder tapes, self-healing loops |
| Model gateway | `core/models/` | WORKING | registry (5 providers), gateway routing w/ privacy fail-closed, cost ledger, speculative decode |
| Governance plane | `keelway/` (second API surface) | PARTIAL | deployment authority per ADR-0045; separate from `core/` |
| Reference CLI | `keelway_core/` | DEPRECATED | excluded from wheel (KEEL-REL-065) |
| Marketing site | `website/` (Next.js → Vercel `kora-sable`) | WORKING | deployed; early-access intake live |
| V3 site | `web-next/` | IN FLIGHT | tokens-freshness gate vs dev-app |
| Legacy console | `web-console/` | STALE | superseded by dev-app |
| TS SDK | `sdk/typescript` (`@keelway/sdk`) | WORKING | zero runtime deps; platform/cluster/agents namespaces; dist committed |
| Go SDK | `sdk/go` (`keelway-go`) | WORKING | `PlatformService`, `AgentsService`, cluster client |
| Python SDK | `core/sdk/` | WORKING | sync + async clients; platform namespace mirrors TS |
| Mobile companion | `mobile/` (Expo SDK 54) | PARTIAL | pairing flow; device re-verify open |
| Deploy artifacts | `Dockerfile`, `docker-compose.yml`, `deploy/{helm,k8s,terraform}` | UNVERIFIED E2E | no deploy smoke test found (carried from RELEASE_READINESS) |
| Eval harnesses | `evals/`, `evaluations/`, `core/eval/` | WORKING | golden suite (16→22 probes), hybrid benchmark, EVAL-COMPARE-001 CLI |

## 2. Implemented vs simulated vs missing — competitive-relevant domains

| Domain | Status | Evidence / gap |
|---|---|---|
| Agent builder templates → portable signed bundles | **IMPLEMENTED** (PR #427) | `core/agents/template_bundles.py`, `template_catalog.py`, `template_marketplace.py`; `keelway.agent-bundle/v1` round-trips verified Ed25519 |
| Template catalog + marketplace listings | **IMPLEMENTED** | `GET /v1/agent/builder/templates/catalog`, `POST .../export`, `POST .../install`; `keelway-template-*` seeded in `MarketplaceRegistry` |
| Integration registry (harness/model/compute/MCP) | **IMPLEMENTED** | `core/platform/integration_registry.py` — 16 entries, honest-by-construction (only committed code listed); `GET /v1/platform/integrations/catalog` |
| CLI/API/SDK parity for §8 surface | **IMPLEMENTED** | `cli.py agent catalog|tpl-export|tpl-install`, `integrations list`; TS `agents.*`/`platform.listIntegrations`; Go `AgentsService`/`PlatformService`; Python sync+async |
| Harness adapters | **PARTIAL** | 6 adapters declared (`claude_code, codex_cli, cursor, opencode, gemini_cli, hermes_acp` in `core/agents/external/hosts.py`); WS-B spec demands capability discovery/session/tools/cancellation/artifacts — adapter *invocation* verified, full lifecycle spec not yet uniform |
| Compute independence | **PARTIAL** | Docker runner + Seatbelt/Bubblewrap sandboxes real; "self-hosted workers / managed cloud / enterprise infra" providers absent — catalog honestly lists only 3 compute entries |
| Model routing independence | **PARTIAL** | Deterministic local-first policy routing in `core/models/gateway.py`; not outcome-learned (M0 audit gap stands) |
| Emergency shutdown / kill-switch | **IMPLEMENTED** (new since M0) | `GovernanceController.engage_emergency_stop/release_emergency_stop` (`core/security/tenant_governance.py:1208`), persisted + audited; enforced fail-closed in `core/orchestration/agent_loop.py:374,570` |
| Signed package verification on install | **IMPLEMENTED** | `install_template_agent` re-verifies Ed25519 + spec digest + per-file SHA-256 before write; marketplace listings scanner-validated |
| Durable execution / checkpoint-resume | **PARTIAL** | `core/platform/persistence.py`, `execution_stream.py` checkpointing exist; cross-process-death resume unverified (M0) |
| Governed agent learning (outcome→skill) | **MISSING→PARTIAL** | telemetry + shadow distillation exist; no closed outcome-learning loop (M0 gap stands) |
| Multi-agent orchestration | **PARTIAL** | teams dispatch + P-10 quorum exist; WS-F parallel/sequential/supervisor-worker patterns not yet spec'd |
| Sync architecture (local↔cloud) | **PARTIAL** | `mobile/` pairing + `core/orchestration/session_shares.py`; per-entity sync policies (WS-J) not designed |
| Design system v3 / shared tokens | **PARTIAL** | dev-app tokens-freshness gate vs `web-next/`; cross-surface (desktop/cloud/mobile) token unification pending (WS-Q) |
| Zero-demo audit (WS-R) | **NOT STARTED** | every production screen needs real-backend/authz evidence pass |
| Commercial architecture (WS-S) | **PARTIAL** | marketplace settlements (85/15 split, receipts) + subscription tiers exist; checkout/subscriptions/metering depth TBD |
| Evaluation laboratory (WS-T) | **PARTIAL** | golden suite + hybrid benchmark + drift analysis exist; "permanent benchmark framework, comparable across versions" needs formalization |
| Mobile foundation (WS-U) | **PARTIAL** | Expo app + pairing exist; shared API/event/auth/token groundwork now partially present via SDK parity |

## 3. Security posture (verified)

- **Privacy fail-closed**: `privacy_level=="private"`/`air_gap` → local-only routing; `AirGapViolationError` on cloud egress attempts.
- **Credential handling**: launch token + named role tokens (SHA-256 at rest), expiring pairing codes; `PHONE_ROUTES` allowlist.
- **Execution sandbox**: Seatbelt (macOS) / Bubblewrap (Linux) / Docker backends; fail-closed when no backend; scrubbed env, no network by default.
- **Autonomy tiers**: P-10 human-approval gate; dual-human quorum for elevated ops; emergency stop fails closed before all gates.
- **Audit integrity**: Merkle hash-chained audit ledger; inclusion proofs; flight tapes hash-chained.
- **Supply chain**: Ed25519 manifest/package signing; `MarketplaceSecurityScanner` (prompt-injection, exfil hooks, permission scope, secrets); SBOM generation.
- **Template bundles**: export fails closed without configured first-party Ed25519 key (503 at API, `SpecBundleError` at library); import re-verifies signature + digests before any write.

## 4. Deployment blockers (carried + updated)

| # | Blocker | Status |
|---|---|---|
| 1 | `install.sh` → `keelway doctor` clean-machine path untested in CI | OPEN (RELEASE_READINESS J1) |
| 2 | Real vendor harness hook delivery unverified (quota-limited) | OPEN (J2) — `agents setup <host>` one-command flow absent |
| 3 | User-facing tape verification UX (`keelway tape verify`) | PARTIAL — `tape list/verify` CLI exists; Studio deep-link gap may remain |
| 4 | Docker/compose/helm/k8s deploy path never smoke-tested E2E | OPEN |
| 5 | First-party signing key provisioning for template export/install in deployed envs | NEW — endpoints fail closed (503) until `KEELWAY_*` key configured; ops runbook needed |
| 6 | Onboarding email/waitlist runbook for early-access intake | OPEN (J4) |

## 5. Deltas since prior audits (this stack, PR #427)

- Template→signed-bundle→verified-install loop is now real end-to-end (was "round-trip untested" in M0).
- Marketplace seed listings for all 6 built-in templates with `template_ref` linkage.
- Unified integration catalog gives WS-B/WS-C/WS-L an honest inventory to build specs against.
- CLI + TS/Go/Python SDK parity for the full §8 lifecycle.
- Emergency stop confirmed implemented (closes M0 capability #8's "hardest gap").

## 6. Recommended next increments (priority)

1. **WS-B harness adapter spec** — formalize the 6 adapters against the capability interface; the integration catalog is the inventory anchor.
2. **WS-N security program** — threat model pass can reuse §3 posture + add template-bundle supply-chain analysis.
3. **Deployment blocker #5** — signing-key provisioning runbook (small, unblocks §8 in real deployments).
4. **WS-R zero-demo audit** — mechanical but large; pairs naturally with Studio surface work.
