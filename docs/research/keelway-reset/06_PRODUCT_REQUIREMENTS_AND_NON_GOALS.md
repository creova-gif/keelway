# 06 — Product Requirements & Non-Goals
Status: **ACTIVE** — wedge G approved 2026-12-20 (recorded in `16`)
Date: 2026-12-20 (updated post-approval, post-spike)

## Product

**One-sentence PRD:** `keelway verify` is an agent-neutral evidence layer: it turns an agent run (recorded transcript or wrapped execution) into a signed, exportable bundle proving what ran, what was allowed, and what passed — verifiable offline, gateable in CI, no platform install.

**Positioning:** CLI + CI gate, not a platform. Open core (evidence format + verify CLI), paid later on team policy/retention/compliance exports.

## Users & jobs

| Persona | Job | Evidence |
|---|---|---|
| Platform/dev-tooling lead at agent-in-production company | answer "what did the agent actually do last night" for review/incident | approval-fatigue issues (W-15), agent-IR guidance (W-17) |
| Security reviewer gating agent rollouts | require a tamper-evident artifact per run before signoff | 33% #1 blocker stat (W-13), AGENTSEC05 (W-16) |
| OSS agent-tool maintainer | embed/emit evidence in own tool | agent-neutrality = adoption lever |

## MVP scope (v0 — what we build now)

| # | Requirement | Acceptance criterion |
|---|---|---|
| AC1 | Extract evidence core into standalone package `keelway_evidence/` | imports + runs with stdlib + pydantic only; no `core/` platform deps |
| AC2 | `keelway-verify record --from codex <rollout.jsonl> -o evidence.json` | real transcript → normalized hash-chained events → merkle root → signed bundle |
| AC3 | `keelway-verify check evidence.json` | verifies signature + chain integrity + inclusion proof; exits non-zero on any tamper (edit, truncate, reorder) |
| AC4 | `keelway-verify inspect evidence.json` | renders human-readable: tool calls, policy decisions, approvals, outcomes |
| AC5 | `keelway-verify lock` pin/verify subcommands | `keelway.lock` pin → verify → rug-pull/poisoning verdicts (real engine, parameterized db path) |
| AC6 | Bundle schema `keelway-evidence/v0` captures W-18 minimum | initiating source, agent identity, tool calls w/ args+results, policy decisions, approvals, artifact digests |
| AC7 | Real signing — not hardcoded shared key | ed25519 keypair or HMAC key via `--key`/env; the spike's `BUNDLE_AUTHORITY_KEY` constant must NOT ship |
| AC8 | Tests prove tamper-evidence | pytest: edit, truncate, reorder, signature-flip each fail `check` |

## Post-v0 (sequenced, not now)

- GitHub Action wrapper (`keelway-verify-action`) — CI gate
- claude-code hooks adapter (blocked on `claude auth login` for testing), OTel GenAI ingest (`flight_tape` path), LangSmith trace adapter
- `wrap` mode (live execution capture, not just post-hoc transcripts)
- Hosted verify API + evidence viewer (dev-app residue)

## Non-goals (explicit)

- NOT a second agent runtime/control plane (OpenHands/LangSmith own that)
- NOT observability (Langfuse/Phoenix own traces) — evidence ≠ debugging traces
- NOT tool-authz gateway (Permit/Arcade) — evidence *records* authz decisions, doesn't enforce them
- NOT durable execution (Temporal), NOT sandboxes (E2B), NOT evals-as-a-service (Braintrust/Evalsi)
- No platform server, no multi-tenancy, no dashboard, no SaaS in v0
- No changes to existing `core/`/`keelway/` platform code — extraction is additive

## Kill criteria (from `13`, still binding)

- If interviews (when run) rank "prove what happened" below top-3 pain → evidence is a vitamin, reassess
- If OpenHands/LangSmith ship native evidence export before v0 distribution → lane closes, reassess
- If first 10 qualified users can't name a use for the bundle → reposition or stop

## Open founder decisions (non-blocking for v0 build)

- License boundary (MIT core + `/ee`? currently Apache-2.0) — `11`
- Distribution mechanics (pipx? brew tap? GitHub Action marketplace?) — `12`
- Evidence format public spec + neutral naming — `15` Q4
