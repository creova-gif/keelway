# Whole-product review — HOLD SCOPE — December 18, 2026

> Mode: **HOLD SCOPE** — assess the product as directed today; examine readiness,
> contradictions, edge cases and failures within the current direction. No scope
> expansion or reduction proposed.
>
> Framing update since the review began: Keelway is to be treated as **enterprise
> software**, and a market audit was commissioned to test whether what is being
> built is needed or already exists. That audit is companion evidence:
> `docs/audits/MARKET_AUDIT_2026-12-18.md`.
>
> Evidence basis: `feat/product-reconstruction` through doc commit `a26610a2`
> (R-01–R-14 landed); `docs/audits/KEELWAY_CURRENT_STATE_2026-11.md`; charter
> `keelway_architecture_v71/01_PRODUCT_CHARTER.md`; external market sources cited
> in the market audit. External claims are directional, not audited.

## Verdict

**The product direction is legitimate — the category is real and funded — but
Keelway's current shape does not yet match either of its two stated identities,
and the gap is now the primary risk, not opportunity.** As enterprise software it
is missing the table stakes enterprises buy on (an IdP-verified SSO deployment,
hosted or supported
deployment, SOC 2 posture, one blessed install path, reference customers). As the
charter's stated wedge (governed coding-agent changes with evals + human gates +
verifiable receipts, customer-custody execution) it is over-built — the v79
sovereignty layer specifies defense-grade ceremonies with zero pilots and no
funded qualification plan. HOLD SCOPE holds; everything below is about making the
current direction coherent, not changing it.

## 1. What is real (verified)

- Runtime/CLI, agent loop, task state machine (16 states), approval rules,
  Merkle audit tape, air-gap egress refusal, cost ledger, local dev app,
  marketing site — all land and are tested (1612 pytest, 349 Vitest, TS clean
  as of the reconstruction branch).
- The charter's engineering invariants (fail-closed egress, customer-managed
  execution, two-human approvals) are implemented posture, not just prose —
  for the *local* tier.
- Honest docs culture: the November audits correctly label what is VERIFIED vs
  IMPLEMENTED-BUT-UNVERIFIED vs PLANNED. Keep this standard.

## 2. Contradictions to resolve (in current direction)

| # | Contradiction | Reality | Severity |
|---|---|---|---|
| C1 | "Desktop-downloadable product" goal | Unsigned macOS-arm64 feasibility build; no bundled Python, no installer, no published artifact | High — a published download button pointing at a feasibility build is a truthfulness problem |
| C2 | Three installers | `bin/install.sh`, `scripts/install.sh`, `web-next/public/install.sh` diverge in targets/flow | High — enterprise buyers expect one blessed path |
| C3 | Enterprise positioning | OIDC+PKCE, SCIM v2, 2-of-2 P-10 quorum and SIEM export exist as real backends (`core/api/platform_enterprise_routes.py`, JWKS verify + SSRF-guarded discovery) but are unvalidated against a real IdP; no hosted offering, no SOC 2 posture, zero pilots | High — "enterprise software" is currently a claim, not a deliverable tier — though narrower than first assessed |
| C4 | Demand evidence | Charter calls for 15–20 ICP interviews; the assigned Rigel St. Pierre interview has no recorded evidence; no external users on record | Critical — every scope decision below rests on an unvalidated demand hypothesis |
| C5 | Roadmap premise | R-15 assumed `/v1/workflows/catalog`; actual surfaces are `/v1/kflow/dags` + specific `/v1/workflows/...` | Medium — stale premise, easy fix |
| C6 | Sovereignty tier vs stage | v79 specifies PIV smart cards, dual customer WORM appliances, measured-boot attestation — defense-grade, years of qualification, aimed at the longest procurement cycle in software | High — inventory, not product, without a funded qualifying customer |

## 3. Market reality (from the audit — condensed)

- **The need is real.** "Agent control plane" is an analyst-named category
  (Forrester, Dec 2025), sized $460M → $5.18B (41% CAGR). Surveys: 98% of
  enterprise leaders would allow autonomous production changes under
  safeguards; 69% say security is slowing agent adoption; 98% factor agent
  controls into SaaS renewals. ~$1.3B in 2026 M&A (F5→Zenity ~$900M,
  Cisco→Astrix ~$400M, Factory→HumanLayer).
