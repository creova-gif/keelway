# 14 — Engineering Implementation Backlog
Status: **ACTIVE** — wedge G approved by founder; tranche 1 landed
Date: 2026-12-20 (updated post-extraction)

## Known-safe pre-decision items (docs/research only — already done)
- Gate 0 audit + A/B desk research + decision matrix + memo. ✅

## Tranche 1 — DONE (branch `feat/keelway-verify`, commit f6d9c7ad)
1. ✅ Extract evidence core → `keelway_evidence/` package (merkle, chain, signing, bundle, dlp, lockfile, transcripts/codex). NOTE: extracted from `feat/product-reconstruction` @2bf6eb18 — the 49-commit main divergence is carried, not resolved.
2. ✅ `keelway-verify` CLI: `keygen | record --from codex | check | inspect | lock pin|verify|list`
3. ✅ 55 tests incl. all tamper classes; live-verified on real codex rollout

## Tranche 2 — next (PR-sized)
4. ✅ GitHub Action wrapping `check` → PR evidence gate (commit bce0b093): root `action.yml` composite + `check --key` signer pinning + `--github` annotations/summary + dogfood workflow. Also closed a real hole: embedded-key-only verification let a forged bundle verify — pinned signer is the fix.
5. ✅ claude-code adapter (commit 4f360a60): `record --from claude` reads `~/.claude/projects/**.jsonl` — no `claude` auth needed (adapter parses transcripts, not API). Verified on real 8,393-line session → 3,947 events → PASS under pinned key. **Agent neutrality proven: 2 vendors' formats.**
6. ✅ Hosted verify endpoint (commit 0ca6d889): `keelway-evidence-serve` — stateless FastAPI `POST /v1/evidence/verify` with server-side org-key pinning (`--keys-dir <org>.pub`). Stateless by design; hosted vault is the SaaS tranche. Live-verified over real uvicorn.
7. ✅ Sandbox extraction (commit 8aa32759): `wrap` runs commands inside the self-verified seatbelt/bubblewrap boundary and signs the confinement proof (sandbox_probe → tool_call → tool_result; fail-closed refusal recorded as evidence). **Quorum deliberately deferred** — coupled to agent_loop/identity + carries D28 defects; extracting known-broken authz into the evidence product is wrong until D28 lands.
8. PyPI publish — dist split landed (commit 4e4e1a81): `keelway-evidence` standalone dist in `pkgs/keelway-evidence/` (35KB wheel, pydantic+cryptography only, `[serve]` extra). `release-pypi.yml` builds+publishes both dists via trusted publishing. Remaining: founder registers `keelway-evidence` trusted publisher on PyPI (same workflow/env as `keelway`), sets `PYPI_PUBLISH_ENABLED=true`, then release trigger.
9. ✅ Rebase resolved: wedge-only rebase onto `origin/main` (61-commit delta, **0 conflicts** — only `pyproject.toml` scripts-section proximity). 12 inherited dev-app reconstruction commits deliberately NOT replayed — they stay on `feat/product-reconstruction` to land separately. Pushed as `feat/keelway-verify`, draft PR #459. Dogfood `evidence-gate.yml` passed on real CI (first live proof of composite action).

## Platform defect fixes (carry regardless — not started)
- D26 hard-fail + stub migration; approval ordering (claim before side effects, persist consumption); KFlow persistence or deletion; .git-file probe; state-model consolidation (16-enum vs inline vs README-12); converge 3 installers → 1.

## Wave-2 note (on record, paused)
T1–T10 from the eng review (PRODUCT_RECONSTRUCTION.md) remain valid defect fixes; several (D26, approval ordering, session binding, KFlow durability) appear in the gated backlog above — do NOT schedule them into wave-2 platform work while the reset decides direction.
