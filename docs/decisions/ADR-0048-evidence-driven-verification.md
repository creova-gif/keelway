# ADR-0048 — Evidence-Driven Verification for the Dev App Shell

**Status:** Accepted
**Date:** 2026-11-29
**Deciders:** Devin (implementation), J. Mafie (sponsor)

## Context

The unified dev app (`dev-app/`, 12 views, React 19 SPA) accumulated claims
across many agent sessions that were hard to verify: "the app is resilient",
"deep links work", "the shell survives backend death". Vitest/jsdom covers
component logic but cannot prove packaged-dist behavior, real keyboard paths,
BroadcastChannel sync, AX-tree quality, or process-death resilience.

## Decision

Two coupled decisions, both honored by KEEL-APP-091 through KEEL-APP-100:

1. **URL is derived state.** Any piece of UI selection state that *can* be a
   deep link *is* a deep link (`view`, `section`, `settings`, `task`, `seq`,
   `agent`, `workspace`). The URL is serialized from state, never parsed twice;
   popstate + boot both feed the same `parseKeelwayRoute`. Ids that need
   hydration are held *pending* and resolved on directory merge
   (`route-recovery`), never fabricated. Entities with no selection state
   (execution runs, sessions, approvals, artifacts) are intentionally
   unrouted — we do not invent UI just to make a URL work.

2. **Every behavioral claim ships a re-runnable evidence harness.** Live
   verification runs against the packaged `core/dev_app_dist` on an isolated
   `verify-keelway` stack via raw CDP (`withCdpPage`), exercising trusted
   input (`Input.dispatchKeyEvent`), real fetch paths (Alt+A → `toggleAirGap`),
   process death (SIGTERM), multi-tab sync (`Target.createTarget`), and the
   browser AX tree (`Accessibility.getFullAXTree`). Driver scripts + result
   JSONs are committed under `docs/agent-operations/evidence/<TASK>/`, so the
   proof lives in git — the repository's persistent memory — not in chat.

## Consequences

- Scorecard claims are auditable: each row cites a committed harness + result.
- Harnesses caught real bugs during development (Radix focus-restore gap,
  unpersisted custom agents, uncalled `fetchWorkspacesList`, BC-only sync
  docs drift) — evidence-first work has measurable defect yield.
- jsdom limits are documented honestly (no BroadcastChannel, no LCP, no AX
  tree); the live layer covers exactly what the unit layer cannot.

## Residuals (non-automatable)

- VoiceOver/NVDA confirmation pass on the packaged Tauri build — the AX tree
  VoiceOver traverses is audited clean, but a literal screen-reader session
  remains a human gate.
- INP requires real-user telemetry; TBT (32ms across 12-view sweep) is the
  lab proxy.
