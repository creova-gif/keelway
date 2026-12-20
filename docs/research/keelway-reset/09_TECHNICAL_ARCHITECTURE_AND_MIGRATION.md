# 09 — Technical Architecture & Migration
Status: BLOCKED ON GATE — principles + conditional target below
Date: 2026-12-20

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

## Migration risks (from audit)
- 49-commit divergence from origin/main — any extraction must rebase onto main first.
- D26 hard-fail breaks simulated execute_dag tests — stub migration required.
- 3 installers/2 formulas/4 web surfaces — deletion plan needed, not just new code.
