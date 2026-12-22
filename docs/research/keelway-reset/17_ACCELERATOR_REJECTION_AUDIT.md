# 17 — Accelerator Rejection Audit

Date: 2026-12-21 · Trigger: 15+ US accelerator applications denied (application stage)
Scope: everything a reviewer sees — public surfaces, repo, portfolio, product claims, brand.

This doc is a diagnosis, not a plan. Recommended actions are in §6; each cites the finding it addresses.

---

## 1. What a reviewer actually finds (verified today)

| Surface | State |
|---|---|
| `kora-sable.vercel.app` (deployment URL in AGENTS.md) | **HTTP 402 — dead** (Vercel account blocked) |
| `keelway.ai` | **does not resolve** |
| keelway GitHub repo | 0 stars, 0 forks, created 2026-10-29 (~8 weeks) |
| `creova-gif` org | ~25 public+private products across unrelated markets |
| `attestline` public repo | separate brand for the evidence wedge — **pushed today** |
| `folio` + `cancompliance` | separate SMB-compliance product line |
| README / site copy | feature firehose (README) vs clean hero (web-next), zero traction signals anywhere |

## 2. Ranked rejection causes

### 2.1 Zero demand evidence (dominant cause)
Application-stage decisions are mostly team + traction + clarity. The record shows:
- 0 stars / 0 forks / 0 known users on every public repo.
- The program docs themselves record **0 customer interviews, 0 willingness-to-pay data** (`00`, falsifier list: "Absent: all WTP evidence (zero), interview data (0 conversations)").
- An enormous build (70k LOC, ~1,700 tests) with zero demand signal reads as *build-first, validate-never*. Reviewers pattern-match this to "founder who prefers building to selling."

### 2.2 Portfolio scatter (focus signal)
`creova-gif` presents ~20+ products: agriculture ERP (`rillstone-labs`), PaaS (`smallcloud`), vector DB (`vektordist`), LLM routing (`shapley`), data APIs (`datapi`), spec verification (`attestline`), fuel credit (`coway-dev`), mental health (`mentalpath`), personal finance (`nexus-sphere`), kids' coding (`littleminds`), banking (`nexus-ai`), compliance (`folio`), compilers (`agentir`), plus studio/venture sites (`creova`, `rift-labs`). Even if the application pitched only keelway, 30 seconds on the founder profile shows the scatter. Accelerators screen for "will grind one market for 10 years" — a studio portfolio argues the opposite.

### 2.3 Platform pitch, not wedge pitch
The README/GitHub description is a firehose: "12-state engine, golden evaluation suite, speculative decoding, SHA-256 flight tapes and Merkle audit trails, human-approval gates, air-gap mode and customer-VPC runners." Every lane claimed (control plane, gateway, observability, orchestration, sandboxes, SIEM, marketplace, mobile, VS Code) is occupied by funded incumbents — `00` says this itself: "no demand path." A sovereign-platform pitch with no traction reads as unbuyable: it implies enterprise procurement cycles a pre-seed team cannot survive.

### 2.4 Claims-vs-reality gap (kills deep review)
Reviewers who click through find:
- **`dev-app` demo is simulated**: `apiFallbacks.ts` ships hardcoded fake API responses (fabricated FastAPI code diffs, fabricated deployment rows). The "live 12-view platform" demo is partially theater.
- **Headline feature has known-broken authz**: the "2-human quorum" (P-10) carries documented D28 defects — caller-named actor tokens, stale-quorum binding (quorum extraction was deliberately deferred from the wedge for exactly this reason).
- **Test theater**: a large share of the ~1,700 tests assert manifest parity, product-facts structure, and version strings — meta-verification of self-written claims, not behavior against real systems.
- The `VERIFIED/IMPL/GATED` honesty matrix exists in-repo — good instinct — but the public pitch does not carry that distinction. To a skeptical reviewer the pitch and the matrix contradict.

### 2.5 Broken surfaces
Any application linking `kora-sable.vercel.app` currently lands on a 402 dead site; `keelway.ai` does not resolve. A dead demo link is an automatic pattern-match to "not real."

### 2.6 Brand incoherence
The same evidence wedge ships under **two public names simultaneously** — `keelway-evidence` (inside the keelway repo, PR #459) and `attestline` (standalone public repo, actively developed today, different framing: "spec-vs-code verification"). The evidence spine also exists in at least 3 copies (keelway_evidence, attestline/, folio/). Wider: Sorvex Labs vs CREOVA vs keelway vs kora-sable vs folio vs cancompliance vs rift-labs. A reviewer cannot form a coherent picture of what the company is.

## 3. What is genuinely good (do not overcorrect)

- The wedge thesis is sound and now **proven**: `keelway-evidence` verifies real codex+claude transcripts end-to-end, self-dogfoods as a live CI gate on PR #459, and installs as a 35KB CLI. That is a real demo, not a mockup.
- `00`'s positioning sentence is right: *"the evidence layer for AI agents — a signed, exportable record of what your agents ran, were allowed to run, and verified — a CLI and CI gate, not a platform."* The problem is that this is not what the public footprint pitches.
- The asset base is real (merkle tape, sandbox, DLP, lockfile pinning) — `00`'s "stop is not warranted" is the right call.

## 4. Structural factors to verify (not visible from the repo)

- What the applications actually claimed (market framing, progress numbers, demo video) — if they pitched the platform rather than the wedge, the answer is already clear.
- Whether any accelerator returned reasons or only form rejections (form rejections = application-stage filter; rejections-after-interview = story/team problem).
- Solo-founder framing — survivable, but raises the bar on everything above.

## 5. Honest calibration

15+ application-stage rejections is not itself damning — top accelerators reject ~98% of applications. But the findings above are independently real: even a sympathetic reviewer hits dead links, zero traction, and portfolio scatter within a minute. Fixing §2 is necessary regardless of accelerator outcomes because the same factors govern user adoption.

## 6. Recommended actions

| # | Action | Addresses |
|---|---|---|
| 1 | **Pick one product, one name**: evidence wedge under a single brand — decide `keelway-evidence` vs `attestline` today; archive the loser | 2.6 |
| 2 | **Consolidate the public footprint**: private/archive unrelated product repos, or explicitly relabel the org as a studio — a reviewer should see ONE product with depth, not 20 experiments | 2.2 |
| 3 | **Fix dead surfaces today**: restore a working deploy URL (any host) or remove the link; kill `keelway.ai` references | 2.5 |
| 4 | **Rewrite the README/pitch to the wedge**: one sentence (the `00` line), 30-second demo (real bundle + real `check` output), link to a real `PASS` gate run — delete the capability firehose | 2.3 |
| 5 | **Get demand evidence before the next application cycle**: run the 5–8 interviews `05` prescribes; publish the evidence gate on real public PRs; PyPI downloads are countable traction | 2.1 |
| 6 | **Stop demoing simulated surfaces**: either run the dev-app against the real API or present only surfaces backed by real verification; label everything else | 2.4 |
| 7 | **Platform = engine, not pitch**: the platform powers the wedge; it is not the product being sold | 2.3 |

## 7. Open question for the founder

`attestline` was pushed today (2026-12-21) under a different positioning ("spec-vs-code verification"). Decide: is attestline the wedge's public name (retire `keelway-evidence`), a different product (scope collision to resolve), or an experiment (archive)? Two parallel public brands for one wedge is the worst option.
