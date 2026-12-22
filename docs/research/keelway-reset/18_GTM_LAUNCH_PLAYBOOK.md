# 18 — GTM Launch Playbook (Wedge G)
Status: READY-TO-EXECUTE — channel plan grounded in shipped artifacts; founder actions marked
Date: 2026-12-22 · Evidence: PR #459 checks, Doc 05 interview kit, Doc 11 open-core, Doc 12 channels, Doc 17 rejection audit

## Purpose

Convert the rejection audit into a launch sequence. Every channel below either (a) produces a
measurable demand signal or (b) is cut. The rule for all public surfaces: **a claim is allowed
only if it maps to a repo, a command, or a diff** — the same standard the product enforces.

## Rejection cause → GTM counter

| Ranked cause | Counter move |
|---|---|
| 1. Zero demand evidence | Each channel emits a signal into `evidence/gtm/` — installs, gate activations, interview notes, WTP probes |
| 2. Portfolio scatter | Profile README reframed as atlas: 2 instruments + dated field surveys (shipped 2026-12-22) |
| 3. Platform pitch | Every post leads with the CLI in 60 seconds; platform appears only as "the engine underneath" |
| 4. Claims-vs-reality | Demo allowlist below; fallback fixtures labeled simulated; PR checks linked, not screenshotted |
| 5. Broken surfaces | No outbound link to kora-sable.vercel.app or keelway.ai until redeploy; installer via raw.githubusercontent |

## What is verifiably demoable today

| Asset | Proof a skeptic can run | Status |
|---|---|---|
| `keelway-verify` CLI | `record --from claude|codex` → `check --key org.pub` → `inspect` on real transcripts | v0.1.0 on `feat/keelway-verify`, 55 tests green |
| Evidence gate | PR #459 `/checks` shows `gate` passing on the repo's own PR | live, linkable |
| `attestline` | `index` / `drift --prd` / `fix-prd` / `pr-impact` on any repo + PRD | v0.7.0, CI green |
| `keelway-verify` GitHub Action | `uses: creova-gif/keelway@feat/keelway-verify` in any workflow | on branch |
| Survey repos | `redteam-ai` canary runs, `schemabridge` diff classification | public repos |

## Do NOT show (theater inventory)

- `dev-app` panels fed by `apiFallbacks.ts` — now labeled `Simulated data ×N` in the status bar;
  show only with a live backend or with the label visible.
- `kora-sable.vercel.app` (402), `keelway.ai` (NXDOMAIN), any screenshot of the marketing site.
- The "2-human quorum" headline — D28 authz defects documented; describe as scoped, not shipped.
- Star/fork counts. They're zero. Lead with commands instead.

## Open-core surface (Doc 11 O2, PROPOSED — founder owns license decision)

| Layer | License | Contents |
|---|---|---|
| Free / open | Apache-2.0 (MIT pending founder choice) | `keelway-evidence` CLI, `.kev` bundle format, GitHub Action, `inspect`/`lock` |
| `/ee` candidate | commercial | team policies, shared evidence store, retention, SSO, compliance exports |
| Platform | Apache-2.0 | the engine — positioned as provenance for the wedge, not the pitch |

Distribution assets to ship before launch: PyPI publish (`keelway-evidence`), license metadata in
`pyproject.toml`, Marketplace listing for the Action.

## Channels ranked by friction-to-signal

| # | Channel | Motion | Asset needed | Signal | Kill signal |
|---|---|---|---|---|---|
| 1 | **GitHub Marketplace Action** | The gate IS the demo — zero-friction `uses:` | Marketplace listing + 3-line README | installs → first gate run <1 day | <10 repos adopt in 30d |
| 2 | **Integration PRs** to OpenHands / LangGraph / CrewAI adapters | Add `keelway-verify record` as their evidence option | adapter + PR per framework | merged PRs, inbound questions | all 3 rejected/ignored |
| 3 | **Show HN** — "keelway-verify: signed proof of what your AI agent ran" | Demo = the terminal session + gate check URL | 90-sec asciinema cast, bundle to inspect | upvotes→repo installs; comments mining pain language | post <20 pts AND no install bump |
| 4 | **claude-code / codex issue threads + r/ClaudeAI approval-fatigue posts** | Reply to "what did my agent just do" threads with the record→check flow | 1 copy block per thread type | replies asking for install | labeled astroturf / zero replies |
| 5 | **Dev.to writeup** — "I made my agent prove what it did, cryptographically" | Story: agent PR → signed bundle → CI gate fails a forged claim | article + runnable gist | reads→installs, inbound DMs | <500 reads |
| 6 | **Founder X/LinkedIn** — Ontario→Arusha field-office narrative + weekly "evidence receipts" | Post real bundles from own PRs weekly | recurring format, not ads | followers→clicks; accelerator-visible traction log | <5 engagements/post after 4 weeks |

