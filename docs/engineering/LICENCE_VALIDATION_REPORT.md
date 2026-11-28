# Licence Validation Report

> KEEL-PROD-044 Sprint 03 evidence. Scope: the Ed25519 entitlement
> certificate system (`core/billing/entitlements.py`,
> `core/billing/licence_keys.py`, `cli.py entitlements`). Execution date
> 2026-11-28. **Uses a test signing key — the production ceremony is still
> founder-gated (see LICENCE_KEY_CEREMONY_RUNBOOK.md).**

## E2E activation matrix (isolated storage, test key) — 10/10 PASS

| # | Check | Result |
|---|---|---|
| 1 | `generate_signing_key` → `load_signing_key` roundtrip | PASS |
| 2 | Issue PRO cert (25 seats, `remote_execution`, `sso`, 30d) | PASS |
| 3 | `register_certificate` with trusted test key → `ACTIVE` | PASS |
| 4 | Fresh `EntitlementManager` reloads persisted cert → `ACTIVE` | PASS |
| 5 | `check_feature_access('remote_execution')` → granted | PASS |
| 6 | `check_feature_access('marketplace')` → denied: *"not permitted under PRO tier"* | PASS |
| 7 | Tampered cert (org_id mutated post-sign) → `INVALID_SIGNATURE` | PASS |
| 8 | Expired cert → `EXPIRED` | PASS |
| 9 | Cert signed under unknown key-id → `UNKNOWN_SIGNING_KEY` | PASS |
| 10 | Empty trust store (prod default) → `no trusted licence signing key … refused` | PASS |

Corroborating: unit suite 13/13 (`test_licence_signing.py`,
`test_entitlements_and_sbom.py`); live `cli.py entitlements install` on a
fake cert → `Licence refused` (fail-closed on the shipping default
`TRUSTED_LICENCE_KEYS = {}`).

## Findings (honest scope)

1. **Gating is storage/CLI-level, not request-path.** Features are not
   denied per-request by entitlement — `/v1/entitlements/status` is a
   read-only status surface. Per-request feature gating (402/403 on
   non-entitled capability) is a Sprint-03 remainder if the commercial
   model needs it; today nothing is sold, so nothing is enforced that
   shouldn't be. Do not market "enforcement" — market "verified licence
   state".
2. Tier ceiling exists: `check_feature_access` applies a tier→feature
   ceiling in addition to the cert allowlist (PRO cert cannot enable
   `marketplace`). Correct behavior, worth documenting in sales material.
3. Grace/offline window: status endpoint reports
   `offline_grace_days_remaining` (14-day window from `issued_at`) —
   cert semantics verified, wall-clock grace behavior not yet exercised
   over real elapsed time.

## Ship-gate implication

Local-first product ships honestly with the current system **once the
founder ceremony produces a trusted key**; entitlement enforcement on
feature paths is required only before gating paid features.
