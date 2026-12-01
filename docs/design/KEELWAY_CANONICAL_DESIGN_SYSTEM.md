# Keelway Canonical Design System

> **Status**: canonical (2026-12-15) · program: `KEELWAY_FRONTIER_UIUX_MASTER_PROMPT.md` Phase 1
> **Scope**: the single design language for every Keelway surface — web, desktop (Tauri), CLI/TUI, gateway console, companion.
> **Sources of truth**: `tokens.json` (machine registry) ↔ `dev-app/src/styles/tokens.css` ↔ `web-next/src/styles/tokens.css` (generated, parity-gated by `design-token-check` in CI) ↔ Paper file `01M7T488WTKN3AQNQ2K9DB40TN`.
> **Supersedes**: ad-hoc per-surface styling decisions; nothing here overrides `AGENTS.md` §10 (`DESIGN.md` remains the aesthetic brief — this doc is its operational contract).

## 1. Design principles

1. **Instrument, not dashboard.** Keelway reads as a precision maritime instrument: dark canvas, hairline rules, mono labels, brass accent reserved for *attention and identity* — never decoration.
2. **Honesty over polish.** UI states reflect real runtime state only. No fabricated progress, no implied execution, no optimistic lies. (See §8 — this is a system invariant, not a style choice.)
3. **Governance is the product.** P-10 gates, receipts, egress posture, and licence state are first-class visual citizens — they get dedicated surfaces, not footnotes.
4. **Local-first legibility.** Every surface must work with zero network, zero cloud fonts at runtime (fonts are bundled), and reduced motion.

## 2. Token architecture — three layers

| Layer | Paper tokens | Code tokens | Rule |
|---|---|---|---|
| Primitive | raw hex/px values | never used directly in components | may only appear inside token definitions |
| Semantic | `--accent`, `--surface`, `--rule`, `--status-*` | `var(--accent)` etc. in `tokens.css` | the only layer components consume |
| Component | `--r-panel`, `--fs-body`, spacing steps | same names | per-surface overrides forbidden |

**Parity contract**: `tokens.json` is the registry; `make tokens-sync` regenerates `web-next` copy; CI `design-token-check` fails on drift. Any token change = update `tokens.json` → `tokens.css` → Paper `set_tokens` → PR.

### Core palette (verified identical across Paper/code/web)

| Role | Value | Usage |
|---|---|---|
| Canvas | `#08090A` | app background, terminal bg |
| Surface | `rgb(255 255 255 / 4%)` | cards, panels |
| Surface elevated | `rgb(255 255 255 / 8%)` | popovers, dialogs |
| Ink | `#F4F5F5` | primary text |
| Muted | `#9BA1A6` | secondary text, metadata |
| Dim | `#5D6268` (product) / `#8a9096` (website captions — AA exception, see TOKENS.md) | decorative-only product use |
| Accent (brass) | `#C9A45C` | attention, gates, active nav, brand mark |
| Accent deep | `#A8854A` | light-theme accent, pressed states |
| Accent wash | `rgb(201 164 92 / 12%)` | selected rows, highlight fills |
| Accent ring | `rgb(201 164 92 / 35%)` | focus ring (WCAG 1.4.11 verified ≥3:1) |
| Success | `#6FAE8E` | verified, allowed, healthy |
| Danger | `#B0564E` | denied-policy, failed, destructive |
| Info/running | `#6F87A3` | in-progress, queued, informational |

**Accent discipline**: brass appears only for (a) brand mark, (b) attention-required items (P-10 gates, warnings), (c) active/focused navigation. If a screen has >15% brass coverage it is wrong.

## 3. Typography

| Role | Family | Notes |
|---|---|---|
| UI / body | Inter | bundled; `--fs-body` 17px product |
| Data / labels / code | JetBrains Mono | receipts, IDs, commands, metrics — anything machine-originated |
| Display | Inter 600+ | marketing/hero only; product headings stay ≤28px reference |

Rules: mono for anything the runtime emitted (receipt IDs, hashes, state names); sentence case for labels; `letter-spacing: 0.1em` + uppercase mono for section kickers (`NEEDS YOU`, `SOVEREIGNTY`).

