# KEEL-APP-101 — Dev-app design conformance: brass canonical + drift guards, home/agents layout demotion

**Status**: READY_FOR_REVIEW
**Agent**: Devin (gstack `/autoplan` — CEO → Design → DX → Eng, all phases closed;
outside voice unavailable `[single-model]`, OAuth expired)
**Date**: 2026-12-01
**Branch**: `feat/app-101-design-conformance`
**Plan**: `.gstack/tmp/KEEL-APP-101-plan.md` (autoplan-amended, eng sha `7e7e969f`)

## Objective
Hold brass `#c9a45c`/`#a8854a` canonical (KEEL-APP-075, KEEL-DSN-001) and add
drift guards so the palette cannot silently regress; fix the two measured
layout/hierarchy defects from the visual audit — Home's `mt-auto` dead-space
and the Agents card's engineer-first density in builder mode.

## Acceptance criteria
- [x] Conformance vitest asserts accent-derived tokens in `tokens.css` for BOTH
      themes against `docs/design/tokens.json` (`canonical` + new
      `lightTheme.values`); teal/attention aliases remain `var(--accent*)`.
- [x] Call-site scan fails on retired teal literal `#2dd4bf` / `rgb(45,212,191…)`
      outside the `BrandMark.tsx` K-dot allowlist.
- [x] `mt-auto` removed from the Home posture grid; CDP-measured inter-section
      gap = 0px at 1440×900 (bound: ≤48px) — measured in real browser during
      capture, not jsdom.
- [x] Agents card: `Live` badge label-only; digest/version demoted to muted
      `font-mono text-[11px] text-fg-muted` span; explicit precedence with
      registry `enabled:false` veto; builder-mode chip row collapses to one
      truncated muted line; team-card member ids + steps demoted builder-only.
- [x] `isLifecycleAgentItem` requires string-only `tools` elements.
- [x] `capture.mjs` hard-fails without `KEELWAY_INSTANCE`, validates
      instance.json fields/pids/`--state-dir`, enforces the 48px gap gate.
- [x] Baseline PNGs: only `home.png` + `agents.png` committed (automation/
      chat/security micro-diffs proven nondeterministic — identical bytes
      differ run-to-run on unchanged code — reverted to HEAD).
- [x] KEEL-APP-102 jargon-audit task doc filed + indexed in ACTIVE_TASKS.

## Files modified
- `dev-app/src/components/screens/HomeOverviewView.tsx` — removed `mt-auto`.
- `dev-app/src/components/platform/AgentsWorkspaceView.tsx` — badge
  precedence/veto, label-only Live + muted digest span, builder chip collapse,
  team-card demotion (builder-gated).
- `dev-app/src/lib/customAgents.ts` — `tools.every(t => typeof t === "string")`.
- `dev-app/src/__tests__/design-conformance.test.tsx` — NEW: token conformance
  (both themes), teal-literal scan, mt-auto ratchet, badge matrix, collapse
  DOM-text assertions.
- `docs/design/tokens.json` — `lightTheme.values` fixture block.
- `docs/agent-operations/evidence/visual-baseline/capture.mjs` — preflight
  hard-fail + CDP gap gate.
- `docs/agent-operations/evidence/visual-baseline/{home,agents}.png` — recaptured.
- `docs/agent-operations/tasks/KEEL-APP-102.md` — NEW (queued follow-up).
- `docs/agent-operations/ACTIVE_TASKS.md` — APP-102 row.
- `core/dev_app_dist/` — rebuilt packaged dist (tracked release artifact).

## Tests executed & evidence
- `node node_modules/vitest/vitest.mjs run` (full suite): green — 4 files
  re-run in isolation after environmental fork-worker timeouts on the synced
  worktree FS (5 timeout flakes, all pass standalone; 0 real failures).
- `node node_modules/typescript/bin/tsc --noEmit`: clean.
- `node node_modules/vite/bin/vite.js build`: ✓ 34.2s → `core/dev_app_dist/`.
- verify-keelway stack launch (`KEELWAY_PYTHON` → main checkout `.venv`) +
  `capture.mjs --state-dir /tmp/keel-app101`: 12 PNGs; home gaps
  `[{gap:0},{gap:0},{gap:0}]` ≤ 48px bound; cleanup done.
- PNG pixel-diff (sips→BMP): home 1.66%, agents 23.3% (intended); automation/
  chat/security ≤0.16% proven nondeterministic (run1-vs-run2 identical deltas)
  → reverted.

## Known risks & blockers
- Synced-worktree FS stalls (`ETIMEDOUT`) make `npx`/vitest forks flaky —
  invoke `node node_modules/...` binaries directly; all failures were
  environmental, verified by isolated re-runs.
- Autoplan gate answer was verbally approved ("proceed") but not persisted —
  `.gstack/tmp/autoplan` lacks `run.json`; bookkeeping gap only.
- `SemanticBadge` glyph means badge textContent is `✓Live` — tests assert the
  label span, not the wrapper.

## Next recommended action
Review + merge PR; then pick up KEEL-APP-102 (per-view jargon audit) — the
remaining half of the "vibecoded" diagnosis.
