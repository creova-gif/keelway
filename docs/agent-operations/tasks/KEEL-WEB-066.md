# KEEL-WEB-066 — 2×2 grid mark rebrand (Keelway brass + Sorvex steel)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-04
- **Branch**: `feature/keel-web-066-grid-mark-rebrand`

## Objective

Retire the K′ prime mark (Keelway) and vertex mark (Sorvex Labs) in favor of
the AgentIR-style 2×2 grid of rounded squares, keeping each brand's palette:
Keelway brass `#C9A45C` + ink, Sorvex steel `#6F87A3` + ink.

Mark geometry (canonical): `viewBox 0 0 28 28`, four 11×11 `rx=2.5` rects at
x/y ∈ {1.5, 15}; diagonal squares = accent, off-diagonal = `#1C1F24` with
`#33383E` hairline. Variants: primary (dark canvas), inverted (`#A8854A` /
`#09090B` keelway, `#4A5F78` / `#09090B` sorvex), mono (`currentColor` /
single-fill), app icon (rounded tile + scaled grid).

## Changes

### Brand source assets (`docs/design/assets/brand/`)
- Rewrote all keelway + sorvex SVGs: `mark`, `mark-inverted`, `mark-mono`,
  `wordmark`, `wordmark-inverted`, `app-icon` (6 per brand).
- Regenerated all committed PNGs (`png/*-16…1024`) via
  `web-next/scripts/render-brand-exports.mjs` (new, committed).
- New `exports/` tree (98 files): logo pack (SVG+PNG 512/1024 per variant),
  social sizes (LinkedIn banner 1128×191, IG post/story/avatar, X post),
  promo posts, 5 carousel samples per brand.

### App surfaces
- `dev-app/src/components/ui/BrandMark.tsx` — grid mark component;
  `dev-app/src/styles/tokens.css` — added `--mark-neutral` /
  `--mark-neutral-stroke` in all 4 theme blocks (`make tokens-sync` run,
  `web-next/src/styles/tokens.css` refreshed).
- `web-next/src/components/site/mark.tsx`,
  `web-next/src/components/labs/labs-mark.tsx` (Sorvex steel variant),
  `web-next/public/favicon.svg`, `web-next/public/og-image.jpg`.
- `web-console/index.html` header mark; `core/studio/index.html` favicon
  data-URI + 2 inline SVGs.
- `desktop/src-tauri/icons/icon.{png,ico,icns}` + all PNG sizes regenerated
  (ICO 7 PNG frames, ICNS ic07 chunks verified).
- `core/studio/assets/studio.css` rebuilt with pinned tailwindcss@3.4.17
  (verified byte-fresh vs input; see Risks for the local npx caveat).

### Paper design file `01M7T488WTKN3AQNQ2K9DB40TN`
("Keelway — Brand Kit & Homepage", applied in-design, AgentIR file
`01M8Z5D67VTMGF3165992C5KHR` as style reference)
- ~40 mark instances replaced file-wide: all K′ text glyphs and prime-mark
  SVGs → gold grid; all Sorvex vertex SVGs + `∨` nav glyphs → steel grid
  (two-tone, mono, and inverted variants matched per context).
- Stale copy updated: 02.1 Logo System rules (clear-space, min-size,
  incorrect-usage), Sorvex identity/architecture captions, Identity V2
  canonical-geometry spec.

## Verification

- All brand SVGs parse (`xml.dom.minidom`); PNG renders pixel-checked —
  keelway max channel ≈ `#C9A45C`, sorvex ≈ `#6F87A3`; app-icon corners
  transparent.
- `dev-app` `tsc --noEmit` — see session output.
- `studio.css` freshness verified by rebuilding with tailwindcss@3.4.17
  outside the repo and `cmp` — identical.
- Paper: post-edit tree summaries confirm zero remaining K′/vertex path
  SVGs and zero `K′`/`prime` text nodes file-wide.

## Known risks / follow-ups

- `make studio-css` / `studio-css-check` invokes `npx -y tailwindcss@3.4.17`
  from the repo root, which hangs in this environment (npm walks up to
  `mysterious-brahmagupta/node_modules`). Worked around by running the same
  pinned version from a clean temp dir; output verified identical. CI should
  be unaffected, but the Makefile has no fallback if npx misbehaves locally.
- `~/keelway/website/` (separate static marketing site, teal `#2DD4BF`
  identity) still carries the old teal K mark — NOT migrated; needs a
  palette decision (full re-theme to brass vs. interim mark swap) before
  touching it. `docs/handoff/assets/brand-direction-v0.2.html` is a dated
  historical artifact, intentionally left.