## 4. Geometry & elevation

| Token | Value | Use |
|---|---|---|
| `--r-control` | 6px | buttons, inputs, chips |
| `--r-panel` | 10px | cards, panels, tables (product) |
| `--r-tile` | 14px | marketing tiles only |
| `--rule` | `rgb(255 255 255 / 6%)` | hairline separators |
| `--rule-strong` | `rgb(255 255 255 / 12%)` | card borders, focus-adjacent rules |

Elevation is **border + wash, not shadow**: `surface` fill + `rule`/`rule-strong` border. No drop shadows in product UI (shadow = marketing only).

## 5. Layout grammar

- **App shell**: left rail (200px, 12 `PlatformViewId`s in fixed order) + top bar (view title, runtime health dot, ⌘K, Bosun) + content.
- **Rail footer**: posture block (air-gap, egress bytes, chain state) — always visible, never collapsible.
- **Content**: 16–24px padding, 12–16px gaps, stat cards → attention queue → detail panels → Bosun dock strip (bottom, persistent).
- **Bosun dock**: compact variant on every product surface; full variant only in dedicated companion surfaces.

## 6. Component grammar (canonical patterns)

| Pattern | Spec | Canonical example |
|---|---|---|
| Stat card | kicker (mono, dim) + value (Inter 22–28px) + subline | Control Room `NEEDS YOU` |
| Attention row | status dot (semantic color) + description + mono meta right | Attention queue |
| Receipt line | `rcpt_*` mono + ALLOW/DENY/EVAL + sig status | Monitoring tape |
| Gate card | capability + scope + tier + Approve-once/Deny pair | Governance pending approvals |
| Node card (canvas) | type kicker + name + constraint line + honest state | Workflow canvas |
| Bosun strip | glyph + state label + one-line honest description + ASCII | every screen footer |
| Terminal window | dark panel, mono, `❯` prompts, colored verdicts | CLI artboard E |

## 7. Motion

- **Allowed**: transform/opacity only; ≤300ms; `cubic-bezier(0.22,1,0.36,1)` default ease; WAAPI one-shot state-change acknowledgment (Bosun P3 pattern).
- **Forbidden**: layout-thrashing animations, looping decorative motion in product UI, autoplay anything.
- **Reduced motion**: `prefers-reduced-motion` → all animation off, state conveyed by static glyph + color + text (never color alone).

## 8. State honesty contract (system invariant)

1. Never render an executing/running animation unless a live run exists.
2. `offline` is derived from transport reachability, never a stored enum.
3. `DENY` is a policy outcome (danger color, sealed receipt) — not `failed`.
4. Unknown statuses render raw text + `unknown` glyph; never guess.
5. `awaiting_approval` is the calmest state in the system (static double brass ring) — the gate is the brand.
6. Every screen names what it *cannot* claim (e.g., "dry-run writes no receipts").

## 9. Accessibility baseline (WCAG 2.1 AA)

- Focus ring `--accent-ring` ≥3:1 on canvas/surface (verified 8.49:1 dark, 3.29:1 light).
- All interactive elements named; landmarks: banner/nav/main/aside/footer; h1→h3 no skips.
- Live regions (`aria-live="polite"`) announce state changes only — no per-frame spam.
- Status never color-alone: dot + text label + (for Bosun) glyph shape.
- Keyboard: ⌘K palette, full view nav, Esc dismiss; focus restore on dialog close.

## 10. Surface mapping

| Surface | Implementation | Token source |
|---|---|---|
| dev-app (desktop/web dev) | React + `tokens.css` | direct |
| web-next (marketing + app) | Next.js + generated `tokens.css` | `make tokens-sync` |
| Tauri desktop | same dev-app bundle | same |
| CLI/TUI | ANSI truecolor mapped 1:1 to semantic tokens | `keelway-mcp-gateway` |
| Paper | token export hash `f8e761be` | `set_tokens` |

## 11. Change control

- Token changes require `tokens.json` + both `tokens.css` + Paper update in one PR.
- New component patterns get added to §6 *before* implementation.
- Deviations require an ADR in `docs/decisions/`.
- Screen designs live in Paper pages 01–23; this doc governs them all.