- **Almost every component exists.** LiteLLM Enterprise covers gateway +
  budgets + spend + audit + SSO self-hosted. Zenity does deterministic
  allow/modify/block *over coding agents* at production scale. Microsoft Agent
  365 gives fleet registry + Entra identity governance. Factory ships
  airgapped managed settings. HumanLayer shipped approval-as-a-service.
- **The differentiator is commoditizing.** Agent execution receipts are
  converging on open standards (IETF `draft-emirdag-scitt-ai-agent-execution`,
  Raucle spec, Obsigna OSS). A proprietary Merkle tape is table stakes within
  ~12 months; a standards-compatible one is a compliance feature.
- **What survives:** vendor-neutral governance *of the software-engineering
  loop* — evals-before-promotion, governed-changes-shipped, CI evidence,
  customer-custody execution. Thin, and closing from three directions
  (agent vendors inward, security vendors outward, hyperscalers top-down).

## 4. Roadmap dispositions (P2/P3, within current direction)

**Retain — load-bearing for the surviving wedge:**
- KFlow/workflow UX, parallel sessions, approvals UX — these are the visible
  surface of "governed changes shipped."
- The audit-tape + air-gap + gate implementation — but see decision D2.

**Defer — not load-bearing before first pilot:**
- Extensions/marketplace rail, administrative/tier surfaces, PM integrations
  beyond the wedge demo path, accessibility/performance polish beyond baseline.

**Correct, don't build:**
- R-15 workflow-catalog premise (C5): re-scope to `/v1/kflow/dags` reality.
- C1/C2: converge to one installer; relabel the desktop artifact as
  feasibility/preview until it is a real installer — or remove the download
  CTA. The enterprise bar does not forgive an oversold download.

## 5. Enterprise-readiness gaps (what "enterprise software" actually requires)

Ordered by what a first pilot would demand, not by platform ambition:

1. One install/deploy path, documented and tested end-to-end (C2).
2. Prove the SSO path against a real IdP (Okta or Entra sandbox). The code
   exists — OIDC+PKCE exchange, SCIM v2 provisioning, dual-human P-10 quorum —
   verified in repo during the 2026-12-18 UI stress test; what is missing is an
   end-to-end validated deployment, not the feature itself.
3. Supportable deployment shape: either hosted control plane or a clean
   customer-VPC/self-hosted story — LiteLLM's "your VPC, SOC 2" is the
   benchmark buyers will quote.
4. Evidence outputs an auditor accepts: signed receipts **in the emerging
   standard**, not a proprietary tape (decision D2).
5. One reference customer. Without it, every other item is optional.

## 6. Decisions required (founder-gated — HOLD SCOPE preserves direction, these choose *within* it)

- **D1 — Which tier is the enterprise product?** Options: (a) self-hosted
  control plane for SWE-agent fleets (LiteLLM-style, matches customer-custody
  invariant); (b) hosted control plane + customer-managed execution (better
  economics, contradicts nothing, but is unbuilt); (c) stay local-first
  developer tool and drop the enterprise label until the first paid pilot.
  The audit favors (a); (c) is honest if no pilot exists within ~2 quarters.
- **D2 — Receipts: proprietary or standards-track?** Adopt
  `draft-emirdag-scitt`/Obsigna-compatible receipts. Recommendation: adopt —
  converts a commoditizing differentiator into a compliance feature and
  removes an interop objection.
- **D3 — Sovereignty tier gating.** Move WORM/PIV/measured-boot (ADR-047..076
  cluster) behind an explicit "funded qualifying customer" gate in the
  roadmap — keep the specs, stop treating them as near-term build targets.
- **D4 — Demand evidence plan.** Stand up the charter's own 15–20 interview
  protocol with dates and a falsifiable pass/fail line (e.g., ≥N interviews →
  ≥M design partners by a set date), rather than adding more ADRs.

## 7. What this review did NOT do

- Did not expand or reduce product scope (HOLD SCOPE).
- Did not re-run the full repo verification from the November audit; verified
  state above is inherited from `KEELWAY_CURRENT_STATE_2026-11.md` and the
  reconstruction branch receipts.
- External market claims are secondary-source research; validate named
  competitor features before using them in sales or positioning material.
