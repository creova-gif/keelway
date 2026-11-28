# KEEL-APP-088 — Agent profile view (artboard 12.9)

## Status: COMPLETED

Implements the owner-signed-off 2026-11-23 design: profile view for a single
agent (run history, permissions, cost) — shipped as a drill-down panel inside
the Agents view rather than a separate route (dev-app has no URL routing).

- `AgentProfilePanel.tsx`: identity StatCards (stage / model route / prompt
  version / registry enabled+digest), permission envelope (scoped tools +
  P-10 posture + instructions), squad run history (MultiAgentTeam memberships
  + per-step status — the only honest per-agent run data that exists), and an
  explicit "per-agent spend attribution is not metered yet" cost note
- Every agent card gains a `Profile` ghost button (toggle, aria-expanded);
  panel mounts between catalog and teams sections
- Honest-data discipline: no fabricated run history — squad steps are the
  real per-agent execution record; cost shows the disclosure line instead of
  invented numbers

Evidence: tsc clean; unified-12view sweep asserts profile open/close +
permission-envelope + squad row; full dev-app suite 135/135.
