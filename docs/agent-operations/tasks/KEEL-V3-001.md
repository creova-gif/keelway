# KEEL-V3-001 — V3 Product Experience Overhaul Program

**Status**: IN_PROGRESS · **Branch**: TBD (P0 work branches off the desktop stack) · **Agent**: Devin · **Date**: 2026-12-02
**Supersedes**: prior incremental design prompts. This is the governing program doc.

## Directive (owner, 2026-12-02)

Full UI/UX audit of Keelway screenshots scored surfaces ~25–45/100. Critical findings:
file-content 404s, file-tree decoding errors, simulated model labeling,
marketplace loading states, typography too small, competing nav layers.

Mandate:
1. **Competitive design research is mandatory** — the complete Keelway UI/UX
   reference library: actual desktop apps, screenshots, onboarding journeys,
   component docs, interaction patterns, public source code, engineering
   publications. NOT just marketing sites.
2. **Reference board inside the existing Keelway Paper brand kit**, organized
   into 18 categories:
   brand identity · typography/a11y · app shell/nav · agent management ·
   agent sessions/conversations · task management · multi-agent orchestration ·
   IDE/terminal · no-code workflow builder · project/product management ·
   security/human approvals · infrastructure/monitoring · audit/verification ·
   marketplace · documentation · settings · onboarding/installation ·
   website/downloads.
3. Per reference record: source URL, screenshots, pattern studied, problem
   solved, adaptation into Keelway's original identity.
4. Primary app refs: **Linear, Antigravity, Codex, Factory, Conductor, Raycast,
   Zed, Vercel Geist**. Specialized ops refs: **n8n, Railway, Grafana,
   LangSmith, 1Password, Infisical**.
5. Preserve/refine the **black-and-gold identity**; produce an original,
   accessible, implementation-ready design system; every approved design must
   map to real Keelway functionality — distinguish conceptual vs implemented
   capabilities (epistemic honesty invariant).

## Execution order

- **P0 — Functional-integrity baseline** (before any visual redesign):
  fix runtime errors + real-vs-simulated capability audit.
  Known items from the audit:
  - file-content fetches returning 404
  - file-tree decoding errors
  - simulated/fake model responses labeled as real
  - marketplace loading states (indefinite spinners / dead ends)
  - typography below accessible sizes
  - competing navigation layers (consolidate to one)
- **P1 — Reference board build-out** in Paper (18 categories, per-reference
  records per mandate §3).
- **P2 — Design system v3**: tokens, type scale, component specs mapped to
  real API surface (`/v1/*` endpoints only — no invented capabilities).
- **P3 — Screen-by-screen redesign** against P0-fixed baseline.

## Rules

- No redesign of a surface until its P0 functional defects are fixed or
  explicitly deferred with owner sign-off.
- Every Paper board annotation must carry a capability tag:
  `IMPLEMENTED` (endpoint exists, tested) / `PARTIAL` / `CONCEPTUAL`.
- DESIGN.md remains the token source of truth; V3 refinements update it, not
  fork it.
