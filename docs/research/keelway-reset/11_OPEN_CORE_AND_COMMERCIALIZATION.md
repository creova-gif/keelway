# 11 — Open Core & Commercialization
Status: ANALYSIS — options presented; license/edition decision is founder-owned. Agent recommendation marked PROPOSED.
Date: 2026-12-20 · Evidence: evidence/license-ledger.csv, competitors.csv (Langfuse/OpenHands/LiteLLM models)

## Current license reality
- Root `LICENSE` = **Apache-2.0** (full text); `sdk/typescript` declares Apache-2.0.
- `pyproject.toml` has **no license field** — wheels publish without license metadata; fix before PyPI.
- Sub-surface packages (dev-app, web-next, web-console) declare nothing; `keelway/` has no packaging metadata.
- No license scanning in CI.

## Proven open-core models in this exact market (from competitor research)
| Model | Who | Open | Closed | Lesson |
|-------|-----|------|--------|--------|
| MIT + /ee dirs | Langfuse | ALL product features, no usage limits, SSO | SCIM, audit logs, retention in `/ee` | Generous core drives adoption; compliance features monetize |
| MIT + enterprise module | OpenHands | Agent runtime + sandbox | control-plane dirs + runtime-api | The governance layer is what enterprises pay for |
| MIT + cloud | LiteLLM | Gateway + budgets + keys | org-scope features, hosted | Infra open, org features paid |
| Proprietary service | Permit/Arcade/LangSmith/Evalsi | SDK/docs only | everything | No OSS distribution advantage |

## Options for Keelway
| # | Boundary | Pros | Cons |
|---|----------|------|------|
| O1 | Keep Apache-2.0 everywhere + sell hosted evidence service | Zero license friction; clean story | Harder to monetize self-hosters; competitors can lift code |
| O2 | Langfuse-style: MIT core (verify CLI, tapes, policy engine) + `/ee` (team policies, retention, dashboards, SSO) | Proven in-market; evidence format free → moat via standard adoption | Needs clean core/ee split; legal review for CLA/attribution |
| O3 | Source-available core (BSL/ELv2) | Stops cloud resale (the E2B/Phoenix choice) | Distribution friction; Phoenix's ELv2 is accepted in this buyer set |

**PROPOSED (pending founder):** O2 — MIT verify-CLI + evidence format as the free standard; `/ee` for team/compliance features. Rationale: the wedge's moat is format adoption; a BSL gate slows exactly the adoption the wedge needs. Apache-2.0→MIT relabeling is compatible (Apache is permissive); relicensing requires founder + any external-contributor consent (currently solo-authored = clean).

## Economics sketch (hypothesis, 0 WTP data)
- Free: `keelway verify` CLI, Action, evidence format, local inspection.
- Paid candidate: $X/dev/mo team policies + shared evidence store; enterprise: SSO/retention/compliance exports. Anchors: LangSmith $39/seat, E2B $150/mo Pro, LiteLLM EE custom.
- Pricing experiment (post-wedge): landing page with waitlist → measure intent at 2 price framings (dev-tool vs compliance line item).

## Legal-review checklist (founder/counsel)
- [ ] CLA or DCO needed before external contributions under split license
- [ ] Trademark: "Keelway" mark status; evidence-format name
- [ ] Third-party dep license scan (add to CI) — confirm no copyleft leaks into distribution
- [ ] Apache-2.0 patent grant implications if moving core to MIT
- [ ] `/ee` boundary: separate license file + key-check enforcement (copy Langfuse's mechanical pattern)
