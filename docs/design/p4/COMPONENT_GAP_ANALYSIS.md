# P4 — Component Inventory & Gap Analysis

> T0 deliverable · 2026-12-22 · Census basis: `docs/design/COMPONENT_INVENTORY.md` + `dev-app/src/components/ui/` on `origin/main`.

## Existing shared primitives (keep — Maritime Instrument v3)

| Component | File | States covered | P4 role |
|---|---|---|---|
| Button | `ui/Button.tsx` | default/hover/active/disabled | Action primitive |
| EmptyState | `ui/EmptyState.tsx` | empty (icon/title/body/cta) | Subsumed by StateKit `SurfaceState` — EmptyState stays for simple cases; StateKit is the umbrella |
| StatCard | `ui/StatCard.tsx` | value/trend | Overview cards |
| FilterBar | `ui/FilterBar.tsx` | filter set | Runs/Evidence list filtering |
| SemanticBadge | `ui/SemanticBadge.tsx` | tone variants | VerdictBadge + RoleBadge extend this family |
| CalloutBanner | `ui/CalloutBanner.tsx` | info/warn/danger | Surface-level banners (disconnected, degraded) |
| BrandLoader / BrandMark | `ui/` | — | Shell chrome |

## Gaps → built in T1

| Primitive | Gap it closes | Reference (research, not clone) | States required |
|---|---|---|---|
| **DataTable** | Every destination lists records (runs, bundles, approvals) — today each view hand-rolls `<table>` | Sodium (ops tables), Primer DataTable | loading (skeleton rows) / empty / failed+retry / row-click |
| **Drawer** | Inspectors (event detail, diff review, approval detail) — P-10 drawer is one-off | Quartz (inspector panels) | open/close via radix dialog, focus trap, escape |
| **CodeBlock** | Bundle JSON, manifests, logs render raw | Quartz (code views) | mono, copy button, optional language chip |
| **DiffView** | P-10 review + Evidence "proposed changes" — logic buried in `TasksDrawers` | Quartz (patch views) | hunk coloring via `--diff-add-bg/--diff-del-bg` |
| **TimelineView** | Event tape appears in ≥3 places with divergent markup | Mastra (execution traces) | mono timestamp gutter, tagged rows, empty |
| **StateKit (`SurfaceState`)** | THE umbrella: loading/empty/failed/restricted/disconnected/recovering — founder #5 requires uniform coverage | Primer (blankslate + error patterns) | all six kinds; `role="status"` vs `role="alert"` per kind |
| **RoleBadge** | Persona chips (engineer / security-approver / infra-operator) + RBAC roles — no component exists | — | tone per persona |
| **FormKit** | Environment + approval forms have inconsistent label/error wiring | Primer (forms) | label/hint/error, `aria-describedby`/`aria-invalid` |
| **VerdictBadge** | **Required by founder #6** — evidence verdicts must be visually distinct and never conflatable | — | signature-valid · integrity-verified · signer-trusted · confinement · policy · unverified · unsigned · **missing (hollow — can never look verified)** · failed |

## Conventions locked for T1

- Props-driven state (primitives never fetch); exported props interface; named export; JSDoc one-liner; imports at module top.
- Token classes only — no hex; `text-fg-muted` for secondary text, never `text-fg-dim` for content (APP-109 AA rule).
- No new npm deps — Radix dialog/tabs/popover/tooltip already present; inline SVG only (zero-dep posture).
- Tests: `src/__tests__/p4-primitives.test.tsx` — behavioral assertions per state branch.

## Defer / not needed

Charts/graphviz (no analytical charting in the five destinations — StatCard + DataTable suffice), toast system (exists), calendar/date-picker (no scheduling surfaces post-freeze), data-grid with virtualization (defer until a real list exceeds ~500 rows — YAGNI).
