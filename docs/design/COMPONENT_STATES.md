# Keelway Component States — V2.0 §6

> KEEL-DSN-013 · 2026-12-01 · The complete state matrix every component must implement. "Base" = canonical dark theme unless noted. All components additionally support: keyboard focus, `prefers-reduced-motion`, dark/light/system/HC themes, and the three densities.

State legend: **D**efault · **H**over · **F**ocus-visible · **A**ctive/pressed · **S**elected · **Di**sabled · **De**structive variant · **Ro** read-only · **E**mpty/loading/error where applicable.

## 1. Actions

| Component | Required states & rules |
|---|---|
| Button (primary) | brass fill/ink text · hover `--accent-deep` · active 95% brightness · focus `--accent-ring` · disabled 40% opacity + `aria-disabled` · one primary per view |
| Button (secondary) | hairline `--rule-strong` border · hover `--surface-elevated` · same focus/disabled |
| Button (tertiary/link) | text-only `--accent` · hover underline · focus ring · visited state N/A (product) |
| Icon button | 32/28/24px by density · tooltip on hover+focus · `aria-label` required · toggle variant shows pressed state |
| Destructive button | `--error` border/text on transparent, or `--error` fill for confirm dialogs · requires confirmation step for irreversible actions · never adjacent to primary without separation |

## 2. Inputs

| Component | Required states & rules |
|---|---|
| Text input | hairline `--rule` · hover `--rule-strong` · focus `--accent` border + ring · error `--error` border + message (never color alone) · disabled 40% · read-only = no border change but `aria-readonly` + muted bg |
| Textarea | same as input + resize handle visible on hover/focus only |
| Select / combobox | closed = input styling + chevron · open = `--surface-elevated` + `--rule-strong` · option hover `--surface` · selected `--accent-wash` + check · keyboard: typeahead, arrows, Enter, Esc |
| Search | leading icon, `⌘K` affordance where applicable · clear button appears when non-empty · result-count live region optional |
| Toggle/switch | on = `--accent` track · off = `--rule-strong` · knob `--ink` · focus ring · `role="switch"` + `aria-checked` |
| Checkbox/radio | 16px, `--accent` check/fill when checked · indeterminate state for tri-state (required by bulk-select) · focus ring |

## 3. Navigation

| Component | Required states & rules |
|---|---|
| Rail item | default muted icon · hover `--surface` · active `--accent` icon + `--accent-wash` bg + left indicator bar · collapsed rail = icon + tooltip · `aria-current="page"` |
| Sidebar item | same grammar, 13px labels · section headers mono 11px uppercase dim |
| Tabs | active = `--ink` text + 2px `--accent` underline · inactive `--muted` · overflow scrolls, never wraps · arrow-key navigation |
| Breadcrumbs | separators muted · current page `--ink` non-link · overflow collapses middle with `…` menu |
| Command palette (⌘K) | overlay `--z-modal` + scrim · input top · grouped results (actions/views/agents/tasks) · selected row `--accent-wash` · footer shows key hints · Esc closes, focus restores |

## 4. Data display

| Component | Required states & rules |
|---|---|
| Data table | header mono 11px uppercase dim · row hover `--surface` · selected `--accent-wash` · sortable headers show direction glyph · sticky header on scroll · empty = dedicated empty state (not blank) · loading = skeleton rows matching row height |
| Task/agent list row | status dot (semantic) + title + mono meta · hover reveals actions · attention-needed rows get `--accent` left border · drag handle only where reorder is real |
| Stat card | kicker mono dim + value Inter + subline · loading = shimmer on value only · error = `--error` value + retry affordance |
| Receipt line | `rcpt_*` mono + verdict chip (ALLOW green / DENY red / EVAL amber=accent) + signature status · never truncates hash (mono scroll or copy button) |
| Status label/chip | dot + text always · variants: neutral/success/warning/error/info/running/gated · `running` may pulse ≤2s loop, off under reduced-motion |
| Code block | `--surface` panel, mono, syntax colors from existing diff palette · copy button on hover/focus · line numbers optional · horizontal scroll, never wrap code |
| Log viewer | mono, auto-scroll with "jump to bottom" pill when scrolled up · severity colors · timestamps dim mono · virtualized for >500 rows |
| Charts/telemetry | line/bar/area with `--accent` primary, semantic colors for status series · always paired with text summary or table fallback · no animation on data change under reduced-motion |

## 5. Overlays

| Component | Required states & rules |
|---|---|
| Modal/dialog | scrim `rgb(0 0 0 / 50%)` · panel `--surface-elevated` + `--rule-strong` · title + description + actions right-aligned (primary last in LTR) · Esc + scrim-click dismiss (except destructive-confirm requiring explicit choice) · focus trapped, returns on close |
| Approval dialog (P-10) | **calmest surface in system** — static double brass ring motif optional · shows capability, scope, tier, consequence · Approve-once / Deny equal-weight buttons (deny not styled destructive-red to avoid alarm bias; label carries weight) · nonce expiry shown |
| Drawer | slides from right, `--z-drawer` · resizable where spec'd · Esc closes |
| Context menu | `--surface-elevated` + `--rule-strong` · keyboard navigable · destructive items grouped at bottom with separator |
| Popover/tooltip | tooltip on hover+focus, 300ms delay · popover interactive, tooltip never contains actions |
| Toast | top-right, max 3, auto-dismiss 4s (errors persist until dismissed) · `role="status"`/`alert` · action button optional · entrance 220ms transform only |

## 6. Workflow/canvas

| Component | Required states & rules |
|---|---|
| Workflow node | type kicker + name + state · states: idle/queued/running/gated/blocked/done/failed/cancelled · gated = static double brass ring · running = bounded pulse · edges show data flow, gates shown as distinct node type |
| Connector | hairline `--rule` default · active run path `--accent` · dashed for optional/conditional · never color-alone (gate nodes labeled) |
| Canvas toolbar | zoom controls, fit, minimap toggle · keyboard: arrows nudge, Del removes (with confirm for gated nodes) |

## 7. Companion (Bosun) states

16 `TaskState`-mapped states — full spec in `CHARACTER_ENGINEERING.md` + page 22-B. Dock variants: full (dedicated surfaces), compact (default strip), pip (draggable). Toggles: visibility, animation, reduced-motion honored, voice off by default.

## 8. System states (cross-cutting)

| State | Presentation rule |
|---|---|
| Empty (first use) | illustration-free: mono kicker + one-line explanation + single primary action · never generic "nothing here" |
| Loading | skeletons matching final layout · no spinners except inline button submits · screen-reader `aria-busy` |
| Error | `--error` text + what failed + recovery action · never raw stack traces (error_disclosure rules) |
| Disconnected/offline | runtime-health dot red + `offline — read-only` status-bar text + affected actions disabled with reason · Bosun dims to offline state |
| Degraded | per-feature badges (e.g., "model fallback active") · never global alarm for partial degradation |
| Recovery | after error resolution, toast confirms + focus moves to logical next element |

## 9. Implementation checklist per component

- [ ] All states in §1–8 implemented (not just default)
- [ ] `:focus-visible` styled in every theme incl. HC
- [ ] Keyboard operable end-to-end (open/close/navigate/activate)
- [ ] `aria-*` semantics correct (role, name, state, live region where needed)
- [ ] Reduced-motion path verified
- [ ] 200% text scaling verified
- [ ] Dark + light + HC themes verified
- [ ] Density variants verified
- [ ] Status not color-alone
- [ ] Component spec added to canonical DS §6 before merge
