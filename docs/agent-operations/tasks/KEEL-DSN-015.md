# KEEL-DSN-015 — V2.0 Coverage Audit Fixes

## Objective

Close the gaps found by the post-program repo coverage audit:

- `DESIGN.md` carried both retired teal/zinc spec and current v3 spec in one
  file (audit finding: "one-era rewrite gap").
- `COMPETITOR_PATTERN_MATRIX.md` covered only 7 of the ~20 §3 references.
- Brand asset sources (K′ SVGs) and the PNG export ladder existed only in
  Paper/code, not as editable repo files.

## Acceptance criteria

- [x] `DESIGN.md` is single-era Maritime Instrument; retired eras preserved
      verbatim in `docs/design/DESIGN_ARCHIVE.md`.
- [x] `COMPETITOR_PATTERN_MATRIX.md` §4 addendum covers all remaining §3
      references with verified/inferred confidence tags.
- [x] `docs/design/assets/brand/` contains canonical K′ SVG sources
      (mark, wordmark, app icon, avatar, mono + inverted variants) and a
      rendered PNG export ladder (`png/`, 16–1024 icon sizes).
- [x] `IMPLEMENTATION_HANDOFF.md` asset manifest points at the new sources.
- [x] Paper page 25 verified: all 25 artboards present including 25.11
      (`5SC-0`) and 25.25 (`6ZQ-0`) — the earlier numbering-gap concern
      resolved.

## Files modified

- `DESIGN.md` — rewritten single-era (Maritime Instrument + motion + Paper
  authority); retired §1–§7 content removed.
- `docs/design/DESIGN_ARCHIVE.md` — new; retired eras preserved verbatim.
- `docs/design/COMPETITOR_PATTERN_MATRIX.md` — new §4 coverage addendum
  (16 additional references) + cross-cutting takeaways; old §4 renumbered §5.
- `docs/design/assets/brand/*.svg` + `png/` — canonical K′ asset sources and
  export ladder (rendered via resvg).
- `docs/design/IMPLEMENTATION_HANDOFF.md` — manifest + versioning updated.

## Risks / notes

- PNG ladder was rendered locally with `@resvg/resvg-js` from the SVG
  sources; regenerate from SVG if the mark geometry ever changes.
- `keelway-wordmark*.svg` use `font-family="Inter"` — requires Inter
  installed/rendered at export time; geometry paths are canonical.
