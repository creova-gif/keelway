# KEEL-PROD-043 — Local-first product architecture, access, auth & monetization audit

## Status: COMPLETED

Full multidisciplinary audit of repo vs local-first positioning. Deliverables:

- `docs/audits/LOCAL_FIRST_PRODUCT_AUDIT.md` — verified/stub/missing
  inventory, strategic-question answers, inconsistencies, roadmap, beta
  readiness
- `docs/product/PRODUCT_ECOSYSTEM.md` — surface map + responsibility matrix
- `docs/product/LOCAL_FIRST_STRATEGY.md` — vocabulary + 8 scored principles
- `docs/product/PRODUCT_OPERATING_MODES.md` — Modes A–D vs reality
- `docs/product/ACCOUNT_REQUIREMENTS.md` — capability→identity matrix
- `docs/product/FEATURE_ENTITLEMENTS.md` — monetization + entitlement matrix
- `docs/product/WEBSITE_STRATEGY.md` — CTA/claim policy (site ~80% aligned)
- `docs/product/ONBOARDING_OFFBOARDING.md` — journeys + offboarding matrix
- `docs/architecture/IDENTITY_ARCHITECTURE.md` — 3 identity domains
- `docs/architecture/DATA_FLOW_ARCHITECTURE.md` — flows + egress points
- `docs/security/PERMISSION_MODEL.md`, `CREDENTIAL_MANAGEMENT.md`,
  `DATA_OWNERSHIP.md`
- `docs/engineering/DESKTOP_DISTRIBUTION.md` — Tauri recommendation +
  phased rollout; `BETA_RELEASE_CHECKLIST.md` — verification matrix
- `docs/decisions/ADR-0047-local-first-product-surfaces.md`

## Key verified findings

- Desktop app does NOT exist (no Electron/Tauri) — dev-app is the local web
  UI; Tauri wrap recommended.
- No Keelway account system exists or is needed for any shipped capability;
  `/signup` = waitlist intake only (fail-closed private webhook).
- `TRUSTED_LICENCE_KEYS = {}` → all licence checks fail closed; paid tiers
  unsellable until the owner runs the signing ceremony.
- Auth = machine tokens (launch/named/phone pairing) — correct scope for
  Mode A; two-layer cloud identity designed for Modes B–D.
- Runtime/CLI/dev-app/mobile/SDK surfaces verified; cluster self-host
  (tenant budgets + audit) verified; remote execution & sync absent
  (Mode C, don't market).

## Gates handed to owner

Licence key ceremony; `EARLY_ACCESS_WEBHOOK_URL`; MOB-006 device pass;
SSO direction decision; desktop-build go/no-go for beta.
