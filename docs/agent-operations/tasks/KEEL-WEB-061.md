# KEEL-WEB-061 — Sorvex Labs creative pass + careers notify-me

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-03
- **Branch**: `feature/keel-web-061-labs-creative`

## Objective

Founder direction: Sorvex Labs is the *main company* site (Cognition→Devin
pattern — company site owns the product story), so it should carry real
brand identity: its own mark, motion, and illustration — not just a
re-skinned product page. Careers moves from fictional "Apply" links to an
honest "no open roles — get notified" capture.

## Changes (`web-next/`)

### Brand + motion

- `src/components/labs/labs-mark.tsx` — new Sorvex observatory mark (nucleus
  + two orbital arcs, steel accent) replacing the borrowed Keelway K′ in
  `LabsHeader`/`LabsFooter`. Distinct-but-related per connection spec 28.5.
- `src/components/labs/labs-orbit.tsx` — animated orbital hero figure
  (three counter-rotating orbit groups, pulsing nucleus, star field).
  Pure SVG + CSS; `aria-hidden`, `prefers-reduced-motion` safe.
- `src/components/labs/labs-figures.tsx` — `ResearchGateFigure`
  (adaptation curve vs. frontier baseline + dashed decision gate) and
  `PostureChainFigure` (hash-chained invariant blocks).
- `src/app/globals.css` — `[data-labs]`-scoped keyframes
  (`labs-orbit-spin(-rev)`, `labs-pulse`, `labs-dash`, `labs-draw`,
  `labs-float`) + `.labs-grid-bg` dot-grid backdrop; full
  `prefers-reduced-motion` kill switch.
- `Reveal` scroll-motion wrapped around labs sections; `/labs` hero is now
  two-zone (copy + orbit) with a "One house, two sites" strip making the
  Cognition/Devin relationship explicit.

### Careers honesty

- `src/app/labs/careers/page.tsx` — "Open roles / Apply →" replaced with
  "What we hire for" cards (each chipped **Not open — notify me**) plus a
  "No open roles right now" panel.
- `src/components/labs/career-notify-form.tsx` — email + optional focus
  select posting to the existing `POST /api/early-access` intake with
  `interest: "careers"` — same fail-closed webhook, HMAC signing, rate
  limits, and `KW-` reference flow. No new public endpoint, no PII to
  public surfaces.
- `src/app/api/early-access/route.ts` — `INTEREST_LABELS` gains
  `careers: "Sorvex Labs — future roles"`. The intake receiver stores it
  in the existing `early_access_submissions` flow.

## Site-seam audit (both sites)

- All `/labs*` routes in sitemap + e2e/a11y route lists ✓
- Cross-links verified both directions: product header NAV "Labs", footer
  "A Sorvex Labs product →", `/about` → `/labs`; labs chrome → `/` ("Keelway →")
- All internal hrefs resolve to built routes (`/product`, `/contact`,
  `/labs/*`) ✓
- `body:has([data-labs])` chrome-hiding unchanged — no product-nav flash ✓

## Verification

- `npx tsc --noEmit`: clean
- `npm run build`: green — 29 routes, all labs pages static
- `next start` smoke: `/`, `/product`, `/labs`, `/labs/research`,
  `/labs/posture`, `/labs/careers` all 200; careers HTML contains the
  notify form (`career-email`, "No open roles right now")
- e2e axe/route suites run in CI (labs routes already covered)

## Known limits

- Careers signups land in the shared early-access intake table flagged
  `interest=careers` — acceptable for a small lab; a dedicated table is
  future work if volume grows.
- No device-level visual QA; SVG figures verified via markup + build.
