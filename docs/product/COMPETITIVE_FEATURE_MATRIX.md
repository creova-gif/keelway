# Competitive Feature Matrix

> KEEL-PROD-044. Rows = capabilities from
> `PRODUCT_CAPABILITY_REGISTRY.md` (status = verified state, not
> marketing). Columns = the closest commercial comparators. Legend:
> ✅ native/verified · 🟡 partial/deferred · ⬜ absent. Cell claims about
> competitors reflect public posture as of 2026-12 — directional, not
> audited. Deep narrative: `KEELWAY_GLOBAL_COMPETITIVE_AND_EXPANSION_DEEP_DIVE.md`.
>
> **Updated 2026-12-18** after `docs/audits/MARKET_AUDIT_2026-12-18.md`:
> Keelway competes in the "agent control plane" category, so the matrix
> now has two tables — §1 vs agent *tools*, §2 vs the *control-plane*
> set. §2 is the table that matters for positioning.

## §1. Keelway vs agent tools

| Capability | Keelway | Cursor | Claude Code | Devin/Cognition | Copilot |
|---|---|---|---|---|---|
| Runs with no account / accountless | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Local-first runtime (zero forced egress) | ✅ | ⬜ | 🟡 | ⬜ | ⬜ |
| Open-weight inference (Ollama/vLLM) | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Frontier BYOK | ✅ | ✅ | ✅ | 🟡 | 🟡 |
| Air-gap egress refusal (hard 403) | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Cryptographic audit tape (Merkle) | ✅ | ⬜ | 🟡 | 🟡 | ⬜ |
| Three-tier autonomy gates (P-10) | ✅ | 🟡 | 🟡 | 🟡 | ⬜ |
| Multi-agent parallel worktrees | ✅ | 🟡 | 🟡 | ✅ | 🟡 |
| Phone approval channel | ✅ | ⬜ | ⬜ | 🟡 | ⬜ |
| Licence certs / offline entitlement | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Desktop app (native) | 🟡 feasibility | ✅ | ⬜ | 🟡 | 🟡 |
| Mobile device app | 🟡 blocked (MOB-006) | ⬜ | ⬜ | 🟡 | ⬜ |
| Cloud account / hosted service | ⬜ designed | ✅ | ✅ | ✅ | ✅ |
| Remote cloud execution | ⬜ Mode C | 🟡 | 🟡 | ✅ | 🟡 |
| SSO/SCIM enterprise | 🟡 deferred | ✅ | ✅ | ✅ | ✅ |
| Marketplace / plugin rail | ⬜ | 🟡 | 🟡 | 🟡 | ✅ |

## §2. Keelway vs the agent control-plane market

Columns: **Zenity (F5)** — agent security/governance, ~$900M acquisition;
**Microsoft Agent 365** — Entra Agent ID registry + Conditional Access +
Defender + Purview; **LiteLLM Ent.** — self-hosted AI gateway, SOC 2;
**Factory Droid** — coding agent w/ enterprise controls; **HumanLayer** —
approval-as-a-service (acquired by Factory, protocol may live on).

| Capability | Keelway | Zenity (F5) | MS Agent 365 | LiteLLM Ent. | Factory | HumanLayer |
|---|---|---|---|---|---|---|
| Cross-vendor agent governance | ✅ designed | ✅ | ✅ | 🟡 traffic only | ⬜ own agent | 🟡 |
| Governs coding agents specifically | ✅ | ✅ | 🟡 | ⬜ | ✅ | 🟡 |
| Deterministic action allow/deny | ✅ P-10 | ✅ | ✅ | 🟡 guardrails | ✅ | ⬜ |
| Human approval gate | ✅ | 🟡 | ✅ approve-before-publish | ⬜ | ✅ | ✅ core |
| Audit trail (admin/events) | ✅ Merkle | ✅ | ✅ | ✅ | ✅ | 🟡 |
| *Verifiable* receipts (signed, tamper-evident) | ✅ | ⬜ | ⬜ | ⬜ | ⬜ | ⬜* |
| Cost ledger / budgets | ✅ | ⬜ | ✅ Foundry | ✅ | 🟡 | ⬜ |
| Open-weight + frontier gateway | ✅ | ⬜ | ⬜ | ✅ 100+ | 🟡 | ⬜ |
| Air-gap / dark-site deployment | ✅ | 🟡 self-host | ⬜ | ✅ self-host | ✅ | 🟡 VPC |
| No code leaves customer infra | ✅ | 🟡 | ⬜ | ✅ | 🟡 | 🟡 |
| Evals-before-promotion CI gate | ✅ designed | ⬜ | 🟡 Foundry | ⬜ | 🟡 | ⬜ |
| Enterprise traction | ⬜ 0 pilots | ✅ tens of 1000s of agents | ✅ Entra estate | ✅ wide OSS base | ✅ | acquired |
| Standards alignment (SCITT/Obsigna) | ⬜ proprietary tape | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ |

