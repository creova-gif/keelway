# Surface Era Audit — Phase C (KEEL-DSN-018 · 2026-12-30 · Devin)

Portfolio-transformation Phase C: verify every shipped UI surface against the
Maritime Instrument v3 system (Paper file `01M7T488WTKN3AQNQ2K9DB40TN`,
token hash `f8e761be`). Audit-only — no code changes; dev-app console
surfaces are under active P4 redesign (draft PRs #465–470).

## Verified in-sync (no action)

| Surface | Evidence |
|---|---|
| `dev-app` (12-view, `/app`) | `styles/tokens.css` — canvas `#08090a`, brass `#c9a45c`, `--brass-deep` light accent `#a8854a`; legacy `--teal-*` names aliased to brass (KEEL-APP-041 pattern); light theme matches Paper 02.5 reference board |
| `web-next` (marketing, `kora`) | Full v3 route set live (`/about` `/product` `/pricing` `/changelog` `/contact` `/sign-in` + `blog` `community` `docs` `downloads` `labs` `legal` `offline` `security` `signup` `status`); tokens match Paper 1:1 |
| Sorvex Labs `/labs*` | Aurora blobs + drift animation ARE the sanctioned steel-accent register (Paper 28.1–28.4, KEEL-WEB-059/061) — deliberately distinct, not Maritime |
| Honesty markers | `[Simulated]` hatch badge, `EXAMPLE DATA`, `No counter yet` present across dev-app (`SemanticBadge`, `apiFallbacks`, `StatusBarEgress`) and studio copy — the "code wins" contract holds |
| `studio.css` freshness | Rebuild gate green (Phase B, KEEL-REL-074 run) |

## Findings

### C-1 — `web-console` ships the retired Zinc+Teal era (P2)
Served at `/console` + `/web-console` by `core.main:app`, linked from
Studio ("Open Web Console ↗"). Its `:root` declares the retired palette
verbatim (`--accent: #2DD4BF` "Keelway Teal", `--amber: #D4D4D8`
"Monochrome Zinc Secondary") — while its header mark was already swapped
to the new 2×2 brass grid (KEEL-WEB-066, Dec 6). Result: **new mark on a
dead-era palette** — the most visibly inconsistent surface in the
product. DESIGN.md: Maritime "supersedes all earlier color systems".

### C-2 — `core/studio` IDE accent is retired teal (P2)
The Studio IDE (`/studio`, wheel-bundled, `/v1/platform/studio/*`) keeps
its own IDE token spec (`core/studio/DESIGN.md` — dark/light/hc), which
is legitimate surface separation. But the accent value itself is the
retired era teal (`45 212 191` dark, `15 118 110` light, `94 234 212`
hc) — not a distinct Studio register, just the pre-Maritime value never
migrated. Its 2×2 brass mark now sits next to teal CTAs.

### C-3 — Missing-screen gaps (already tracked, no action)
`SCREEN_INVENTORY_V2.md` classifies all 30 §8 screens; ~11 gaps
(onboarding flow, workspace creation, agent wizard, sessions, model
config, MCP matrix, schedules, skills library, updates, account) are
ranked for page-25 artboards. Noted here so Phase C records full-state;
the gap work belongs to the DSN program, not this audit.

## Recommended fix shape
Token-level flip only — same zero-component-edit pattern as KEEL-APP-041
(~290 teal usages flipped via one token mapping). For `web-console`:
replace the `:root` palette block with Maritime equivalents (teal→brass,
zinc→ink/fog neutrals). For `core/studio`: remap `--accent`/`--on-accent`
in all three theme blocks to the brass pair (`201 164 92` / deep
`168 133 74`) — the IDE keeps its own layout tokens, only the accent
family moves. No Paper artboards required (color-system migration, not
new design); owner sign-off needed only if Studio is intended to keep a
visually distinct accent register.

## Method notes
Static token analysis + route/service tracing + Paper token cross-ref.
Live screenshot verification deferred: `verify-keelway` harness exists,
but `/app` surfaces are mid-redesign in the P4 draft chain — a visual
pass has higher signal after those land.
