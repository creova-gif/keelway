# P4 — Design Token Specification

> T0 deliverable · 2026-12-22 · Maritime Instrument v3, retained per founder #5. Verified inventory: `dev-app/src/styles/tokens.css` (~190 custom properties) — this doc organizes, doesn't modify.

## 1. Layers

| Layer | Tokens | Rule |
|---|---|---|
| Surface | `--bg-canvas`, `--bg-chrome`, `--bg-surface`, `--bg-surface-elevated`, `--bg-code` | Canvas < chrome < surface < elevated — hierarchy by lightness, never shadows for depth |
| Foreground | `--fg-primary`, `--fg-muted`, `--fg-dim`, `--fg-disabled` | **Content text: `--fg-primary`/`--fg-muted` only** — `--fg-dim` fails AA on surface bg (APP-109); `--fg-disabled` for non-interactive affordances only |
| Borders | `--border-subtle`, `--border-control`, `--border-strong`, `--border-focus` | `subtle` containers, `control` inputs, `focus` on `:focus-visible` |
| Accent | `--accent`, `--accent-ink`, `--accent-subtle` | One accent — the instrument needle; used for active nav, verified states, primary CTA |
| Semantic | `--status-ok(-ink/-subtle)`, `--status-warning(-ink/-subtle)`, `--status-running(-subtle)`, `--red-danger/-ink/-surface`, `--teal-accent/-ink/-surface`, `--attn-ochre(-ink/-subtle)` | Badges/verdicts use subtle-bg + ink-fg pairs for AA |
| Diffs | `--diff-add-bg`, `--diff-del-bg` | DiffView/CodeBlock additions/deletions |
| **Instrument states** | `--run`, `--pause`, `--halt`, `--verify`, `--deliberate`, `--gather`, `--gate`, `--done`, `--fail`, `--retry`, `--timeout`, `--unknown`, `--off`, `--rest`, `--mark-neutral(-stroke)` | Run lifecycle vocabulary — StateKit + VerdictBadge + TimelineView tones come from this set, not generic green/red |
| Type | `--font-sans` (Inter, self-hosted woff2), `--font-mono` (JetBrains Mono), `--font-size-ui`, `--font-size-code`, `--line-height-ui` | No external fonts — disconnected-deployment requirement already met |
| Space | `--space-xs`…`--space-2xl` | 4pt base grid; component padding from this scale only |
| Radius | `--radius-xs`, `--radius-sm`, `--radius-md` | Instrument flatness — never pill except StatusDot |
| Motion | `--dur-fast/base/slow/snap`, `--ease-settle/release/state`, `--deliberate` | `--deliberate` = the signature slow ease for state transitions (feels instrument-calibrated, not snappy) |
| Layout | `--shell-sidebar-w`, `--shell-rail-w`, `--shell-inspector-w`, `--shell-review-w`, `--shell-statusbar-h`, `--row-h`, `--table-row-h`, `--task-row-h`, `--control-h-sm/md` | Column widths + row heights are tokens — new layouts use these, don't hardcode px |
| Z | `--z-sticky`, `--z-overlay`, `--z-popover`, `--z-modal`, `--z-toast` | Drawer = `--z-modal` family |
| Shadow | `--shadow-popover`, `--shadow-modal` | Only for floating layers — surfaces stay flat |

## 2. Rules for T1 components

- Badge pattern: `bg-[var(--tone-subtle)] text-[var(--tone-ink)] border` — never saturated fill for inline verdicts.
- `VerdictBadge missing` = transparent bg + `--border-strong` dashed outline + `--fg-muted` text — visually *absent*, unambiguous.
- `SurfaceState failed/disconnected` → `--red-*`; `restricted` → `--attn-ochre-*` (attention, not error); `loading` → `--fg-muted` pulse, `role="status"`.
- Mono (`--font-mono` + `--font-size-code`) for: hashes, event rows, code, diffs, bundle fields — evidence is always mono.
- New token additions require DESIGN.md update — don't invent tokens inside components.

## 3. Reference discipline (founder #5)

Quartz → code/diff density cues. Sodium → table density + column alignment. Mastra → timestamp-gutter trace rows. Primer → form/blankslate accessibility patterns. coss → restraint check. **Tokens are ours; references inform layout density and interaction only.**
