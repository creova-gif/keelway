# 19 — Public Repo Consolidation Proposal (creova-gif)

Date: 2026-12-22 · Status: PROPOSAL — founder decision required before any repo is archived or made private.
Companion to `17_ACCELERATOR_REJECTION_AUDIT.md` (finding 2: portfolio scatter).

## Principle

The public surface is the company. A reviewer spending 60 seconds on `github.com/creova-gif` should read
**one focused company shipping a verification product line** — not a studio index of ~28 unrelated public
products. Everything below classifies all 65 org repos. Private repos are already invisible to reviewers;
this proposal only asks to act on **public** ones.

Legend: ✅ keep public · 🟡 keep, but frame · 📦 archive-or-private candidate (founder call)

## A — Lead products (the face)

| Repo | Action | Why |
|---|---|---|
| `keelway` | ✅ Lead | The wedge. README now leads with keelway-verify; evidence gate dogfoods on PR #459. |
| `attestline` | ✅ Lead | Second product in the verification line. Reciprocal framing in PR creova-gif/attestline#241. |

## B — Verification / agent-governance line (reinforces the story)

| Repo | Action | Why |
|---|---|---|
| `keelway-mcp-gateway` | ✅ | Keelway-branded; least-privilege Rust execution gateway. Directly on-story. |
| `schemabridge` | ✅ | "Deterministic data-contract CI gate" — same shape as the wedge, different domain. |
| `servicecore` | ✅ | "Evidence-bound AODA/WCAG audit" — verification story applied to accessibility. |
| `redteam-ai` | ✅ | Adversarial testing for LLM agents — agent-governance adjacent. |
| `veritas-id` | ✅ | C2PA content-provenance verification — same thesis, media domain. |
| `parityforge` | ✅ | COBOL/mainframe equivalence verification — same thesis, legacy domain. |
| `shapley` | 🟡 | "Evidence-first 3-tier LLM routing" — on-thesis wording already; keep but consider retitling description to lead with evidence. |
| `metricgate` | 🟡 | No description, Python, active 12-15. Inspect contents; likely a verification gate → describe it or fold it in. |

## C — Infra / tooling (engineering range, low narrative cost)

These read as "builder tooling," not product bets. Keep public — they cost nothing and show range — as
long as the profile README stops mapping them as *products*.

| Repo | Note |
|---|---|
| `homebrew-tap`, `.github`, `creova-gif` | Org plumbing — keep as-is. |
| `smallcloud` | Single-node PaaS — infra craft. |
| `boxlet` | OCI container runtime in Rust. |
| `edgegate` | L7 reverse proxy in Rust. |
| `vektordist` | Rust HNSW vector engine. |
| `computeharbor` | Spot-GPU LoRA orchestration. |
| `chronos-sched` | Deterministic workflow scheduler + flight recorder (on-theme internals). |
| `datapi` | dataset→API CLI. |
| `selfheal-api` | Schema-drift engine — arguably belongs in B. |
| `opsgraph` | Google Workspace workflow engine with least-privilege — arguably B. |

## D — Scatter: archive-or-private candidates (founder decision)

Each is a real product in a disjoint market. Any single one is fine; the *collection* is what reads as
no-focus. Recommended: archive (keeps history, adds "archived" banner) or make private.

| Repo | Market | Recency | Suggested call |
|---|---|---|---|
| `rillstone-labs` | Agriculture ERP (KILIMO) | pushed **today** | Archive/private — the single most damaging item: top of the repo list, wrong market. If it's a live venture, move it to its own org. |
| `codalot` | Kids coding studio | 12-22 | Archive/private. |
| `daktari-agent` | Clinical triage (WHO IMCI) | 12-14 | Archive/private — regulated-health product under the same roof as dev tooling invites scrutiny. |
| `scigraph` | Scientific discovery engine | 12-10 | Archive/private or move to research org. |
| `swahili-llm` | Swahili eval harness | 12-10 | Keep ONLY if framed as research; else archive. (swahili-code is already private.) |
| `spatialgrid` | Spatial reasoning infra | 11-29 | Archive/private — research artifact. |
| `creova` | Studio website (creova.one) | 12-21 | Keep — it IS the studio site. But ensure it doesn't re-scatter the story (see §4). |

## E — Already private (no action needed)

~30 repos including `folio`, `agentir`, `swarmnet`, `runvault`, `agent-eval-harness`, `flashstore`,
`consul`, `rift-*`, `nexus-*`, `gopay`, `kaya-rentals`, `mentalpath`, `coway-dev`, `millos`,
`qmswebsite`, `fieldlens`, `mass-market`, `telum-dynamics-bastion-os`, `aegisos`, `climate-ai`,
`kultr-hub`, `akili-core`, `creova-factory`, `smallcloud-soak-app`, `terraform-finops-iac`,
`promptops-hub`, `saasreclaim`, `vla-shield`, `sme-research`, `swahili-code`, `nhi-reaper`,
`convoymesh`, `agentdeck` (planned scaffolds).

Note: `folio` (private) holds a third copy of the evidence spine — see `17` §product-line. If folio's
compliance checker ever ships public, it slots into section B with the same one-line framing.

## What reviewers see after consolidation

- **Before**: ~28 public products across agriculture, kids' education, clinical triage, banking,
  real estate, events, climate, robotics, air defense.
- **After**: 2 lead products + ~7 verification-line repos + ~10 infra tools + org plumbing.
  The story becomes "a verification company with unusually deep infrastructure range."

## Execution order (once approved)

1. `rillstone-labs` first — it's the top hit on the profile right now.
2. Rest of section D in one sitting (GitHub Settings → Archive, or Visibility → private).
3. Update the profile README (`creova-gif/creova-gif`) to stop presenting the Survey Atlas as
   products — or retitle it explicitly as an engineering range map (founder call — it's your
   profile, currently being fixed anyway).
4. Add descriptions to `metricgate` after inspecting it.

## Risks / honest counterpoint

- Archiving ≠ deleting; history stays. Private is reversible. Neither kills a product's code.
- If any section-D repo has active external users or is a live venture (rillstone-labs is the only
  plausible one), moving it to a dedicated org preserves both stories — but that admin work is
  founder-only.
- Do NOT scatter further: resist creating more public repos until the wedge has users.
