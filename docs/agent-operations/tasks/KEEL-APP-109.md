# KEEL-APP-109 — WCAG AA Color-Contrast Remediation (fg-dim → fg-muted)

**Status**: READY_FOR_REVIEW
**Branch**: `feat/app-109-contrast-aa` (stacked on `feat/app-108-task-a11y` / PR #400)
**Depends on**: KEEL-APP-108 (axe coverage), Paper Rev-4 token ratification (KEEL-APP-101)

## Objective

Close the only axe-core violation class found by the live-browser audit: every
one of the 15 platform views failed `color-contrast` (serious) because
content-bearing text used `--fg-dim` (`#5d6268`, ~3.2:1 on canvas) — a token the
ratified Paper spec explicitly reserves for *decorative captions only*.

## Evidence

Live axe-core 4.x run via CDP against the isolated verify-keelway stack
(`control-keelway launch --state-dir /tmp/keelway-verify-a11y`, real Chromium,
axe injected via `Page.addScriptToEvaluateOnNewDocument`):

- 15/15 views × exactly 1 violation rule: `color-contrast`
- 5–29 failing nodes per view; **every** failure `#5d6268` on dark surfaces,
  measured ratios 2.76–3.23:1 (needs 4.5:1 for the 10–11px labels involved)
- Light theme unaffected: `--fg-dim #71717a` on `#fafafa` ≈ 4.6:1 (passes)

Evidence artifact: `/tmp/keelway-evidence-a11y/axe-audit.json`

## Design-contract resolution

`docs/design/TOKENS.md` + `tokens.json` + `DESIGN.md` §V2 already record the
resolution: Paper canonical `--dim #5D6268` is **3.5:1 decorative-only, never
body/nav**; the marketing site keeps `#8a9096` for content captions for exactly
this reason. The dev-app had drifted — 184 `text-fg-dim` + 5
`placeholder:text-fg-dim` call sites used it for content text (section labels,
timestamps, metadata, hints).

Fix: content-bearing usages swapped to `text-fg-muted` (`#9ba1a6`, 7.0:1 AA per
DESIGN.md). `bg-fg-dim` decorative fills and the `--fg-dim` token itself are
unchanged — dim remains available for non-text decoration.

Note: `DESIGN.md` line ~182 still says timestamps render "10px, dim" — that
clause predates the Rev-4 decorative-only ratification and is flagged as doc
drift (not edited here; DESIGN.md is the program's spec source).

## What changed

- `dev-app/src/**`: 189 call sites `text-fg-dim`/`placeholder:text-fg-dim` →
  `text-fg-muted` across 46 files (mechanical `sed` swap; hover:/placeholder:
  variants included). No logic, markup, or token changes.
- `core/dev_app_dist`: rebuilt.

## Verification

- `npx tsc --noEmit`: clean (via `npm run build`)
- Live axe re-audit post-rebuild (same CDP harness, all 15 views):
  **0 violation rules — was 15/15 failing `color-contrast`**
  (`/tmp/keelway-evidence-a11y/axe-audit.json` overwritten with clean result)
- `npm test -- --run`: **207/207 passed** (35 files, 27.5s)

## Known risks

- Visual: the quietest *content* text tier is gone — dim-tier labels now render
  at muted weight. This is the ratified intent (dim = decoration only); if
  design wants a third content tier, that needs a new token ≥4.5:1, not reuse
  of `--fg-dim`.
- `text-fg-disabled` (#4a4f55) intentionally unchanged — disabled/inactive
  controls are WCAG-exempt.
