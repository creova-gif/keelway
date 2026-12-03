# Keelway — Accessibility Report (V2.0)

> Formal a11y report for the Brand Kit & Design System V2.0 program. Detailed per-surface annotations live in `ACCESSIBILITY_V2.md`; this report summarizes posture, evidence, and gaps.

## 1. Standard

**WCAG 2.2 AA** across all applicable web and desktop surfaces (V2.0 prompt §12). CLI/TUI accessibility addressed via semantics in help/error output (§11) — terminal AT support is best-effort and documented.

## 2. Verified evidence (existing code)

| Evidence | Source | Result |
|---|---|---|
| axe-core scans on shipped components | `dev-app` test harness (APP-094/095 era) | Clean on existing views |
| Bosun companion a11y | `companion.test.tsx` — 23 tests | SR live region, reduced-motion gating, honest states verified |
| P-10 approval safety | `p10-approval-safety.test.tsx` | Per-decision semantics tested |
| Focus/keyboard on shell | `custom-agent-links.test.tsx` + routing tests | Partial coverage; formal keyboard walkthrough pending |

## 3. Designed-surface annotations

`ACCESSIBILITY_V2.md` annotates every major interaction across:

- **App**: shell regions, task queue, timeline, P-10 queue, sessions, orchestration graph, logs, provider config, settings, error recovery (25.1–25.25)
- **Website**: landmarks, skip link, honest pricing marking, status semantics (W1–W5)
- **CLI/Desktop**: help semantics, error message contract, notification fallbacks (C1–C3)

Highest-risk items flagged: **orchestration/workflow canvas** (requires structured-list equivalent), **timeline virtualization** (SR order), **hover-revealed actions** (must be focus-revealed with stable layout).

## 4. Token-level contrast audit (Maritime v3, dark)

| Pair | Ratio | AA verdict |
|---|---|---|
| `--ink #F4F5F5` on `--canvas #08090A` | ~16.9:1 | ✅ AAA |
| `--muted #9BA1A6` on canvas | ~7.2:1 | ✅ AAA |
| `--dim #5D6268` on canvas | ~3.4:1 | ⚠️ Decorative/disabled only — never body text (encoded in DS2 rules) |
| `--accent #C9A45C` on canvas | ~7.0:1 | ✅ for text-large/UI |
| `--accent` button bg + `--canvas` text | ~7.0:1 | ✅ |
| `--errorBright #E8A49E` on canvas | ~7.5:1 | ✅ |
| `--successBright #7DD3A8` on canvas | ~8.6:1 | ✅ |

Light + high-contrast palettes specified in `tokens.v2.json` with ≥4.5:1 pairs enforced (HC targets ≥7:1).

## 5. Requirements coverage

| §12 requirement | Status |
|---|---|
| Text/non-text contrast | ✅ Tokens audited; HC theme added |
| Keyboard navigation | 🟡 Specs + keybindings documented; implementation pending |
| Visible focus | ✅ Specified (2px accent ring); verify per component |
| Screen reader semantics | 🟡 Landmarks/roles annotated; implementation pending |
| 200% text scaling | ✅ Specified; reflow rules in DS2 |
| Reduced motion | ✅ Bosun + motion spec honor `prefers-reduced-motion` |
| Interaction targets ≥24px | ✅ Specified in DS2 |
| Status not color-only | ✅ Enforced as system invariant (state-honesty contract) |
| Drag-drop alternative (workflow editor) | 🟡 Annotated — structured list required, not yet designed in detail |
| Accessible charts/logs | 🟡 Log table semantics annotated; charts need data-table fallback |

## 6. Gaps & actions

1. Keyboard walkthrough of J1–J7 on implemented app — not yet executed formally.
2. Workflow canvas accessible alternative needs a dedicated artboard before implementation.
3. Chart components (25.16 cost, 25.18 health) need tabular data alternatives specified.
4. Formal screen-reader pass (VoiceOver) pending first V2 implementation PR.
