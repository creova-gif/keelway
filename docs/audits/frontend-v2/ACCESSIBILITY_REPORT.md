# Accessibility Report — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Scope: `dev-app/` WCAG 2.1 AA conformance for
> the surfaces remediated in this program. Method: automated test assertions + code review;
> **no screen-reader or axe-core audit has been run** — that is a documented gap.

## Verified (test-asserted)

| Requirement | Evidence |
|---|---|
| Keyboard region cycling | `F6`/`F6+⇧` cycles rail→main→review→logs→status bar (`DevAppShell`); asserted in shell tests |
| Global shortcuts | ⌘1/2/3 region focus, ⌘J logs, ⌘K palette, ⌘⇧A approvals, ⌘\ inspector — all `preventDefault` + focus-managed |
| Approval reachability | ⌘⇧A switches to Timeline tab then focuses the approval heading — `p10-approval-safety.test.tsx` |
| P-10 gate safety | pending/approved/denied states, focus order, no background dismissal — `p10-approval-safety.test.tsx` |
| Live-region announcements | `politeAnnouncement` for route fallbacks, task selection, errors — `url-routing.test.tsx`, `connectivity-and-focus.test.tsx` |
| Semantic landmarks | `<section>`/`<aside>`/`<nav>`/`role="status"` empty states; complementary inspector region — `task-workspace-tabs.test.tsx`, `settings-and-app.test.tsx` |
| Dialog guard | Global shortcuts suppressed while `[role="dialog"]` open |
| Error isolation | `ViewErrorBoundary` per view — `error-boundaries.test.tsx` |
| Reduced motion | `--dur-*`/`--ease-*` tokens respect `prefers-reduced-motion` (tokens.css) |

## Code-review verified

- **Focus management**: tab switches don't steal focus; inspector toggle preserves context; approval jump explicitly focuses heading.
- **Color**: status conveyed by badge text + icon, not color alone (`SemanticBadge` kinds).
- **Contrast**: `DESIGN.md` documents ratio targets (`--fg-primary` 19.2:1, `--fg-muted` 7.9:1 AAA) — dark theme only verified; light theme unaudited.

## Gaps (honest)

| Gap | Severity | Plan |
|---|---|---|
| No axe-core / Lighthouse a11y audit run | High | Run axe on all 12 views + IDE sections; file findings |
| No screen-reader (VoiceOver) pass | High | Manual VO pass on queue → detail → approval flow |
| Light theme contrast unverified | Medium | Measure `--fg-*` ratios under `light`/`system` |
| No automated a11y CI gate | Medium | Add axe-core vitest job or Playwright a11y scan |
| Drag-and-drop / pointer-only paths | Low | Audit Files tree + queue bulk-select for keyboard parity |
| `aria-live` verbosity on streaming timeline | Low | Verify event stream doesn't flood announcements |

## §22 gate status

"Critical and high-severity accessibility findings are addressed" — **partially evidenced**: keyboard/screen-reader-critical paths (approvals, navigation, announcements) are test-covered; full axe + VO audit outstanding. Not yet gate-passed.
