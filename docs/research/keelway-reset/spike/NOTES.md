# Shipability Spike — `keelway verify` extraction feasibility

**Status:** DONE — verdict **FEASIBLE** (spike passed end-to-end, `evidence/spike-results.json`)
**Date:** 2026-01-06 · research-only, no product code changed
**Answers:** `04` validation action #2 and `15` question E2 — "can the evidence machinery extract into a standalone `keelway verify` CLI in <2 weeks?"

## What the spike ran

`keelway_verify_spike.py` drives the **real repo modules** (not reimplementations) through the full Wedge-G evidence loop and exports one self-contained JSON artifact that a third party can re-verify:

| Step | Real module | Result |
|---|---|---|
| `keelway.lock` pin → verify | `core/platform/mcp_lockfile_and_bench.py` (`SQLiteSupplyChainLockEngine`) | `PINNED` → `LOCK_VERIFIED`; simulated rug-pull → `DRIFT_RUG_PULL_BLOCKED` (correct tool flagged) |
| Run-evidence chain | `core/security/merkle_audit.py` (`AuditMerkleTree`) | hash-chained 4 events → merkle root; inclusion proof verifies; tampered root rejected |
| Signed policy bundle | `keelway/policy/bundle.py` (`PolicyBundleAuthority`/`LocalPolicyBundleVerifier`) | signs + verifies; tampered payload → `ERR_INVALID_POLICY_BUNDLE_SIGNATURE`; anti-rollback epoch enforced |
| Export + re-verify | all of the above | single `evidence.json` re-verified standalone (root match + bundle signature) |

Reproduce: `python3 -m venv /tmp/v && /tmp/v/bin/pip install sqlalchemy pydantic && /tmp/v/bin/python spike/keelway_verify_spike.py`

## Extraction-surface assessment (the coupling map)

| Module | LOC | Third-party deps | Internal deps | Verdict |
|---|---|---|---|---|
| `core/security/merkle_audit.py` | 226 | sqlalchemy (DB fns only) | `core.storage.models` (DB fns only) | **Easy** — `AuditMerkleTree` + proofs are pure stdlib; lift class out, drop `EnterpriseAuditExporter` |
| `core/platform/flight_tape.py` | 628 | none (sqlite3 stdlib) | `core.platform.kbrain_khub` (one db-path resolver) | **Easy-medium** — DLP scrub + tape models are the value; swap the resolver for a `--db` arg |
| `core/platform/mcp_lockfile_and_bench.py` | 432 | none | `flight_tape` (3 helpers), `shadow_distillation` (DLP + db path) | **Medium** — pulls the flight_tape + sanitizer chain |
| `keelway/policy/bundle.py` | 124 | pydantic | none | **Trivial** — already standalone; see caveat below |
| `core/cli_supply_chain.py` | 185 | argparse | the lock engine | **Trivial** — it's already the CLI wiring |

**Total evidence core: ~1.5k LOC**, of which ~700 LOC is directly liftable with near-zero surgery (bundle + merkle tree + CLI shell). The DLP sanitizer chain (`shadow_distillation` → `kbrain_khub` db-path resolver) is the only real coupling knot — both resolvable by taking an explicit `db_path` argument instead of resolving one.

## Caveats found while spiking (honest flags)

1. **`bundle.py` uses a hardcoded shared HMAC key** (`BUNDLE_AUTHORITY_KEY` is a constant byte-string in source). Fine for a spike; a shipped verifier needs real signing (ed25519/cosign) — this is a known gap, not a blocker.
2. `merkle_audit.py` carries `sqlalchemy`+storage-model imports for the *audit-DB reader* — the standalone CLI doesn't need them; extraction = lift the pure class.
3. `verify_mcp_lockfile(simulate_mode=...)` proved the tamper-detection verdicts are real code paths, not just happy-path.
4. The spike ran on Python 3.14 (repo targets 3.11) — modules imported and ran clean; no compatibility issue surfaced.

## Verdict on the <2-weeks bar

**Yes — comfortably.** The dependency surgery is shallow: one class lift, one db-path parameterization, one DLP import chain to either vendor (~150 LOC) or keep. The harder work is product-shaped (CLI UX, evidence-bundle schema versioning, GitHub Action packaging, transcript-ingest adapters for LangChain/claude-code/Agents SDK formats) — not untangling the 70k-LOC platform. Estimate: working `keelway verify` skeleton in days; polished CI-gate + one transcript adapter inside the 2-week bar.

## What this does NOT prove

- Demand/WTP — still zero evidence (founder interviews pending)
- Transcript ingest — spike synthesizes events; real adapters (OTel GenAI, claude-code logs, LangSmith traces) unbuilt
- Distribution — nothing published; the artifact format is `v0-spike`, not a spec
