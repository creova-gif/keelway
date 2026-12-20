# 14 — Engineering Implementation Backlog
Status: GATED — prompt requires "gated implementation": no product-code work before founder wedge approval.
Date: 2026-12-20

## Known-safe pre-decision items (docs/research only — already done)
- Gate 0 audit + A/B desk research + decision matrix + memo. ✅

## Gated backlog (holds until wedge approved — do not start)
If wedge G approved, first tranche (PR-sized, to be detailed post-approval):
1. Extract evidence core (tapes+lockfile+receipts) into importable package — depends on: rebase onto main (49-commit drift).
2. `keelway verify` CLI skeleton on extracted package.
3. GitHub Action wrapping verify → PR gate.
4. Defect fixes that carry regardless: D26 hard-fail + stub migration; approval ordering (claim before side effects, persist consumption); KFlow persistence or deletion; .git-file probe; state-model consolidation.
5. Distribution: PyPI publish + converge 3 installers → 1.

## Wave-2 note (on record, paused)
T1–T10 from the eng review (PRODUCT_RECONSTRUCTION.md) remain valid defect fixes; several (D26, approval ordering, session binding, KFlow durability) appear in the gated backlog above — do NOT schedule them into wave-2 platform work while the reset decides direction.
