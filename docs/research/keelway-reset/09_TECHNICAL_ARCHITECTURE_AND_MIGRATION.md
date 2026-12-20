# 09 — Technical Architecture & Migration
Status: **ACTIVE** — wedge G approved; v0 architecture EXISTS (see below)
Date: 2026-12-20 (updated post-extraction)

## Invariants (apply to any wedge)
1. Evidence artifacts are append-only and produced outside the agent's trust domain (W-16/W-18).
2. One state model — consolidate 16-member enum vs inline strings vs README-12 (from 01).
3. Fail-closed: missing evidence = gate failure, never silent pass (D26 pattern).
4. Distribution-first: install <2 commands; no platform prerequisite.

## Conditional target (wedge G)
```
agent run ──wrap──> keelway verify ──emit──> evidence.bundle (signed)
                                            │
            ┌── CI Action ──check──> gate verdict
            ├── CLI inspect ──> human-readable decisions
            └── (later) hosted verify / dashboard — POST-approval only
```
Migration: extract tapes+lockfile+receipts+sandbox from `core/` into importable `keelway-evidence` package; retire second API surface; persist or delete KFlow registry; state-model consolidation.

## As-built v0 (branch `feat/keelway-verify`, commit f6d9c7ad, 2026-12-20)

`keelway_evidence/` package — extracted, dependency-light (stdlib + pydantic + cryptography):

```
agent run ──transcript──> keelway-verify record ──> evidence.json (ed25519-signed bundle)
                                                        │
                     keelway-verify check ──> offline verify (chain+merkle+inclusion+sig), exit 1 on tamper
                     keelway-verify inspect ──> human-readable run record
                     keelway-verify lock pin/verify ──> supply-chain pinning, rug-pull/poison blocks
```

Modules: `merkle` (verbatim `AuditMerkleTree`), `chain` (hash-chained events), `signing` (ed25519 — replaces hardcoded HMAC key), `bundle` (`keelway-evidence/v0` schema), `dlp` (verbatim scrub patterns), `lockfile` (verbatim `SQLiteSupplyChainLockEngine`, platform db-resolver replaced), `transcripts/codex` (rollout ingest), `cli`. Tests: 55. Verified on real codex rollout (49 events → signed → verified).

Remaining extraction decisions: sandbox runners + quorum not yet extracted (post-v0); KFlow registry/state-model consolidation deferred to platform work; rebase-onto-main question open (base is `feat/product-reconstruction` @2bf6eb18 — 49-commit divergence vs origin/main unresolved).

## Migration risks (from audit)
- 49-commit divergence from origin/main — any extraction must rebase onto main first.
- D26 hard-fail breaks simulated execute_dag tests — stub migration required.
- 3 installers/2 formulas/4 web surfaces — deletion plan needed, not just new code.
