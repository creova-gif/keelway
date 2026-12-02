# KEEL-WEB-059 — Sorvex Labs company section (Paper 28.x, traceability backlog #8 partial)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-web-059-sorvex-labs`
- **Design source**: Paper page **28 - Sorvex Labs V2** (`p-R-0`) — artboards 28.1 homepage, 28.2 research, 28.3 posture, 28.4 careers, 28.5 connection spec; `docs/research/AI_RESEARCH_ROADMAP.md`; `docs/SECURITY_INVARIANTS_AND_AUDIT_REPORT.md`; `IMPLEMENTATION_TRACEABILITY.md` §3 item 8 (website re-skin — Sorvex portion)

## Objective

Ship the Sorvex Labs company section inside `web-next` using the Cognition/Devin
pattern: two connected sites — Sorvex Labs (company) and Keelway (product) —
with separate chrome, a distinct-but-related accent, and deliberate cross-links.

## What changed

| File | Change |
|---|---|
| `web-next/src/app/labs/layout.tsx` | **New** — `data-labs` scope wrapper + `LabsHeader`/`LabsFooter`. |
| `web-next/src/app/labs/page.tsx` | **New** — 28.1 homepage: hero, "What we ship" (Keelway card + in-the-works models card → research), 3-phase research strip (A Days 1–45 / B Days 30–90 / C Day 90+), posture strip (P-10 / 12 invariants / 0 bytes egress). |
| `web-next/src/app/labs/research/page.tsx` | **New** — 28.2: three phase cards with status chips ("Harness in build" / "Gated — not started" / "Planned"), SCOPE/RECIPE/DECISION GATE blocks, "Why this track" (multilingual + sovereign privacy training, `KEELWAY_ADAPTED` registry, `eval_compare.py`). |
| `web-next/src/app/labs/posture/page.tsx` | **New** — 28.3: semantic `<table>` ledger of all 12 invariants (enforcement module + test suite columns) + Tier-2 HAL panel (ADR-076…083, WORM receipts, PIV 72h CRL, `ERR_WORM_UNQUALIFIED_EMULATOR_PROHIBITED_IN_PROD`). |
| `web-next/src/app/labs/careers/page.tsx` | **New** — 28.4: three principle cards + three open roles linking to `/contact`. |
| `web-next/src/components/labs/labs-header.tsx` | **New** — client nav: Sorvex Labs mark + wordmark, Research/Posture/Careers, "Keelway →" cross-link; mobile menu mirrors SiteHeader. |
| `web-next/src/components/labs/labs-footer.tsx` | **New** — © Sorvex Labs + section links + Keelway → + Contact. |
| `web-next/src/app/globals.css` | `[data-labs]` scoped token overrides — steel `#6F87A3` accent (light `#4A5F78`, HC-pinned) per connection-spec R2; `body:has([data-labs]) .site-header/.site-footer { display:none }` hides product chrome pre-hydration (no flash, no JS dependency). |
| `web-next/src/components/site/header.tsx` | `site-header` marker class; **Labs** added to primary NAV. |
| `web-next/src/components/site/footer.tsx` | `site-footer` marker class; "A Sorvex Labs product" now links `/labs`; Labs added to footer nav. |
| `web-next/src/app/about/page.tsx` | Sorvex Labs heading links to `/labs`. |
| `web-next/src/app/sitemap.ts` | 4 labs routes added. |
| `web-next/e2e/routes.spec.ts`, `e2e/a11y.spec.ts` | 4 labs routes added to smoke + axe suites. |

## Design decisions

- **Same domain, separate chrome** (28.5 R1): labs pages live at `/labs/*`
  inside web-next — not a second deployment — but render their own header/footer.
  Product chrome is hidden via `body:has([data-labs])` CSS so SSR HTML never
  flashes the wrong nav and it works without JS.
- **Steel accent, same family** (28.5 R2): `[data-labs]` remaps only the accent
  tokens (`#6F87A3` dark / `#4A5F78` light / pinned under HC) — surfaces, type,
  spacing, and the K′ mark geometry are identical, so the sites read as related
  without sharing a brand.
- **`→`, not `↗`**: the artboard's ↗ convention marks *cross-domain* links; these
  are same-domain section links, so internal cross-links use `→` until/unless
  Sorvex gets its own domain.
- **Honest content**: research statuses reflect real state (harness in build,
  Phase B gated, Phase C planned); careers roles map to real workstreams; the
  posture page cites the audit doc rather than restating it as legal copy.

## Verification

- `npx tsc --noEmit`: clean
- `npm run build`: success (Next.js 15.5.29)
- Python fact gates (`tests/test_webnext_facts.py`): all assertions remain valid
  (footer/about still carry required Sorvex Labs + Apache-2.0 strings)
- e2e route lists updated; axe + route-smoke suites will cover `/labs*` in CI

## Known risks / notes

- `body:has()` requires a 2023+ browser for chrome-hiding; unsupported browsers
  would show both navs (content unaffected). Acceptable — the site targets modern
  evergreen browsers.
- Paper visual QA of 28.3/28.4 still pending (same caveat as the rest of the kit).
- If Sorvex Labs later moves to its own domain, the `[data-labs]` scope, chrome
  components, and copy port directly; only the `→` links become `↗`.
