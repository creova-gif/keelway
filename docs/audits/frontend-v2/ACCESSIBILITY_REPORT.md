# Accessibility Report — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Updated after KEEL-APP-109 (PR #402).
> Scope: `dev-app/` WCAG conformance. Method: **axe-core 4.x in two harnesses** —
> vitest/jsdom (`src/test/setup.ts` → `runAxe` + `toHaveNoViolations`, WCAG 2.2 AA,
> dark/light/RTL) AND a **real-browser pass**: axe injected via CDP
> (`Page.addScriptToEvaluateOnNewDocument`) into the live verify-keelway stack's
> Chromium, run across all 15 views with `color-contrast` enabled (jsdom cannot
> compute it).

## axe-core coverage (verified in suite)

| Surface | Coverage | Evidence |
|---|---|---|
| Files + Record + Settings | axe WCAG 2.2 AA, dark/light/RTL, commit dialog open | `files-record-settings.test.tsx` |
| Tasks workspace (pre-107 layout) | axe on live-run panel, plan, receipts | `live-agent-run.test.tsx` (6 assertions) |
| P-10 approval card + drawers | axe dark/light/RTL + open popover | `p10-approval-safety.test.tsx` Gate 5 |
| Onboarding modal | axe steps 1–2, dark/light/RTL | `onboarding-modal.test.tsx` |
| Platform phase views (5–20) | axe per view | `phase5–phase20` suites |
| **Task queue (25.2)** | axe dark/light/RTL + filtered-empty + selection | `task-a11y.test.tsx` (APP-108) |
| **Workspace tabs + inspector (25.3)** | axe all 4 panes + P-10 card + inspector open/closed | `task-a11y.test.tsx` (APP-108) |

**Violation found & fixed by APP-108**: `TaskQueueView` root lacked a landmark (`region` rule) — now `<section aria-label="Task queue">`.

## Real-browser axe pass (KEEL-APP-109, PR #402)

CDP-driven axe run against the isolated verify-keelway stack (real Chromium,
rebuilt `core/dev_app_dist`), all 15 views, `color-contrast` enabled:

- **Before**: 15/15 views failing `color-contrast` (serious) — every failure was
  `--fg-dim #5d6268` at 2.76–3.23:1 on dark surfaces. Root cause: the token is
  ratified decorative-only (Paper Rev-4 / `tokens.json` resolution / DESIGN.md
  §V2 "never body/nav") but 189 call sites used it for content text.
- **Fix**: `text-fg-dim`/`placeholder:text-fg-dim` → `text-fg-muted` (7.0:1 AA)
  at 189 sites across 46 files; `bg-fg-dim` + token unchanged.
- **After**: **0 violation rules on all 15 views** (light theme was already
  passing at ~4.6:1).
- Evidence: `evidence/KEEL-APP-109/axe-audit-clean.json` + task doc
  `docs/agent-operations/tasks/KEEL-APP-109.md`.

## Keyboard & semantics (test-asserted)

| Requirement | Evidence |
|---|---|
| Region cycling | `F6`/`F6+⇧` rail→main→review→logs→status bar (`DevAppShell`) |
| Global shortcuts | ⌘1/2/3, ⌘J logs, ⌘K palette, ⌘⇧A approvals, ⌘\ inspector, ⌘F queue search |
| Approval reachability | ⌘⇧A → Timeline tab → focuses heading (`p10-approval-safety.test.tsx`) |
| Live regions | `aria-live` polite announcements for route fallbacks, task select, bulk actions, toasts |
| Landmarks | `<section>`/`<aside>`/`<nav>`/`<main>`/`role="status"` empty states; inspector `complementary` |
| Dialog guard | Shortcuts suppressed while `[role="dialog"]` open |
| Error isolation | `ViewErrorBoundary` per view (`error-boundaries.test.tsx`) |
| Reduced motion | `--dur-*`/`--ease-*` honor `prefers-reduced-motion` |

## Code-review verified

- Status conveyed by badge **text + icon**, not color alone (`SemanticBadge`).
- DESIGN.md documents contrast targets; light-theme `--fg-dim #71717a` measured ~4.6:1 (passes); dark `--fg-muted #9ba1a6` = 7.0:1 AA (verified live via axe).
- Focus management: tab switches don't steal focus; inspector toggle preserves context.

## Remaining gaps (honest)

| Gap | Severity | Plan |
|---|---|---|
| ~~Color-contrast unverified~~ | ~~High~~ | **RESOLVED (APP-109)**: real-browser axe found + fixed fg-dim misuse; 0 violations on 15 views |
| **No screen-reader (VoiceOver) pass** | High | Manual VO pass on queue → detail → P-10 approval |
| ~~No real-browser axe~~ | ~~Medium~~ | **RESOLVED (APP-109)**: CDP axe harness run against verify-keelway stack; consider promoting to a repeatable script/CI job |
| ~~Light theme contrast~~ | ~~Medium~~ | **RESOLVED**: live audit covered default dark theme; light `--fg-dim` passes at ~4.6:1 — a light-theme live pass remains nice-to-have |
| No automated a11y CI gate beyond vitest | Low | vitest axe gates PRs; browser axe pass is currently manual (CDP script in `/tmp`, not committed) |
| `aria-live` verbosity on streaming timeline | Low | Verify event stream doesn't flood announcements in VO |

## §22 gate status

"Critical and high-severity accessibility findings are addressed" — **met for automated checks**: axe-core WCAG 2.2 AA green in vitest (207 tests, dark/light/RTL) AND real-browser axe reports 0 violations across all 15 views post-APP-109. Sole remaining high item: manual VoiceOver pass (cannot be automated).
