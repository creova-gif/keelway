# KEEL-WEB-060 — Website W3/W4 page set + copy audit (traceability backlog #8)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-web-060-site-reskin`
- **Design source**: Paper page **26 - Website V2** (`p-P-0`) — W3 security/enterprise (`5UR-0`), W4 combined spec board (`5US-0`); `BRAND_STRATEGY_V2.md`; `IMPLEMENTATION_TRACEABILITY.md` §3 item 8; founder tagline decision: **"Your agents. Your infrastructure."** (primary)

## Objective

Complete the W1–W4 website surface: ship the missing W3 (security & sovereignty +
enterprise) and W4 (downloads/status/community) pages, apply the founder-approved
tagline, and run the copy/honesty audit — without touching W5 pricing (still
concept-only).

## What changed

| File | Change |
|---|---|
| `web-next/src/app/security/page.tsx` | **New** — W3: two-zone diagram (LOCAL ZONE never leaves / EXTERNAL gated egress), controls that matter (P-10, receipts, secret hygiene), enterprise SHIPS TODAY vs PLANNED, honest compliance posture. Enterprise list reflects shipped v1.1.0 reality (OIDC HS256+RS256/JWKS, SCIM 2.0, dual-human quorum, OCSF/CEF/JSONL SIEM export); SAML + org-directory sync + central policy console marked PLANNED. |
| `web-next/src/app/downloads/page.tsx` | **New** — honest W4 panel 01: CLI install script + wheel + source (all real, linked to `/install.sh` and GitHub releases w/ SHA256SUMS+SBOM); desktop installers shown as "not yet published" (no signed artifacts exist — honesty rule honored); local web `localhost:8787` + uninstall notes. |
| `web-next/src/app/api/health/route.ts` | **New** — `GET /api/health` → `{status:"ok"}` no-store; the only verifiable hosted probe. |
| `web-next/src/app/status/page.tsx` + `components/site/status-board.tsx` | **New** — W4 panel 04 honest variant: live browser probe of website+API every 30s; local components (desktop/CLI/runtime/local web/update feed) labeled `LOCAL` — "nothing hosted to monitor" rather than fabricated uptime. Incident links → GitHub advisories + changelog. |
| `web-next/src/app/community/page.tsx` | **New** — W4 panel 05 honest variant: GitHub/issues/releases, docs index, security disclosure via advisories+contact, Sorvex Labs link. No Discord (doesn't exist), no paid tier, no invented email addresses. |
| `web-next/src/components/site/header.tsx` | NAV += Security (after Product) + Downloads; order now Product·Security·Pricing·Docs·Downloads·Changelog·About·Labs. |
| `web-next/src/components/site/footer.tsx` | Rebuilt per W4 footer spec — 4 labeled groups: Product (Overview/Product/Security/Pricing/Changelog), Resources (Docs/Downloads/Status/Community/API spec/Blog), Company (GitHub/Labs/About/Contact), Legal (Terms & privacy/License). |
| `web-next/src/app/page.tsx` | H1 → **"Your agents. Your infrastructure."** (founder-approved primary tagline). |
| `web-next/src/app/layout.tsx` | Root meta description tagline updated to match. |
| `web-next/src/app/pricing/page.tsx` | Enterprise note corrected: `SAML/SSO (roadmap)` → `OIDC/SCIM · SAML roadmap` (v1.1.0 shipped OIDC+SCIM; only SAML is unbuilt). |
| `web-next/src/app/sitemap.ts` | += `/security`, `/downloads`, `/status`, `/community`. |
| `web-next/e2e/routes.spec.ts`, `e2e/a11y.spec.ts` | 4 new routes added to smoke + axe suites (now 20 routes). |

## Honesty audit findings (W4 panel 07 applied)

- **No fake downloads**: GitHub releases carry wheel/sdist/SBOM/SHA256SUMS only — no signed desktop installers exist, so `/downloads` marks them unpublished instead of linking dead buttons.
- **No fake Discord/emails**: community channels limited to real surfaces (repo, issues, advisories, contact form, /labs).
- **No fake uptime**: `/status` probes only `/api/health`; local components get a `LOCAL` state, not fabricated OPERATIONAL.
- **Stale claim fixed**: pricing Enterprise "SAML/SSO (roadmap)" contradicted shipped v1.1.0 OIDC/SCIM — corrected.
- **Compliance**: "designed for," never "certified" — carried through from W3 spec.

## Verification

- `npx tsc --noEmit` — clean
- `npm run build` — green; all 4 new routes prerender static, `/api/health` dynamic
- e2e route list updated; axe suite will cover new routes in CI

## Known gaps / next

- W5 pricing remains **concept-only** — untouched, still gated on founder approval.
- `/status` has no uptime history or RSS (spec mentions them) — deferred; would need incident data we don't publish yet.
- Desktop installers publish when release signing lands (tracked separately).
