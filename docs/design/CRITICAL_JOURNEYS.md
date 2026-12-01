# Critical Journeys — Frontier UI/UX Program

> **Status**: canonical (2026-12-15) · companion to `KEELWAY_CANONICAL_DESIGN_SYSTEM.md` and `FRONTIER_BASELINE_AUDIT.md`.
> **Purpose**: the journeys that define whether the UI is *good*, not just present. Each journey lists the screens it traverses (Paper page → artboard), the honesty requirements, and the failure modes the design must survive.
> **Screen key**: P## = Paper page/artboard (e.g., 23.1 = page 23 artboard 1); APP = dev-app `PlatformViewId`.

## J1 — First run: zero to governed agent (onboarding)

**Actor**: new developer, fresh install, possibly air-gapped machine.
**Path**: installer → first launch → onboarding modal → runtime check → model pick → first task.

| Step | Surface | Requirement |
|---|---|---|
| 1. Install | CLI `install.sh` / DMG | one command → `keelway doctor` green or honest DEGRADED reasons (verified: 11.6s clean-container) |
| 2. First launch | Onboarding modal (APP onboarding + Bosun compact) | Bosun tracks real workflow states only: `context_loading` while probing, never fake `executing` |
| 3. Model pick | Models view | local models first; cloud options gated behind licence tier — never silently offered |
| 4. First task | Chat/Tasks | composer → plan → **P-10 gate explainer** before first approval, not after |

**Honesty requirements**: if Ollama is absent, say so with the fix command; if licence is COMMUNITY, say which features are gated. **Failure mode to design for**: user quits mid-onboarding → `keelway.onboarded` unset → modal re-presents on relaunch (verified behavior).

## J2 — Governed execution: task → approval → verified result

**Actor**: developer running an agent task that touches files.

| Step | Surface | Requirement |
|---|---|---|
| 1. Compose | Chat composer | shows which tools the agent will need *before* send |
| 2. Plan | Runs view / 23.6 card | plan steps visible; agent state honest per step |
| 3. Gate | P-10 approval card (18.1 / 23.2) | exact capability, scope, diff preview, nonce semantics explained; Approve-once vs session scope explicit |
| 4. Execute | Run detail / 23.3 timeline | tool calls stream with receipts; DENY shows policy reason, not error |
| 5. Verify | verify step | tests run in sandbox; result sealed to receipt chain |
| 6. Done | Bosun `completed` | check-draw + green seal; link to receipt chain tip |

**Honesty requirements**: approval wait time is shown (gate waits are a first-class metric — 23.3); a denied tool call never looks like a crash. **Failure mode**: user denies → run pauses cleanly, work preserved, resume path offered.

## J3 — Parallel work: multiple runs, one attention budget

**Actor**: developer running 3+ agents across worktrees.

| Step | Surface | Requirement |
|---|---|---|
| 1. Survey | 23.6 Parallel Runs | per-run card: state, gate status, worktree, next action — scannable in <5s |
| 2. Triage | Control Room 23.1 attention queue | only items needing *this* user surface here; informational items stay in Monitoring |
| 3. Isolate | 23.7 Workspace & Worktrees | which run owns which worktree; file map per run; sandbox posture visible |
| 4. Intervene | per-run controls | pause/cancel per run; kill switch is global and visually distinct (23.2) |

**Honesty requirements**: queue position and concurrency cap are real numbers; a queued run never animates as executing. **Failure mode**: two runs want the same file → conflict surfaced at plan time, not at write time.

## J4 — Investigate failure: from alert to root cause

**Actor**: developer (or on-call) after a failed run.

| Step | Surface | Requirement |
|---|---|---|
| 1. Detect | Monitoring 23.3 anomaly watch / attention queue | failure classified (verify fail vs policy deny vs infra) with distinct visual |
| 2. Open | 23.8 Incident Replay | step timeline scrubber; receipts excerpt; provenance card (agent, model, worktree, tier peak, egress) |
| 3. Understand | replay rules panel | replay = fresh sandbox, original preserved; every replayed step gets its own receipt |
| 4. Act | Replay run / File issue | one-click replay; issue export includes receipt bundle, no secrets |

**Honesty requirements**: "chain verified" is a computed claim with the verification count shown; failed verify shows the actual test names. **Failure mode**: replay itself fails → shown as its own run with its own receipts, never merged into the original timeline.

## J5 — Configure governance: grants, egress, secrets

**Actor**: team lead / security reviewer.

| Step | Surface | Requirement |
|---|---|---|
| 1. Policy | 23.2 Agent Governance | capability grants table: tool, scope, tier, current decision — editable per agent role |
| 2. Boundary | egress policy card | air-gap/hybrid/cloud tiers with what each actually permits |
| 3. Secrets | secret broker panel | vault status, key presence (masked), rotation dates — never values |
| 4. Exceptions | pending approvals | approve/deny with audit trail; two-person gate shown for tier-3 |

**Honesty requirements**: clamped requests are shown as clamped (23.9 `✕ clamped`), not silently dropped; kill switch state is unmistakable. **Failure mode**: licence expiry → posture card shows expiry date and what degrades, before it happens.

## J6 — Offline & degraded: the product must earn trust when it can't phone home

**Actor**: user on a plane / air-gapped site / dead runtime.

| Step | Surface | Requirement |
|---|---|---|
| 1. Detect | 23.4 Offline card | transport-derived offline; composer disabled *with reason*; receipts still readable (cached, marked stale) |
| 2. Understand | trust posture card | what still works (local models, vault, tape verify) vs what doesn't |
| 3. Recover | reconnect flow | on restore: `reconnect` diagnostic, state rehydrated from authoritative source, no phantom executions |

**Honesty requirements**: degraded model fallback is flagged on every affected receipt's provenance; `offline` never renders as a stored state. **Failure mode**: disk full / crashed sidecar → distinct cards in the 23.4 family, each with recovery command.

## J7 — Build an agent: from prompt to guarded deployment

**Actor**: advanced user creating a custom agent.

| Step | Surface | Requirement |
|---|---|---|
| 1. Define | 23.9 Agent Builder | model, tier ceiling, budget, system prompt |
| 2. Grant | tool grants table | requested vs ceiling — clamped/denied shown inline before save |
| 3. Validate | dry-run preview | prompt token count, model reachability, grant resolution — explicitly no receipts written |
| 4. Deploy | save → appears in agent registry | first run still passes through normal P-10 gates |

**Honesty requirements**: dry-run says it writes no receipts; an agent can never exceed operator ceiling — this is shown as a guarantee, not a hope.

## Journey → screen coverage matrix

| Journey | Primary artboards | Status |
|---|---|---|
| J1 First run | onboarding modal, Models, Chat | partial — installer-trust artboard exists (19.4); Tauri first-run flow undesigned |
| J2 Governed exec | 18.1, 23.2, 23.3, 23.6 | designed |
| J3 Parallel work | 23.1, 23.6, 23.7 | designed |
| J4 Failure investigation | 23.3, 23.8 | designed |
| J5 Governance config | 23.2, 23.9 | designed |
| J6 Offline/degraded | 23.4 (+ 18.4e contract) | designed |
| J7 Agent builder | 23.9, Agents view | designed |

**Next design slices**: Tauri first-run window chrome flow, disk-full/crashed-sidecar state cards (extend 23.4), mobile companion surfaces, CLI `--help`-adjacent TUI spec.