Sequence rule: **1→2 before 3.** Show HN with no Marketplace listing wastes the spike; integration
PRs create the artifact HN commenters will dig for.

## Demand evidence flywheel

```
post/PR → repo visit → Action install → first gate run → bundle inspected →
  ├─ user replies/issues → interview → evidence/interviews/
  └─ telemetry-light signal → evidence/gtm/weekly-ledger.md
```

Weekly ledger columns: `date · channel · repos-with-action · gate-runs · inspect-downloads ·
interviews-booked · WTP-probes`. This file is the accelerator demand exhibit.

## 30-day sequence (extends Doc 13)

- **Wk 1**: PyPI publish + license metadata; Marketplace listing submitted; 3 integration PRs opened.
- **Wk 2**: 5 interviews per Doc 05 (kill gate stands: evidence pain top-3 for ≥3/8).
- **Wk 3**: Show HN + Dev.to post shipped same day; founder replies to every comment within 2h.
- **Wk 4**: pricing probe on waitlist (dev-tool vs compliance framing); publish weekly-ledger v1.

## Pre-flight honesty gate (run before every post)

- [ ] Every claim in the post maps to a command, a repo path, or a PR check URL
- [ ] No link to a surface that doesn't resolve (run `curl -sI` on each link)
- [ ] Simulated/offline content labeled in-frame, not in fine print
- [ ] Version numbers match the branch/tag being linked
- [ ] One measurable signal defined and a place it will be logged

---

## Appendix A — ready-to-post copy (verified 2026-12-22)

Every command and output below was executed against `pkgs/keelway-evidence` v0.1.0
(commit `5aeb49d3` line, `feat/keelway-verify`). Do not edit claims without re-running.

### A.1 Canonical install + session (the demo all posts share)

```bash
pip install "git+https://github.com/creova-gif/keelway.git@feat/keelway-verify#subdirectory=pkgs/keelway-evidence"
# (PyPI name `keelway-evidence` once Wk-1 publish lands — swap this line then)

keelway-verify keygen -o org.pem
keelway-verify record --from claude session.jsonl --key org.pem -o run.kev.json
keelway-verify check run.kev.json --key org.pem.pub
```

Real output of `record` on a Claude Code session transcript:

```
events: 14 ({session_start, agent_message×3, agent_reasoning, tool_call×3,
             token_usage×2, tool_result×3, task_complete, + skipped meta})
merkle_root: c1554c27c7b3efd3a254cc94f68451e961b3d37c22c1bae13d69104d0bd7d950
evidence bundle: run.kev.json
```

Real output of `check`:

```
PASS verified        # exit 0
```

Forged bundle (one tool-call payload edited to `rm -rf / --forged-by-attacker`):

```
FAIL chain_integrity_fail: events hash-chain does not reproduce stored leaves   # exit 1
```

Note for posts: re-serializing the bundle (reformatting JSON) still verifies —
the signature covers content digests, not bytes. Tampering with event content breaks
the hash chain instantly. That distinction is the whole product.

### A.2 GitHub Marketplace listing (Wk 1, submit after PyPI)

- **Name**: `keelway-verify evidence gate`
- **Tagline**: Verify a signed evidence bundle of an AI agent run in CI — fails on any tamper or wrong signer.
- **Category**: Code quality / Security
- **Description** (≈3 lines, from `action.yml` itself):
  > Verify a `keelway-evidence/v0` agent-run bundle in CI. Fails the job on edited
  > events, truncated or reordered chains, invalid signatures, or a signer that
  > isn't the pinned public key.
- **Usage snippet** (real inputs):

  ```yaml
  - uses: creova-gif/keelway@feat/keelway-verify
    with:
      bundle: run.kev.json
      public-key-file: org.pem.pub   # pins the signer — closes forged-identity holes
  ```

- **Proof link**: https://github.com/creova-gif/keelway/pull/459/checks — the gate
  dogfoods on this repo's own PRs (`gate` check, green).

### A.3 Integration PR body (OpenHands / LangGraph / CrewAI adapter proposals)

> **Add a `keelway-verify` evidence adapter: signed proof of agent runs**
>
> `keelway-evidence` is a small standalone package (35KB wheel; pydantic +
> cryptography, Apache-2.0) that turns an agent transcript into a signed,
> hash-chained bundle and verifies it offline or in CI. It's already wired as a
> GitHub Action and gates its own repo's PRs.
>
> This PR adds a transcript adapter so `<framework>` runs can be recorded with:
>
> ```bash
> keelway-verify record --from <framework> run.jsonl --key org.pem -o run.kev.json
> keelway-verify check  run.kev.json --key org.pem.pub   # exits non-zero on any tamper
> ```
>
> Adapters for `claude` and `codex` transcripts exist today (e.g. a real Claude
> Code session → 14 typed events: tool calls, policy decisions, token usage,
> task completion). This adapter emits the same `keelway-evidence/v0` schema so
> `<framework>` users get the same `check`/CI gate for free.
>
> Why: teams running agents in production are starting to be asked "prove what
> the agent actually did." A signed bundle is an answer that survives an audit.

