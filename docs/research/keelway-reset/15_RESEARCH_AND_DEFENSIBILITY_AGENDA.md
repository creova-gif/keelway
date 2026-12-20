# 15 — Research & Defensibility Agenda
Status: DRAFT — open questions to resolve during validation
Date: 2026-12-20

## Open questions (ranked by decision impact)
1. **Is "evidence" a budget line or a feature?** → Interview question #5 in `05`. If Langfuse/LangSmith add evidence export, the standalone moat is a land-grab race.
2. **Who owns the pain — devs or security?** Determines distribution (CLI/Action vs enterprise procurement). The 33% blocker stat suggests security; approval-fatigue evidence suggests devs. Possibly both, sequenced.
3. ~~Can `keelway verify` extract as a standalone CLI in <2 weeks?~~ **RESOLVED — FEASIBLE** (`spike/NOTES.md`, 2026-01-06): real modules passed the full evidence loop standalone; ~1.5k-LOC surface, shallow coupling.
4. **Does the evidence format need a neutral name/spec to become a standard?** (cf. OpenTelemetry GenAI conventions already exist for tracing — does Keelway's tape overlap or complement?)
5. **Air-gap as differentiator?** E2B/OpenHands are cloud-first; regulated-industry self-host could be the residue market — but is it big enough for solo?

## Defensibility analysis
| Moat candidate | Strength | Risk |
|---------------|----------|------|
| Evidence format becomes de-facto standard | Strong if adopted; network effects via verifiers | Incumbent ships "export" feature first |
| Cryptographic depth (signed bundles, merkle chain, quorum) | Real, already built | Most buyers don't verify crypto — is it valued or just believed? |
| Air-gap/self-host operation | Moderate; regulated niche | Small TAM; high support cost |
| Agent-neutrality (works across Claude Code/Cursor/Devin/custom) | Strong vs agent-vendor lock-in | Each vendor adds native features anyway |

## Experiments designed (awaiting approval)
| # | Experiment | Cost | Falsifies | Pass bar |
|---|-----------|------|-----------|----------|
| E1 | 5–8 problem interviews | founder time | pain ranking | ≥3 rank evidence/forensics top-3 |
| E2 | ~~Shipability spike~~ **DONE — PASS** (partial: real modules verified end-to-end + exported bundle re-verified; pass bar's "real agent transcript" leg still open — needs E4-style ingest adapter) | — | technical feasibility | met for extraction; transcript ingest unproven |
| E3 | Landing page + waitlist | ~1 day + $ads | demand intent | >2% qualified signup on 200+ clicks |
| E4 | ~~Integration probe~~ **DONE — PASS (substituted)**: real **codex** rollout → 49 events → signed bundle → standalone verify + tamper caught (`spike/`, `spike-e4-results.json`). claude-code hooks leg deferred (CLI logged out) — codex's different format strengthens the neutrality claim | ~3 days | agent-neutrality claim | met for codex; CC adapter open |

## Literature/comparable precedent
- Sigstore/cosign adoption curve (dev-tool → standard): closest analog for "verification CLI becomes infra."
- OpenTelemetry GenAI semantic conventions: already standardizing agent traces — Keelway evidence should interoperate, not compete.
- Langfuse/Hex open-core playbook for the license model.