- `keelway-mcp-gateway`, `mobile/`, `extensions/`, `sdk/` — swept, no
  embedded old marks found.
- Paper p-P-0 "Screens V2" navs use intentional wireframe placeholders.

## Next recommended action

Review the Paper file pages 04/05/24/28 visually, then decide whether to
re-theme `~/keelway/website/` to the brass grid identity.

## Addendum — logo wiring + motion kit (2026-12-06, Devin)

- **Logos wired to product surfaces** (`be8090e2`): `mobile/app.json`
  icon + iOS icon + Android adaptiveIcon + splash config with generated
  1024px/1242×2688 PNGs; `web-next` PNG icon-192/512 + apple-icon.png +
  manifest entries; `web-console` + `dev-app` inline-SVG favicons on the
  brass grid mark. `core/studio` already carried the new mark.
- **Motion kit implemented in product** (`84c9b481`): `BrandMark` gains
  `motion="assemble"|"idle"` (CSS keyframes in `brand-motion.css`,
  theme vars preserved, counter-phase idle, reduced-motion safe);
  `BrandLoader` replaces plain "Loading" text in the lazy Suspense
  fallback, skills catalog, and audit-ledger skeletons; `web-next`
  serves canonical `/brand/motion/*.svg` and `app/loading.tsx` uses the
  one-shot assemble variant.
- Verified: dev-app `tsc --noEmit` clean, vitest 293/293 (42 files);
  web-next `tsc --noEmit` clean.

## Addendum — runtime health panel (2026-12-06, Devin)

- **25.18 Runtime health shipped** (`7dfaa97d`): new Settings →
  "Runtime Health" sub-section (`SettingsHealthPanel`) — `/health`
  runtime probe (unreachable reported honestly), system-doctor component
  grid with per-check status/remediation, audit-chain verification card,
  and a manual "Run diagnostics" runner. URL-addressable via
  `&settings=health`; grouped under Governance & Security.
- Traceability doc updated: 25.18 🟡 Partial → 🟢 Shipped.
- Verified: dev-app vitest 298/298 (5 new tests incl. axe), tsc clean.

## Addendum — signed audit export (2026-12-09, Devin)

- **25.17 signed export shipped** (`e9188706`): forensic bundle export
  now mints a fresh signed head anchor (`POST /v1/audit/anchor`,
  HMAC-SHA256) embedded in the downloaded JSON; receipt shows anchor
  head/signature or honestly reports unsigned export. Filters were
  already live (search + 6 dimensions).
- Note: commit initially landed on `feat/yc-static-mirror` (branch had
  been switched externally); cherry-picked to this branch and the
  mirror branch restored — no work lost.
- Verified: files-record-settings 13/13, dev-app tsc clean.

## Addendum — traceability gap closure (2026-12-09, Devin)

Closed every remaining implementable row in
`docs/design/IMPLEMENTATION_TRACEABILITY.md`; only two rows stay open
by design (component tokens: convention established, per-component vars
rolled in as components are touched; W5 pricing: frozen pending founder
approval).

- **Artboard 25.x gaps shipped** (each previously committed): 25.4
  onboarding 4-step flow, 25.5 agent-creation wizard with grant review,
  25.8 `LiveRunsRollup` command-center roll-up, 25.10 traces↔receipts
  unified log table, 25.11 grants/egress/tier chips on agent cards,
  25.12 workflow canvas → `POST /v1/kflow/dag`, 25.13 per-tool MCP grant
  table, 25.14 skill authoring endpoints + `SkillAuthorPanel`, 25.15
  live schedules panel, 25.16 per-provider cost ledger, 25.17 signed
  export anchor, 25.18 runtime health grid, 25.20 OS notifications,
  25.22 error recovery surfaces, 25.23 Tauri updater dialog + signature
  badge, 25.24 pairing fingerprint + grant chips.
- **Shell V2** (`111467fd`): `PlatformWorkspaceBar` absorbed into new
  `PlatformSidebarHeader`; journey bar demoted to golden-thread views;
  `DevAppShell` gains `sidebarHeader` slot.
- **Unified status bar**: connectivity footer + vault chip
  (`5d710ea0`), `--z-*` layering tokens (`cd7daa6a`), CLI grouped help
  + 12-view banner (`f2e17f8f`), Bosun mini on real `/v1/agent/runs` +
  live-run count (`ac40572c`).
- Verified: dev-app vitest 344/344 (54 files), tsc clean; backend
  pytest green on all touched suites.
