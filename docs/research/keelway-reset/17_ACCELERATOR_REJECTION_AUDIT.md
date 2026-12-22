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
| `creova-gif.github.io/keelway/` (marketing site, linked from repo homepage + org profile) | **Landing page loads; every single nav link 404s** — Product, Security, Pricing, Docs, Downloads, Changelog, About, Status, API spec, Blog, Contact all dead. Hero's install command `curl … kora-sable.vercel.app/install.sh` pipes from the dead 402 deploy — **the one action a reviewer could take to try the product is broken** |
| keelway GitHub repo | 0 stars, 0 forks, created 2026-10-29 (~8 weeks) |
| `creova-gif` org | ~25 public+private products across unrelated markets |
| Org profile README | "Survey Atlas" — literally maps the entire ~25-product sprawl as plates: Governed agents, Distributed systems, Dev tooling, East Africa |
| `attestline` public repo | separate product — PRD-vs-code spec verification (v0.3.0, proprietary, **pushed today**); shares the evidence-spine primitives with `keelway-evidence` |
| `folio` + `cancompliance` | separate SMB-compliance product line |
| README / site copy | feature firehose (README) vs clean hero (marketing site), zero traction signals anywhere; pricing already published ($15–29/seat BYOM/Pro) for a product with zero users |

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

### 2.5 Broken surfaces — the entire marketing funnel is dead
Confirmed by founder: applications pitched **the platform**, demoed **the UI**, and reviewers were given the repo, the marketing site, LinkedIn, GitHub, and CV. What a reviewer's 5-minute journey looks like today:

1. Repo → 0 stars, 0 forks, meta-tests
2. Marketing site → polished landing page, **every nav link 404s** (pricing, docs, downloads — all dead)
3. Try the product → `install.sh` pipes from the 402-dead Vercel deploy
4. GitHub profile → atlas plate maps ~25 unrelated products
5. LinkedIn/CV → multi-product founder story (Sorvex Labs / CREOVA / RIFT Labs)

Every step a skeptic takes confirms "impressive build, not a company yet." Dead demo links are an automatic pattern-match to "not real" — here, the *entire* conversion path is broken.

### 2.6 Brand incoherence
Founder confirms `attestline` is a **different product** (PRD-vs-code spec verification — contract indexing, drift audits, fabricated `file:line` detection; v0.3.0, proprietary). That reframes the problem rather than erasing it: the evidence spine (merkle/chain/dlp/transcripts) is now vendored into **3+ codebases** (keelway_evidence, attestline/, folio/), and the public footprint presents two adjacent verification products with no stated relationship — a reviewer can't tell whether CREOVA is one verification company or a studio that keeps forking itself. Wider: Sorvex Labs vs CREOVA vs keelway vs kora-sable vs folio vs cancompliance vs rift-labs. A reviewer cannot form a coherent picture of what the company is.

## 3. What is genuinely good (do not overcorrect)

- The wedge thesis is sound and now **proven**: `keelway-evidence` verifies real codex+claude transcripts end-to-end, self-dogfoods as a live CI gate on PR #459, and installs as a 35KB CLI. That is a real demo, not a mockup.
- `00`'s positioning sentence is right: *"the evidence layer for AI agents — a signed, exportable record of what your agents ran, were allowed to run, and verified — a CLI and CI gate, not a platform."* The problem is that this is not what the public footprint pitches.
- The asset base is real (merkle tape, sandbox, DLP, lockfile pinning) — `00`'s "stop is not warranted" is the right call.
- `attestline` and `keelway-evidence` are different products sharing **one thesis — provable claims about software**: keelway-evidence proves what agents *did* (signed run evidence); attestline proves the code matches what was *specified* (PRD↔code drift, fabricated citations). Presented as one coherent verification line, this is depth, not scatter — the evidence spine is a genuine shared asset. Left unstated, it reads as two unrelated experiments.

## 4. What the applications actually showed (confirmed by founder, 2026-12-21)

- **Pitch**: the platform — "Sovereign Agent Platform" (all lanes, enterprise framing)
- **Demo**: the UI — i.e. the dev-app, whose data layer is partially simulated (`apiFallbacks.ts` ships hardcoded fake responses — fabricated API diffs, fabricated deployment rows). If a reviewer compared demo to repo, the fabrication is discoverable in one file.
- **Reviewer-visible materials**: keelway repo + `creova-gif.github.io/keelway/` marketing site + LinkedIn + GitHub profile + CV — i.e. the full footprint in §2.5's journey.

Still unverified: whether any accelerator returned reasons vs form rejections (form rejections = application-stage filter; post-interview = story/team problem), and what progress numbers were claimed.

## 5. Honest calibration

15+ application-stage rejections is not itself damning — top accelerators reject ~98% of applications. But with the platform pitch + UI demo + the surfaces as they stand, the rejection outcome is **overdetermined**: the pitch asked reviewers to believe an enterprise platform story, the materials showed a solo pre-launch build with a dead funnel, and the founder profile showed 25 other products competing for attention. Each individual factor is survivable; stacked, they answer the question. Fixing §2 is necessary regardless of accelerator outcomes because the same factors govern user adoption.

## 6. Recommended actions

| # | Action | Addresses |
|---|---|---|
| 1 | **Define the verification product line**: `keelway-evidence` (agent-run evidence) and `attestline` (spec↔code verification) are siblings under one thesis — state that relationship publicly (one site, one org README), or they read as scatter. Dedupe the vendored evidence spine into a shared package rather than maintaining 3 forks | 2.6 |
| 2 | **Consolidate the public footprint**: private/archive unrelated product repos, or explicitly relabel the org as a studio — a reviewer should see ONE product with depth, not 20 experiments | 2.2 |
| 3 | **Fix the dead funnel today**: un-block/replace the Vercel deploy or point `install.sh` at a working artifact (GitHub release asset); build or remove every 404ing nav page on the marketing site (Pricing, Docs, Downloads…); kill `keelway.ai` references. Consider removing published seat pricing until the wedge has users | 2.5 |
| 4 | **Rewrite the README/pitch to the wedge**: one sentence (the `00` line), 30-second demo (real bundle + real `check` output), link to a real `PASS` gate run — delete the capability firehose | 2.3 |
| 5 | **Get demand evidence before the next application cycle**: run the 5–8 interviews `05` prescribes; publish the evidence gate on real public PRs; PyPI downloads are countable traction | 2.1 |
| 6 | **Stop demoing simulated surfaces**: either run the dev-app against the real API or present only surfaces backed by real verification; label everything else | 2.4 |
| 7 | **Platform = engine, not pitch**: the platform powers the wedge; it is not the product being sold | 2.3 |

## 7. Open question for the founder

`attestline` is confirmed a distinct product. The remaining question is **product-line framing**: do keelway-evidence + attestline present as one verification line (shared spine, stated relationship, coordinated releases) or as separate companies? One coherent line converts portfolio scatter into depth — but only if the relationship is explicit in both READMEs and the org profile. Also unresolved: which of the two is *the* accelerator-facing product (recommendation: keelway-evidence — it demos itself live as a CI gate, which is the closer story).