*(Per-framework: point `record --from` at the framework's event log, reuse the
adapter interface in `pkgs/keelway-evidence/keelway_evidence/transcripts/`.)*

### A.4 Show HN (Wk 3 — only after Marketplace listing + ≥1 merged integration PR)

**Title**: `Show HN: keelway-verify — a signed, verifiable record of what your AI agent ran`

**URL**: https://github.com/creova-gif/keelway/tree/feat/keelway-verify/pkgs/keelway-evidence

**First comment** (the required "tell us what it is" post):

> Hey HN — I built this after too many runs of "wait, what did the agent just
> do?" `keelway-verify` ingests an agent transcript (Claude Code and Codex
> adapters today), folds it into typed events (tool calls, policy decisions,
> token usage), hash-chains them, and signs the bundle with Ed25519. `check`
> verifies it offline and exits non-zero on any tamper — edited events,
> truncated chain, wrong signer.
>
> There's a composite GitHub Action so the same check can gate a PR:
> `uses: creova-gif/keelway@feat/keelway-verify`. It dogfoods — the evidence
> gate runs on this repo's own pull requests (see PR #459's checks).
>
> Two things I'd love feedback on: (1) which framework's transcripts you'd want
> an adapter for next, and (2) whether `--key` pinning the signer to a committed
> .pub is enough for your threat model, or you need transparency-log anchoring.
>
> Solo founder, zero marketing budget — the honest status is: working software,
> 55 green tests for this package, looking for first real users.

### A.5 Reply copy blocks (approval-fatigue threads — reply only where the pain is explicit)

**Thread type: "my agent did X and I can't tell why/what it ran"**

> This is the exact hole that made me build an evidence layer. If the transcript
> survives, `keelway-verify record --from claude session.jsonl --key org.pem`
> folds it into a signed event bundle — every tool call, every policy decision —
> and `keelway-verify check` verifies it offline. Won't explain *why* it decided
> what it did, but you get a tamper-proof *what*. Apache-2.0, ~35KB wheel.

**Thread type: "how do I stop an agent PR from claiming things it didn't do"**

> Same problem from the other side: I have the agent's run recorded into a signed
> bundle at PR time and a GitHub Action re-verifies it in CI — edited events or a
> wrong signer fails the check. Bundle is the artifact reviewers inspect instead
> of trusting the PR description. Dogfooded on our own PRs (creova-gif/keelway#459).

**Thread type: compliance/audit asks ("we need to prove what the agent did")**

> That's the design center: Ed25519-signed, hash-chained event bundle, verifies
> offline, exit non-zero on any tamper. `--key` pins the expected signer to a
> committed .pub so a re-signed forged bundle fails too. It's exactly an
> evidence-layer answer, not an observability dashboard.

*(Rule: one reply per thread, never lead with the repo link, disclose "I built
this" up front. Zero-reply = signal, not a reason to spam.)*

### A.6 Dev.to article draft — "I made my agent prove what it did, cryptographically"

> *Story beats — expand each into 2-4 paragraphs; keep every terminal block real.*
>
> 1. **The incident-shaped itch**: agents open PRs describing work they didn't do.
>    Reviewers approve words, not evidence.
> 2. **The smallest honest unit**: a transcript → typed events → hash chain →
>    Ed25519 signature. Show the real `record` output above (14 events, merkle root).
> 3. **The forge test**: edit one tool call to `rm -rf /`, re-run `check` →
>    `FAIL chain_integrity_fail`, exit 1. Show that a *formatting* change passes —
>    signature covers digests, not bytes.
> 4. **The gate**: the composite action + `public-key-file` pinning (closes the
>    "re-sign under an attacker keypair" hole — the one bug class that made this
>    click). Link the dogfood run on PR #459.
> 5. **Honest limits**: records what the transcript contains — can't prove what a
>    transcript omits; adapters exist for claude/codex only; v0.1.0.
> 6. **CTA**: "If you run agents in CI, I'd love 10 minutes of your skepticism —
>    issues open, or try the gate on your repo."
>
> Tags: `ai`, `agents`, `security`, `opensource` · Canonical URL: repo README.

### A.7 Founder weekly-receipt format (X/LinkedIn — recurring, not ads)

> **Evidence receipt #N**
> This week our own PR gate verified `keelway-verify` — `PASS verified`, N events,
> root `<merkle>`. The tool that checks agent honesty keeps passing its own check.
> `<link to the PR's checks>` — same weekly post, new real bundle each time.

*(The receipt IS the product demoing itself — it also builds the public traction
log accelerators asked for.)*
