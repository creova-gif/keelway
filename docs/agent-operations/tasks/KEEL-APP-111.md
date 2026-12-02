# KEEL-APP-111 — Orchestration graph + accessible list (artboard 25.8, traceability backlog #6)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-111-orchestration-map`
- **Design source**: Paper artboard **25.8 — Multi-agent orchestration** (`SCREEN_INVENTORY_V2.md` row 13), `IMPLEMENTATION_TRACEABILITY.md` §2 row "25.8/25.25 Orchestration + command center" + §3 item 6, `ACCESSIBILITY_V2.md` a11y contract

## Objective

Ship the delegation-graph view flagged as "new view, highest a11y cost": agents as nodes grouped by SDLC stage, team execution-step handoffs as edges carrying the receiving agent's real delegation envelope (tool scopes) and P-10 gate flag, an attention roll-up, and a fully semantic list alternative — per the traceability rule that the graph must never be the only representation.

## What changed

| File | Change |
|---|---|
| `dev-app/src/components/platform/OrchestrationMap.tsx` | **New component** (~415 lines). Nodes = `LifecycleAgentItem`s bucketed into 9 SDLC stage columns (Requirements → Evaluate + Orchestrator lane for `1–8. End-to-End`/`Custom Lifecycle`); deterministic grid layout in an `overflow-x-auto` canvas. Edges derived from `MultiAgentTeamItem.executionSteps` — consecutive steps with different `agentId`s become delegation edges styled by step status (done/running/needs_approval/ready → ok/running/ochre/muted, needs_approval dashed). **Honest data only**: envelope = receiving agent's declared `tools[]` + `requiresP10`; nothing fabricated. Attention roll-up badges (gated agents / held teams / pending delegations, "no gates held" when clean). Graph/List segmented toggle: graph = decorative `aria-hidden` SVG bezier layer + real `<button>` nodes (Bosun pip status, P10 marker, `aria-pressed` selection); list = `<ol>` of every delegation with from→to, action, team, status, tool count, P-10 gate. Node select → delegation detail region (model, envelope, receives-from/delegates-to, teams) + `onOpenProfile` drill-down. Empty state when no cross-agent handoffs exist. |
| `dev-app/src/components/platform/AgentsWorkspaceView.tsx` | Catalog/Map pane toggle under the header (`aria-pressed` buttons); map pane renders `OrchestrationMap` with `localAgents`/`localTeams` and reuses the existing `AgentProfilePanel` + controlled/uncontrolled `profiledAgentId` flow (`?agent=` deep links keep working). Catalog pane unchanged — all existing sections render inside the `catalog` branch. |
| `dev-app/src/__tests__/orchestration-map.test.tsx` | **New** — 5 tests: graph renders 12 nodes + attention roll-up + axe clean; list mode shows all 7 real delegation edges with envelopes/P-10 markers; node select opens detail + `onOpenProfile`; honest empty state; AgentsWorkspaceView pane-toggle integration incl. profile drill-down. |
| `core/dev_app_dist/` | Rebuilt via `npm run build` (OrchestrationMap bundles into the `AgentsWorkspaceView` chunk). |

## Design decisions

- **Pane toggle, not a new rail view**: artboard 25.8 is a sub-surface of the Agents workspace; a `catalog | map` toggle keeps one `PlatformViewId` and mirrors the `?pane=` convention used by ApprovalQueueView without adding routing surface.
- **Edges = consecutive differing-agent steps**: intra-agent step transitions are not delegations and are skipped. Duplicate edges between the same agent pair get a small perpendicular fan-out offset (`idx % 3`) so parallel team handoffs stay visible.
- **Stage bucketing**: leading-integer parse of `agent.stage` → columns 1/2/3/(4 impl+review)/5 (testing+security+automation)/7/8/9; non-numeric stages (`1–8. End-to-End`, `Custom Lifecycle`) land in the rightmost "Orchestrator" lane. Column labels are canonical SDLC names, not raw stage strings.
- **A11y contract honored**: SVG is `aria-hidden`; every node is a keyboard-focusable button with a full sentence `aria-label`; the list mode is a real `<ol>` carrying identical information; selection state via `aria-pressed`; detail region has its own `aria-label`; axe verified on the section.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/orchestration-map.test.tsx`: 5/5 pass
- `npx vitest run` (full suite): **230/230 pass** (35 files)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- Graph is a **catalog topology** view — edges reflect the declared team playbooks (`executionSteps`), not live run state; copy says "delegations across N teams" without claiming live telemetry. Wiring live `/v1/agent/runs` handoffs is future work once the backend exposes per-step delegation events.
- Node buttons are HTML-over-SVG (not SVG `<a>`), so edges are decorative-only; all relationship data lives in the list + detail region — intentional per the "highest a11y cost" flag.
- 9 columns × ~232px ≈ 2.1k px canvas — horizontal scroll on narrow viewports; acceptable for an operational map, noted for a future minimap/zoom pass.

## Next

- Traceability §3 item 7: Settings reorganization (sections + danger zone + theme/density/contrast prefs persistence)
- Optional: live-run edge overlay when `/v1/agent/runs` exposes step-level delegation events
