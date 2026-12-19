# 03 — Competitor Benchmark (SKELETON — Gate 0 seed)

**Status**: seeded with existing in-repo matrices + the master-prompt source list. Full Phase B deep-dive pending.

## Existing in-repo research (reuse — don't redo)
- `docs/product/COMPETITIVE_FEATURE_MATRIX.md` — capability rows vs Cursor/Claude Code/Devin/Copilot (2026-11 posture, directional)
- `docs/product/COMPETITIVE_UX_MATRIX.md`
- `KEELWAY_GLOBAL_COMPETITIVE_AND_EXPANSION_DEEP_DIVE.md` (referenced from matrix)
- `docs/competitive-program` branch — KEEL-COMP-001 workstream audits

## Hard question (from prompt) — to answer with evidence, not vibes
> If a user already has Claude Code / Cursor / Devin / a LangGraph agent + a tool gateway, why install Keelway instead of configuring their existing stack?

Candidate answer to test: *because existing stacks can't prove what ran, whether it was allowed, and whether it was tested — across agents — in one exportable record.* Test against: OpenHands control plane, CI policy engines, LiteLLM+Temporal+Langfuse composition.

## Benchmark job matrix (to execute in Phase B)
For each competitor: clean install · connect existing agent · register tool · enforce deny/allow · approval · interrupt/recover · inspect trace/prove artifact · export evidence · remove integration. Record time/failures/cost from actual quickstarts.

## Source classes
- official docs + repos/releases/issues (primary)
- public job postings / surveys / papers / advisories / community threads (secondary)
- vendor marketing labeled separately; negative evidence sought in issues/discussions
