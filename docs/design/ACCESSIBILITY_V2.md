# Keelway V2.0 — Accessibility Annotations (WCAG 2.2 AA)

> Scope: all V2.0 surfaces — app shell (25.1), task queue/workspace (25.2–25.3), priority screens (25.4–25.25), website (W1–W5), CLI/desktop (C1–C3). Target: **WCAG 2.2 AA**. Existing evidence: APP-094/095 axe suites pass on shipped components; this document annotates the *designed* interactions that must meet the same bar when implemented.

## 1. Global requirements (every surface)

| Requirement | Specification |
|---|---|
| Contrast | Text ≥ 4.5:1, large text ≥ 3:1, non-text UI ≥ 3:1 against adjacent colors — verified against Maritime tokens: `--ink #F4F5F5` on `--canvas #08090A` ≈ 16.9:1; `--muted #9BA1A6` ≈ 7.2:1; `--dim #5D6268` ≈ 3.4:1 — **dim is decorative/disabled-only, never body text** |
| Focus visible | 2px `--accent` ring + 2px offset on every focusable element; never `outline:none` without replacement |
| Keyboard | All actions reachable by keyboard; no keyboard traps; `Esc` closes overlays in reverse order |
| Targets | ≥ 24×24 CSS px (WCAG 2.2 SC 2.5.8); primary controls ≥ 32px |
| Text scaling | Layouts survive 200% zoom / text-only scaling without loss of content or function (reflow SC 1.4.10) |
| Reduced motion | `prefers-reduced-motion` → all animation off except state-color changes; Bosun uses static glyphs |
| Status not color-only | Every status has text label + icon/glyph; color is redundant encoding |
| Live regions | `aria-live="polite"` for status changes (Bosun dock, run progress); `assertive` reserved for gate-required and errors |

## 2. Per-surface annotations

### App shell (25.1)
- Rail: `nav` landmark, `aria-label="Primary"`, `aria-current="page"` on active view; icon buttons have `aria-label` + tooltip.
- Command palette (⌘K): `role="dialog"` + `aria-modal`, combobox/listbox semantics, `aria-activedescendant`, Esc returns focus to trigger.
- Status bar: `role="status"`; connectivity state announced on change only (not on every poll).
- Resizable panels: keyboard-resizable via `role="separator"` + arrow keys; state persisted.

### Task queue (25.2)
- List: `role="listbox"` or semantic table with sortable column headers (`aria-sort`); filters are real form controls synced to URL (`?status=&agent=`).
- Row actions (retry/cancel/archive): visible on focus, `aria-label` includes task title ("Retry task: Fix CSP headers").
- Bulk actions: only non-destructive (cancel/retry/archive) — P-10 approvals excluded by design.
- Empty state: heading + explanation + primary action, not a bare illustration.

### Task workspace + timeline (25.3)
- Timeline: `role="log"` or ordered list; each entry has timestamp, actor, action; gate events contain inline decision buttons reachable by keyboard.
- P-10 decision card: `role="alertdialog"`-equivalent semantics — focus moves to decision group on appearance; approve/deny buttons labeled with the exact action ("Approve net.fetch to api.github.com"), never generic "OK".
- Receipt links: real links to receipt detail; hash shown in mono, copyable.
- Inspector: complementary landmark; tab order follows visual order.

### Approval queue (25.9)
- Queue: list semantics; risk tier conveyed by text chip AND icon, not color alone.
- Decision buttons: explicit labels per action type ("Approve once", "Approve for session", "Deny"); destructive styling on deny is paired with text.
- Keyboard map documented in UI footer: j/k/a/s/d/v — must be implemented as real keybindings with visible hint chips.
- Waiting-time indicator: text ("waiting 4m"), updated politely at most every 30s.

### Sessions (25.7)
- Chat: `role="log"` with `aria-live="off"` during streaming (prevent chatter), polite on completion; messages have author labels.
- Composer: labeled textarea; send disabled state explained via `aria-describedby`.

### Orchestration graph (25.8, 25.12)
- Graph canvas: **must have non-visual equivalent** — adjacent structured list of nodes/edges with same info (WCAG 1.1.1, 2.1.1). Keyboard: arrow-key node navigation, Enter selects, inspector panel reflects selection.
- Node states: text + shape coding (not color alone).

### Logs & traces (25.10, 25.17)
- Log table: real `<table>` semantics or grid with row/column headers; virtualized rows keep DOM order consistent.
- Level filters: checkboxes/radio with labels; severity not color-only.
- Receipt hash cells: links with accessible names ("Receipt rcpt_8f2a, sealed").

### Provider/model config (25.6)
- Provider cards: egress posture as text badge + icon; connect buttons disabled-with-reason via `aria-disabled` + explanation.
- Secret fields: `type="password"`, no reveal without explicit toggle; vault note in `aria-describedby`.

### Settings (25.19)
- Grouped by `fieldset`/`legend` or headings; danger zone visually AND semantically separated (`role="group"` + heading "Danger zone").
- Kill switch: requires typed confirmation or hold-to-confirm with `aria-live` progress; focus management documented.

### Error recovery (25.22)
- Offline banner: `role="alert"` on transition to offline; explains what still works (read-only history) and what's disabled (with reason).
- Recovery cards: step lists (`<ol>`), each remediation action a real button/link.

### Website (W1–W5)
- Skip link to main content; landmark regions (header/nav/main/footer).
- Hero CTAs: descriptive link text ("Download Keelway for macOS" not "Click here").
- Product screenshot: `alt` describing the UI or `role="img"` + longdesc to spec.
- Pricing page (W5): marked "concept — pending approval" visually and in text; no misleading claims.
- Status page: statuses as text + icon; uptime bars have text summary.
- All interactive elements keyboard-operable; mobile nav has accessible disclosure pattern.

### CLI/TUI (C1–C2)
- Help output: consistent column alignment, commands in code font, exit codes documented; `--help` on every command group.
- Error messages: state what failed, why, and the next command to try — machine-readable `--json` errors for scripting.
- Bosun ASCII states: paired with text label in TUI (glyph alone is not sufficient).
- Desktop notifications: respect OS-level notification settings; in-app notification center is the accessible fallback (25.20).

## 3. Verification checklist (per implementation PR)

- [ ] axe-core scan clean on every new screen (existing `dev-app` axe harness)
- [ ] Keyboard-only walkthrough of critical journeys J1–J7
- [ ] 200% text scaling pass on queue, workspace, approval cards
- [ ] `prefers-reduced-motion` pass — Bosun static, no pulse
- [ ] Screen-reader pass: VoiceOver (macOS) on shell + P-10 decision flow
- [ ] Status semantics audit: no status conveyed by color alone
- [ ] Focus-return verification after every modal/drawer close

## 4. Known risks

- **Orchestration/graph views** are the highest a11y risk — canvas-based rendering must ship with the structured-list equivalent or the feature is inaccessible.
- **Timeline virtualization** can break screen-reader order; implement with `aria-setsize`/`aria-posinset` or pagination.
- **P-10 inline decisions** must not rely on hover-revealed buttons — always visible or focus-revealed with stable layout.
