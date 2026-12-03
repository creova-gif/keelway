# Harness Adapter Specification — `keelway.harness-spec/v1`

KEEL-COMP-001 WS-B. Provider-neutral capability contract for every agent
harness Keelway integrates with — external coding agents and the Keelway
native harness — exposed at `GET /v1/agent/harness/spec` and built by
`core.agents.external.harness_spec.build_harness_spec`.

## Scope

Harnesses covered:

| agent_id | display_name | transport | status |
|---|---|---|---|
| `keelway_native` | Keelway Native Harness | native | implemented |
| `claude_code` | Claude Code | hook (PreToolUse) | implemented |
| `codex_cli` | Codex CLI | hook (PreToolUse) | implemented |
| `cursor` | Cursor Agent | hook (preToolUse) | implemented |
| `opencode` | OpenCode | plugin (`tool.execute.before`) | implemented |
| `gemini_cli` | Gemini CLI | ACP (`gemini --acp`) | implemented |
| `hermes_acp` | Hermes Agent | ACP stdio | implemented |
| `pi` | Pi | — | not_implemented |
| `factory_droid` | Factory Droid | — | not_implemented |
| `antigravity` | Antigravity | — | not_implemented |
| `copilot_cli` | GitHub Copilot CLI | — | not_implemented |

Integrations are **authorized only**: adapters detect locally-installed
binaries and govern via the host's own hook/plugin/ACP surfaces. No cookie
reuse, credential scraping, or undocumented protocol access.

## Capability dimensions

Every harness entry scores 11 dimensions. Statuses:

- `supported` — committed code implements the capability end-to-end.
- `partial` — a real but incomplete path exists (evidence names it).
- `unsupported` — the adapter contract has no such capability.
- `not_implemented` — no adapter exists for the host.

Dimensions: `capability_discovery`, `session_init`, `task_submission`,
`streaming`, `tools`, `permissions`, `cancellation`, `recovery`,
`artifacts`, `usage`, `errors`.

## Transport split (the key architectural fact)

- **Hook adapters** (claude_code, codex_cli, cursor, opencode): Keelway
  *observes and governs* — `detect`, `build_launch`, `parse_hook_payload`.
  The host owns its session; Keelway never submits tasks to it. `tools`
  and `permissions` are `supported` via the co-harness policy engine;
  `session_init`/`task_submission` are `unsupported` by design.
- **ACP adapters** (gemini_cli, hermes_acp): Keelway drives a real session
  — `AcpClient.initialize` → `session_new` → `prompt`, with
  `session/request_permission` answered by policy. `session_init` and
  `task_submission` are `supported`; `streaming`, `recovery`, and `usage`
  remain `partial`/`unsupported`.
- **Native** (`keelway_native`): the agent loop owns the full lifecycle —
  SSE streaming, sandboxed tools, P-10 approvals, cost ledger, tapes.

## Honesty contract

`supported` is only claimed where code exists; every cell carries an
`evidence` pointer reviewers can verify. `?detect=true` attaches live
binary probes (never raises; failures surface as `installed: false`).

## Known gaps this spec exposes (WS-B follow-ups)

- `usage` is `partial` on ACP adapters (agent-reported fields surfaced via
  `acp.extract_usage`, none synthesized) and `unsupported` on hook
  adapters — no token/cost accounting from host hook output.
- `recovery` is `partial` on ACP adapters (`session/load` implemented,
  gated on the agent's `loadSession` capability, honest fallback to
  `session/new`) and `unsupported` on hook adapters — no session resume.
- `cancellation` is `supported` on ACP adapters (`session/cancel`) but
  `partial` on hook adapters and the native harness.
- Cursor remains `permissions: partial` until its hook schema is
  contract-tested against a pinned CLI version.
