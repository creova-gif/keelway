# Accessibility Report — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Updated after KEEL-APP-108 (PR #400).
> Scope: `dev-app/` WCAG conformance. Method: **axe-core 4.14 runs inside vitest/jsdom**
> (`src/test/setup.ts` → `runAxe` + `toHaveNoViolations` matcher) across dark/light/RTL,
> plus code review. jsdom cannot compute color-contrast — that rule is disabled in the
> harness and remains a real-browser gap.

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
- DESIGN.md documents contrast targets (`--fg-primary` 19.2:1, `--fg-muted` 7.9:1 AAA) — dark theme; light-theme ratios unverified.
- Focus management: tab switches don't steal focus; inspector toggle preserves context.

## Remaining gaps (honest)

| Gap | Severity | Plan |
|---|---|---|
| **Color-contrast unverified** — disabled in jsdom harness | High | Real-browser axe (Playwright) or manual measurement per theme |
| **No screen-reader (VoiceOver) pass** | High | Manual VO pass on queue → detail → P-10 approval |
| **No real-browser axe** — jsdom ≠ layout/paint | Medium | Playwright + `@axe-core/playwright` against verify-keelway stack |
| Light theme axe runs exist but contrast rule still off | Medium | Same as above |
| No automated a11y CI gate beyond vitest | Low | vitest axe already gates PRs; add browser pass for contrast |
| `aria-live` verbosity on streaming timeline | Low | Verify event stream doesn't flood announcements in VO |

## §22 gate status

"Critical and high-severity accessibility findings are addressed" — **strengthened**: axe-core WCAG 2.2 AA now covers every remediated surface incl. the new queue/workspace (207 tests green). Still outstanding for full gate: color-contrast verification (needs real browser) + VoiceOver pass.
