# 06 — Product Requirements & Non-Goals
Status: BLOCKED ON GATE — conditional draft below assumes wedge G (execution assurance). Rewrite after founder decision.
Date: 2026-12-20

## Conditional MVP (if wedge G approved)
**One-sentence PRD:** `keelway verify` wraps an agent run and emits a signed evidence bundle (tool pins, policy decisions, approvals, outcomes) verifiable offline and gateable in CI.

### Acceptance candidates
- AC1: `keelway verify` runs against a recorded or live agent session; emits `evidence.json` + signature.
- AC2: `keelway inspect evidence.json` renders decisions/outcomes; `keelway check` verifies signature + chain integrity.
- AC3: GitHub Action exits non-zero when required evidence is absent/invalid.
- AC4: Bundle captures: initiating human, agent identity, tool calls w/ args+results, policy decisions, approvals, artifact digests (W-18 minimum schema).
- AC5: Works without the 70k-LOC platform — extracted core only.

### Non-goals (explicit)
- NOT a second agent runtime/control plane (OpenHands/LangSmith own that).
- NOT observability (Langfuse/Phoenix own traces).
- NOT tool-authz gateway (Permit/Arcade own per-call authz) — though evidence records authz decisions.
- NOT durable execution (Temporal).
- Mobile/desktop/multi-tenant SaaS: deferred.

## Inputs needed from founder
- Wedge decision → rewrites this doc's scope.
- Interview results → buyer persona determines AC priorities.
