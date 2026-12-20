# 10 — Security, Trust & Reliability
Status: AUDIT-BASED — eng-review findings (D20–D28) + verified code paths; remediation gated by wedge decision
Date: 2026-12-20

## Trust model the wedge must satisfy
Evidence must survive the agent's own account — matching AWS WA AGENTSEC05: tamper-evident artifacts, attribution to initiator, agent can't modify own history, separate trust boundary, queryable retrieval (W-16/W-17/W-18).

## Current security assets (verified real)
| Asset | Path | Verified state |
|-------|------|----------------|
| Merkle flight-recorder tapes | core tapes module | Append-only hash chain; README-labeled honestly |
| `keelway.lock` tool pinning | lockfile system | Cryptographic pin of tool surface |
| Sandbox runner | core/agents/sandbox.py | sandbox-exec/bwrap; verify() caches; **.git-file gap (worktrees)** |
| Air-gap fail-closed | model gateway routing | AirGapViolationError path exists |
| Quorum approvals | quorum module | Math tested; **actor binding + stale-quorum binding defects** |
| Signed bundles/cosign | release-artifacts.yml | cosign verify-blob in pipeline; **dispatch ref/tag mismatch hole** |
| Approval binding | agent_loop.py | **consume-before-execute + allow-always ordering defects** |

## Verified defects requiring remediation regardless of wedge (from eng review + outside voice, all source-verified)
> **Update 2026-12-20:** defect #9 found + fixed during tranche-2 gate build (bce0b093): `keelway_evidence` v0 trusted the **embedded** signer key — a forged bundle (tampered events re-signed under an attacker keypair) verified clean. Fixed via `--key` pinned-signer option (`signer_key_mismatch`); the CI action strongly recommends `public-key-file`. Lesson: an evidence verifier that trusts in-band identity is self-certifying — the gate's value IS the out-of-band key pin.
1. `run_kflow_dag` fabricated execution path (D26) — hard-fail required; callers need stub migration.
1. `run_kflow_dag` fabricated execution path (D26) — hard-fail required; callers need stub migration.
2. Quorum: actor from caller-named tokens (D28 → human-identity table); approval binds to `active_quorum_id` (delayed approval signs replacement request).
3. Approval: pending consumed before execution; crash → lost outcome; "allow always" rule created before validation.
4. KFlow registry memory-only: restart wipes DAG list; `.flow.json` checkpoints never read back.
5. Sandbox verify probes `.git` as directory — fails on linked worktrees (file form).
6. Session resume binds to current `_workspace_fs`, not persisted worktree — cross-session provenance breaks.
7. Self-healing `execute_test` unrestricted shell before worktree; verified patches write to original checkout.
8. Release: manual dispatch can sign artifacts from ref X under tag Y; wheel ships without rebuilt dev-app assets.

## Threat model (sketch for evidence wedge)
| Threat | Mitigation needed | Current gap |
|--------|-------------------|-------------|
| Agent tampers with own tape | Off-process append + external verify; agent IAM can't write store | Tapes are on-disk in workspace — same trust domain as agent; needs external sink for real assurance |
| Forged approvals | Auth-derived principal + human-identity table + nonce binding to action hash | D20/D28 fixes designed, unimplemented |
| Tool substitution post-pin | `keelway.lock` re-verify at execution time | Pin exists; execution-time enforcement partial |
| Evidence replay/forgery | Signed bundle + verifier command + optional transparency log | Cosign exists for releases, not for run evidence |
| Crash loses outcome | Persist consumption before exec; unknown-outcome reconciliation (matches W-17 IR guidance) | Finding #3 above |

## Reliability
- 1,622 tests collect; but wave-2 regression: D26 hard-fail breaks simulated `execute_dag` callers — migration required.
- Memory-only registries = restart amnesia (KFlow, sessions) — the #1 reliability defect class for an evidence product.
