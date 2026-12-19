# KEEL-DSN-016 — Brand Kit Finalization Audit & Mark Drift Closure

## Objective

End-to-end audit of the Keelway brand kit and design system: Paper file
`01M7T488WTKN3AQNQ2K9DB40TN` (29 pages), repo design docs, shipped assets,
and competitor benchmark coverage — then close the drift found.

## Acceptance criteria

- [x] Paper file audited: 29 pages covering brand system, tokens,
      components, product screens, onboarding, mobile, CLI, motion,
      website, accessibility, iconography, deck, settings, social preview,
      V2/V3 work. Tokens hash `f8e761be` verified.
- [x] Paper ↔ code parity checked against the ratified authority split
      (KEEL-DSN-001): `tokens.json`/`tokens.v2.json` core values match;
      `web-next/src/styles/tokens.css` resynced to include the `--z-*`
      layering scale (DS2 §shell).
- [x] Mark supersession verified file-wide: code (`web-next` `mark.tsx`,
      `dev-app` `BrandMark.tsx`, `favicon.svg`), desktop Tauri icons, and
      Paper brand boards all ship the 2×2 rounded-square grid mark.
- [x] Stale mark instances closed:
      - Paper page 30 social cards (`a8X3`, `a8XQ`) — 3×3 lattice icon
        (pre-rebrand variant) replaced with the canonical 2×2 mark SVG;
        card-1 wordmark corrected to "Keelway" Inter 700 sentence case.
      - `DESIGN.md` §Mark rewritten from retired K′ geometry to canonical
        2×2 grid spec (viewBox 28, four 11×11 rects rx 2.5, `--accent` /
        `--mark-neutral` + `--mark-neutral-stroke`).
      - `DS2_FOUNDATIONS.md` §7, `IMPLEMENTATION_HANDOFF.md` manifest +
        changelog (2.0.1), `BRAND_AUDIT_V2.md` + `DESIGN_V2_SIGNOFF.md`
        update banners.
- [x] Prior audit debt re-verified: "Unified 12-View" rename landed
      (`README.md`, `PlatformViewId` = 12 values incl. `"chat"`/`"home"`);
      desktop icon provenance resolved (grid-tile regeneration,
      KEEL-WEB-066); shipped `og-image.jpg` + `icon.png` confirmed on the
      current mark.

## Files modified

- `DESIGN.md` — §Mark rewrite (K′ → 2×2 grid); prime/accent-pair and
  asset-source references updated.
- `docs/design/DS2_FOUNDATIONS.md` — iconography brand-mark line.
- `docs/design/IMPLEMENTATION_HANDOFF.md` — asset manifest rows, v2.0
  versioning line, changelog 2.0.1 entry.
- `docs/design/BRAND_AUDIT_V2.md` — KEEL-WEB-066 update banner (desktop
  icon provenance gap closed).
- `docs/release/DESIGN_V2_SIGNOFF.md` — mark-supersession annotation.
- `docs/design/COMPLETENESS_AUDIT.md` — item 2 resolved (12-view naming
  verified shipped).
- `web-next/src/styles/tokens.css` — regenerated via `tokens-sync`;
  adds `--z-sticky/overlay/popover/modal/toast` in both themes.
- Paper file `01M7T488WTKN3AQNQ2K9DB40TN` — page 30 social card mark
  swaps + wordmark case/weight fix.

## Risks / notes

- Historical task records (`KEEL-WEB-038/059/061/066`, dated audits)
  intentionally keep K′ references — they describe point-in-time truth.
- Registry corrections applied this pass: `KEEL-WEB-064/065/066` were
  stale `READY_FOR_REVIEW` — verified MERGED on origin (PRs #430/#431/#436).
  `IMPLEMENTATION_HANDOFF.md` §7 founder decisions: tagline (WEB-060) and
  Sorvex `/labs` section (WEB-059→065) marked resolved; only W5 pricing
  remains open (concept only, not for implementation).
- Local `main` ref was stale (f09dd5cb); fast-forwarded to origin/main
  (63c3573a). This working branch carries 37 unmerged commits incl. the
  original WEB-066 history — origin/main holds the squash-merged
  equivalent, so content parity is verified but a rebase will rewrite it.

## Live verification (dev-app, isolated stack)

Follow-up pass drove the real app via `verify-keelway`
(apiBaseUrl `http://127.0.0.1:49715`, stateDir `/tmp/keelway-verify-dsn016`,
evidence `/tmp/keelway-evidence-dsn016/`):

- Onboarding → 12-view rail (Home/IDE/Agents/Chat/PM/Product/Automation/
  Marketplace/Security/Documentation/Operations/No-Code Builder),
  Bosun companion, composer model picker, "chain verified" status bar —
  all rendering to DS2 spec.
- Per-view screenshots: `00-boot`, `02-shell`, `03-automation` (KFlow DAG
  + bidirectional AST code studio, P-10 locks, `awaiting-run` honesty
  markers), `04-operations` (BYOM spend, quota pools, SLOs, Co-Harness,
  pricing simulator), `05-security` (compliance evaluator, SCIM/quorum),
  `06-home`, `07-settings` (grouped nav + agent manifest registry).

### Bug found & fixed during verification

- `TasksWorkspace.tsx` crashed (whitescreen via error boundary) when
  persisted sessions returned sparse `AgentRunState` missing `plan` /
  `recent_events` — `.map` on `undefined`. Root-caused to the API
  boundary: `normalizeRunState` added in `dev-app/src/lib/agentLoopApi.ts`,
  applied to all six endpoints returning `AgentRunState` (run, status,
  step, approve, cancel, resume). Fixed 9 vitest failures incl. timeouts.
- Result: `vitest` 347/347 green across 52 files, `tsc --noEmit` clean,
  `vite build` clean, `core/dev_app_dist` rebuilt. Commit `e7ab6ebe`.

### Canvas parity with artboard 25.12

- The Paper board colors workflow nodes by *type* (trigger gold, planner
  blue, P-10 gate pink, deploy mint, blocked dashed) while the shipped
  `WorkflowCanvasPanel` used a single `--accent` for everything. Shipped
  canvas now implements per-type accent framing: `nodeTone()` infers type
  from role/tool/name, node cards get tone-colored small-caps labels +
  border + subtle fill, edges take the source tone at 0.6 opacity with a
  dashed style into gate nodes, and a tone legend renders under the SVG.
  Verified live (`12-canvas-tones-fixed.png`): trigger→planner→gate→deploy
  chain renders gold/blue/pink/mint matching the board.
- Board layout parity extended: palette rail (6 typed node presets with
  tone-colored affordances), inspector panel (type/role/tool/layer/deps +
  gate decision note), and NODE SEQUENCE footer (topo-ordered chain +
  edge/gate counts). Verified live (`13`/`14-editor-full.png`).
- OrchestrationMap (board 25.8): node cards now tint border+fill by live
  status — running blue (`--status-running`), needs_approval gold —
  matching the board where the executing coder card is blue-bordered.
  Edges already carried the same status palette.
