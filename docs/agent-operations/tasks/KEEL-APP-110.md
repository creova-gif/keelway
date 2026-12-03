# KEEL-APP-110 — High-contrast theme tokens (DS2 §2.1, traceability backlog #4)

- **Status**: MERGED (PR #395, `c39b420`)
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-110-high-contrast`
- **Design source**: `docs/design/DS2_FOUNDATIONS.md` §2.1, `docs/design/tokens.v2.json` `semantic.themes.highContrast`, `IMPLEMENTATION_TRACEABILITY.md` §3 item 4

## Objective

Ship the required high-contrast theme: WCAG 2.2 AAA-adjacent text pairs, all non-text ≥3:1, alpha washes removed in favor of solid borders, and a user-facing Contrast control in Settings → Appearance that composes with Dark / Light / System.

## What changed

| File | Change |
|---|---|
| `dev-app/src/styles/tokens.css` | **New HC token blocks** — `[data-theme="dark"][data-contrast="high"]` (+ `:root` fallback for unset theme) and `[data-theme="light"][data-contrast="high"]`. Every color token remapped to solid values: dark HC canvas `#000`/surface `#0A0A0A`/elevated `#141414`, accent `#F0C96A`, error `#FF8A80`, success `#7DD3A8`, info `#8AC4FF`; light HC canvas `#FFF`, accent `#8A6420`, error `#B3261E`, success `#1E6B45`. All `*-subtle`/wash vars become opaque dark/light tints (no alpha). Borders strengthened (`#8A8F96`/`#FFFFFF` dark, `#6B7280`/`#1F2937` light). **HC focus ring**: `3px solid var(--accent)` + 1px offset gap per spec |
| `dev-app/src/lib/types.ts` | `ContrastMode = "standard" \| "high"` |
| `dev-app/src/components/screens/settings/navigation.tsx` | `applyContrastToDocument(mode)` — sets/removes `data-contrast` on `<html>`; re-exported via `SettingsWorkspace` |
| `dev-app/src/components/screens/settings/SettingsSystemPanels.tsx` | Appearance panel: optional `contrastMode`/`onContrastModeChange` props render a "Contrast" Standard/High button group inside the Color Theme section with honest copy |
| `dev-app/src/components/screens/SettingsWorkspace.tsx` | Controlled/uncontrolled `contrastMode` plumbing mirroring `themeMode`; initializes from `documentElement.dataset.contrast` |
| `dev-app/src/App.tsx` | `contrastMode` state initialized from DOM, `onContrastModeChange` → `applyContrastToDocument`, passed to `SettingsWorkspace` |
| `dev-app/src/test/setup.ts` | `afterEach` now clears `data-contrast` (prevents cross-test leakage) |
| `dev-app/src/__tests__/settings-and-app.test.tsx` | +HC assertions in the appearance flow: toggle sets/removes `data-contrast`, composes with active `data-theme="light"`, `aria-pressed` state, and tokens.css contains both HC selectors + spec values |
| `web-next/src/styles/tokens.css` | Regenerated via `make tokens-sync` (canonical copy) |
| `core/dev_app_dist/` | Rebuilt (`npm run build`) |

## Design decisions

- **`data-contrast` orthogonal to `data-theme`**, not a fourth `ThemeMode`: DS2 §2.1 specifies *both* Dark HC and Light HC palettes, which a single `data-theme="high-contrast"` value cannot express. Contrast is a preference axis (like density/reduce-motion), composes with dark/light/system, and keeps `ThemeMode`/`matchMedia` logic untouched. `tokens.v2.json`'s `highContrast` theme maps to the dark-HC block.
- **Solid replacements for washes**: `--bg-surface`, `--accent-subtle`, `--status-*-subtle`, `--red-surface`, `--diff-*-bg` become opaque tinted hex values so selected/hover states remain distinguishable without alpha (forced-colors safe).
- **`--attn-ochre`/`--teal-*` aliases untouched**: they resolve through `var(--accent)` from the base theme block, so they inherit HC values automatically.
- **Status hues kept distinct**: HC preserves the semantic color *and* Bosun glyph-shape differentiation — color is reinforcement, never sole carrier (spec rule).

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/settings-and-app.test.tsx`: 14/14 pass
- `npx vitest run` (full suite): see PR notes
- `npm run build`: success; dist rebuilt
- `make tokens-sync` + `make tokens-check` + `make tokens-registry-check` + `python3 scripts/check_design_tokens.py`: all pass — web-next copy fresh, registry parity holds

## Known risks / notes

- **Windows forced-colors mode** (`forced-colors: active`) is not separately styled — the solid-token approach keeps elements legible, but a dedicated forced-colors pass (CanvasText/ButtonFace mapping) remains future work; noted in `ACCESSIBILITY_V2.md` gap list.
- HC is **not persisted** — like theme/density it lives for the session only (existing convention; no settings persistence layer exists yet).
- Light HC values for `--status-running` (`#1E40AF`) and `--fg-dim`/`--fg-disabled` were chosen to hold ≥3:1 / clear hierarchy where DS2 §2.1 only specified canvas/surface/ink/muted/accent/error/success — documented here as the implementation mapping.

## Next

- `IMPLEMENTATION_TRACEABILITY.md` §3 item 5: orchestration graph view (artboard 25.8)
- Optional follow-up: `forced-colors: active` audit + settings persistence for theme/density/contrast
