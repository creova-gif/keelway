# KEEL-DSN-016 — Brand Kit Finalization Audit & Mark Drift Closure

## Objective

End-to-end audit of the Keelway brand kit and design system: Paper file
`01M7T488WTKN3AQNQ2K9DB40TN` (29 pages), repo design docs, shipped assets,
and competitor benchmark coverage — then close the drift found.

## Acceptance criteria

- [x] Paper file audited: 29 pages covering brand system, tokens,
      components, product screens, onboarding, mobile, CLI, motion,
      website, accessibility, iconography, deck, settings, social preview,
      V2/V3 work. Tokens hash `f8e761be` verified.
- [x] Paper ↔ code parity checked against the ratified authority split
      (KEEL-DSN-001): `tokens.json`/`tokens.v2.json` core values match;
      `web-next/src/styles/tokens.css` resynced to include the `--z-*`
      layering scale (DS2 §shell).
- [x] Mark supersession verified file-wide: code (`web-next` `mark.tsx`,
      `dev-app` `BrandMark.tsx`, `favicon.svg`), desktop Tauri icons, and
      Paper brand boards all ship the 2×2 rounded-square grid mark.
- [x] Stale mark instances closed:
      - Paper page 30 social cards (`a8X3`, `a8XQ`) — 3×3 lattice icon
        (pre-rebrand variant) replaced with the canonical 2×2 mark SVG;
        card-1 wordmark corrected to "Keelway" Inter 700 sentence case.
      - `DESIGN.md` §Mark rewritten from retired K′ geometry to canonical
        2×2 grid spec (viewBox 28, four 11×11 rects rx 2.5, `--accent` /
        `--mark-neutral` + `--mark-neutral-stroke`).
      - `DS2_FOUNDATIONS.md` §7, `IMPLEMENTATION_HANDOFF.md` manifest +
        changelog (2.0.1), `BRAND_AUDIT_V2.md` + `DESIGN_V2_SIGNOFF.md`
        update banners.
- [x] Prior audit debt re-verified: "Unified 12-View" rename landed
      (`README.md`, `PlatformViewId` = 12 values incl. `"chat"`/`"home"`);
      desktop icon provenance resolved (grid-tile regeneration,
      KEEL-WEB-066); shipped `og-image.jpg` + `icon.png` confirmed on the
      current mark.

## Files modified

- `DESIGN.md` — §Mark rewrite (K′ → 2×2 grid); prime/accent-pair and
  asset-source references updated.
- `docs/design/DS2_FOUNDATIONS.md` — iconography brand-mark line.
- `docs/design/IMPLEMENTATION_HANDOFF.md` — asset manifest rows, v2.0
  versioning line, changelog 2.0.1 entry.
- `docs/design/BRAND_AUDIT_V2.md` — KEEL-WEB-066 update banner (desktop
  icon provenance gap closed).
- `docs/release/DESIGN_V2_SIGNOFF.md` — mark-supersession annotation.
- `docs/design/COMPLETENESS_AUDIT.md` — item 2 resolved (12-view naming
  verified shipped).
- `web-next/src/styles/tokens.css` — regenerated via `tokens-sync`;
  adds `--z-sticky/overlay/popover/modal/toast` in both themes.
- Paper file `01M7T488WTKN3AQNQ2K9DB40TN` — page 30 social card mark
  swaps + wordmark case/weight fix.

## Risks / notes

- Historical task records (`KEEL-WEB-038/059/061/066`, dated audits)
  intentionally keep K′ references — they describe point-in-time truth.
- Open founder decisions unchanged: tagline choice, Sorvex W2/W3 scope,
  W5 pricing (concept only, not for implementation).
- `KEEL-WEB-066` itself still sits `READY_FOR_REVIEW` in this registry —
  this task verified its mark coverage file-wide but did not close it.
