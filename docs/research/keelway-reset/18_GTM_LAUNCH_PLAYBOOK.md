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
