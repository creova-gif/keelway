# Product Capability Registry

> Live capability ledger. Status scale: **VERIFIED** (exercised with
> evidence) · **IMPLEMENTED** (code exists, unproven) · **PARTIAL** ·
> **MISSING** · **BLOCKED** · **FAILED**. Evidence: verify-keelway run
> 2026-11-28, artifacts `/tmp/keelway-evidence-prod044`.

## Identity & auth

| Capability | Status | Evidence |
|---|---|---|
| Accountless install/run | VERIFIED | isolated launch → workspaces 200, Home hydrated |
| Launch token (owner) | VERIFIED | doctor `authGateOwnedByUs` |
| Named tokens, 5 roles | VERIFIED | auditor minted; `viewer` correctly rejected |
| Phone pairing ceremony | VERIFIED | code→redeem→phone token, 30d expiry |
| Phone route scoping | VERIFIED | 403 off-allowlist; 200 whoami/runs/merkle |
| Unauthenticated gate | VERIFIED | 401 on `/v1/platform/overview` |
| Keelway account | MISSING | by design — no shipped capability needs it |
| SSO/OIDC | MISSING | deferred (founder); website labels `(roadmap)` |

## Execution & governance

| Capability | Status |
|---|---|
| Local agent runtime | IMPLEMENTED (session in earlier sprints) |
| P-10 three-tier gates | IMPLEMENTED (P-10 suites green) |
| Air-gap egress refusal | IMPLEMENTED (`AirGapViolationError` 403) |
| Merkle tape / receipts | VERIFIED (merkle root 200 via phone token) |
| Parallel agents / worktrees | IMPLEMENTED (runner + git worktree isolation) |
| Remote execution | MISSING (Mode C — do not market) |

## Licensing & billing

| Capability | Status | Evidence |
|---|---|---|
| Entitlement cert verify | VERIFIED | 13/13 tests; live refusal |
| keygen/issue/install CLI | VERIFIED | argparse wiring exercised |
| Fail-closed empty trust | VERIFIED | live `NO_TRUSTED_KEY_REFUSAL` |
| Production signing key | VERIFIED | ceremony executed; pub key in `TRUSTED_LICENCE_KEYS` |
| Paid tier activation | VERIFIED | `creova` ENTERPRISE cert (100 seats) installed → `ACTIVE` |
| Subscription billing rail | MISSING | modeled in `subscription.py` only |

## Surfaces

| Surface | Status |
|---|---|
| CLI | VERIFIED (bench + doctor + entitlements) |
| Dev-app (12 views) | VERIFIED (hydrated, Home screenshot) |
| Mobile pairing API | VERIFIED (token scoping); device UX BLOCKED (MOB-006) |
| Desktop app | MISSING → Sprint 02 Tauri feasibility approved |
| Cloud control plane | MISSING |
| web-next marketing | VERIFIED-honest (post-SSO-label fix) |
| Early-access intake | VERIFIED-live (webhook → HMAC receiver → Neon store; env configured) |

## Model ecosystem

| Capability | Status |
|---|---|
| Local inference adapters (Ollama/vLLM) | IMPLEMENTED (OPEN_WEIGHT_DEPLOYMENT docs + tests) |
| Frontier BYOK adapters | IMPLEMENTED (hybrid suites green) |
| Provider data-residency labeling | IMPLEMENTED (`responses_routes.py` boundary field) |
| Hosted inference | MISSING |
| Cost ledger | IMPLEMENTED (`PrivacyPreservingMeter`, cost docs) |