\* Receipts are converging on open standards — IETF `draft-emirdag-scitt-ai-agent-execution`,
Raucle Provenance Receipt v1, Obsigna/agent-receipts (OSS). Keelway's tape should adopt
the standard rather than claim a proprietary moat.

## Reading

- §1's "entire left half" framing survives only partially under §2: the
  sovereign/local-first cells are now contested by LiteLLM self-hosted,
  Factory airgapped settings, and Zenity's customer deployments.
- The remaining defensible wedge is the **bundle for the software-engineering
  loop**: vendor-neutral governed-changes-shipped + evals-before-promotion +
  verifiable receipts + customer-custody execution. No single column covers
  all of it — but every individual cell has a funded counterpart.
- Competitive risk to watch: (a) Zenity/F5 adding SDLC-workflow evidence;
  (b) agent vendors shipping cross-vendor governance; (c) SCITT standard
  landing — converts Keelway's receipts from moat to compliance feature.
  Recheck quarterly.

## §3. Supervision-console UX patterns (2026-12 teardown)

Interaction patterns observed across agent-supervision tools — Antigravity,
Devin, Qoder, Capy, Conductor, Cursor 2.0, OpenCode, VS Code agent mode —
ranked by fit for this console. Already-implemented rows are marked; the rest
are design-direction candidates, not commitments.

| Pattern | Source | Keelway status |
|---|---|---|
| "Needs you" flag orthogonal to run status + decisions anchored to the asking context | Capy | ✅ pending-gate count on rail/nav/header; held-gate rows deep-link to owning surface |
| Two-axis approval taxonomy (specificity × scope: exact/prefix/all × session/workspace/always) | VS Code | 🟡 scoped rules bind path+model+prompt-version; scope axis partial |
| Keyboard decision queue (y/n per gate, auto-advance, remaining count) | Antigravity CLI, Capy, Conductor | ✅ operand-model triage `a/s/d`, decide-and-advance, `N pending gates` |
| Typed gate cards (different chrome per action class) + "always" second-confirm | OpenCode | ✅ KIND_LABEL + risk-tier + regulated badges; click-only Variant C |
| Merge-readiness aggregator (checks+CI+comments as ship blockers) | Conductor Checks | 🟡 Evidence ledger is tape-side; no single "can this ship?" panel |
| Findings with severity + confidence + per-file reviewed checkboxes | Capy Review | ⬜ Review changes count only |
| Artifacts as review unit (plan → proceed → walkthrough) vs tool-call stream | Antigravity | ⬜ tape granularity; no milestone artifact cards |
| Pending-comments batch (annotate artifacts, ship as one review payload) | Antigravity | ⬜ |
| Sandbox-aware prompting — gate only on sandbox escape, log the rest | Antigravity, VS Code | ⬜ every gated action prompts |
| Approval card carrying cost/blast-radius/proof plan | Capy Captain | ⬜ gate card shows action + model, not spend estimate |
| Machine snapshot / environment contract as onboarding artifact | Devin | 🟡 onboarding verifies runtime + workspace bind, no snapshot concept |
| Playbooks — reusable policy+guardrail docs per org | Devin | 🟡 scoped rules are per-workspace, not shareable documents |
| Derived run status (working/waiting/failed/idle; never user-set) | Capy | ✅ agent states derived from runtime |
| Multi-agent same-prompt fan-out with result picker | Cursor 2.0 | ⬜ |

Anti-patterns confirmed by teardowns — avoid:

1. Approval fatigue: ~93% of prompts get rubber-stamped; fix is fewer,
   higher-signal prompts (sandbox + exact-match memory + hard blocks),
   never more prompts.
2. Blocking single-keystroke approvals: OpenCode's `enter/a/esc` gets
   fat-fingered while typing — modifier chords (⌘⇧Y/N) were the right call.
3. Auto-proceed countdowns on plans (Devin 30s default): opt-out gating
   is anti-governance.
4. Unverified success claims: agent claims must reconcile against tape —
   keep claims tape-derived (Qoder's honesty gap is the warning).
5. Policy scattered across surfaces (Antigravity app-vs-CLI stores):
   one policy store, one source of truth — holds for scoped rules.
6. Unbindable supervision navigation (Cursor 2.0 agent switching): every
   decision-loop action must have a keyboard binding.
