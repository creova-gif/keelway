# KEEL-APP-089 — Agent builder / creation flow (artboard 12.10)

## Status: COMPLETED

Implements the owner-signed-off 2026-11-23 design: creation flow for
registering a new agent, backed by the shipped AgentSpec v1 compiler.

- `agentBuilderApi.ts` (new): same-origin `/v1/agent/builder/*` client —
  `fetchAgentBuilderTemplates()` (GET templates, builtin fallback),
  `buildAgentSpec()` (pure keelway.spec/v1 compiler matching
  `core/agents/spec.py` field-for-field), `scaffoldAgentSpec()` (POST
  scaffold, honest three-state outcome: registered / offline / rejected)
- `AgentsWorkspaceView` create section upgraded: template picker prefills
  role/instructions/tools/budget from the 5 builtin templates; new spec
  fields — model routing policy (local_first/local_only/cloud_only),
  deployment target, USD-per-run + max-steps budget, eval gate command;
  live "Preview compiled AgentSpec v1" JSON; disabled submit until spec
  compiles
- Honest registration lifecycle (epistemic invariant): scaffold success →
  agent card gets `live` badge + manifest digest + status line with
  target_dir/tests_passed; unreachable backend → "Local draft" badge +
  "backend unreachable, agent is not registered" status; rejected →
  status line carries the HTTP detail. `LifecycleAgentItem` extended with
  `registration` + `manifestDigest`
- Debugged: form submit in jsdom relied on activation behavior — moved to
  explicit `type="button"` + `onClick`; stale `e.preventDefault()` on a
  no-arg call was silently killing the handler (thrown TypeError before
  any state update)

Evidence: tsc clean; unified-12view sweep asserts template prefill,
compiled-spec preview, and honest Local draft outcome; 135/135 tests.
