"""Wedge-G shipability spike: end-to-end evidence loop using REAL keelway modules.

Research-artifact only (docs/research/keelway-reset/spike/) — not product code.
Runs against modules imported directly from this repo to prove the extraction
surface works standalone (stdlib + sqlalchemy + pydantic only).

Demonstrates, in one artifact:
  1. keelway.lock pin -> clean verify -> simulated rug-pull/poisoning blocks
  2. hash-chained run events -> AuditMerkleTree root + inclusion proof
  3. policy bundle sign/verify (+tamper rejection)
  4. exportable evidence bundle -> standalone re-verification
"""

import hashlib
import json
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO_ROOT))

from core.security.merkle_audit import AuditMerkleTree  # noqa: E402
from core.platform.mcp_lockfile_and_bench import SQLiteSupplyChainLockEngine  # noqa: E402
from keelway.policy.bundle import LocalPolicyBundleVerifier, PolicyBundleAuthority  # noqa: E402

WORKSPACE = "spike-wedge-g"


def _chain_events(events):
    """Hash-chain run events like the audit recorder does: each event commits to prev hash."""
    leaves, prev = [], "GENESIS"
    for ev in events:
        h = hashlib.sha256((prev + json.dumps(ev, sort_keys=True)).encode()).hexdigest()
        leaves.append(h)
        prev = h
    return leaves


def run_spike():
    out = {"spike": "wedge-g-evidence-layer", "steps": {}}
    tmp = Path(tempfile.mkdtemp(prefix="kw-spike-"))

    # 1. Lockfile lifecycle: pin -> verify clean -> rug-pull -> poisoning
    engine = SQLiteSupplyChainLockEngine(db_path=tmp / "spike_locks.db")
    tools = [
        {"server_id": "mcp-git", "tool_name": "git_status", "description": "read git status"},
        {"server_id": "mcp-git", "tool_name": "git_commit", "description": "create a commit"},
        {"server_id": "fs", "tool_name": "read_file", "description": "read a file"},
    ]
    pin = engine.pin_mcp_lockfile(workspace_id=WORKSPACE, tools=tools)
    clean = engine.verify_mcp_lockfile(workspace_id=WORKSPACE, lockfile_id=pin["lockfile_id"])
    rug = engine.verify_mcp_lockfile(workspace_id=WORKSPACE, lockfile_id=pin["lockfile_id"], simulate_mode="rug_pull")
    out["steps"]["lockfile"] = {
        "pin_status": pin["status"],
        "merkle_root_sha256": pin["merkle_root_sha256"],
        "clean_verdict": clean["verdict"],
        "rug_pull_verdict": rug["verdict"],
        "drifted_tools": rug["drifted_tools"],
    }

    # 2. Run-evidence hash chain + merkle root + inclusion proof
    events = [
        {"type": "policy_loaded", "lockfile_id": pin["lockfile_id"], "verdict": clean["verdict"]},
        {"type": "tool_call", "tool": "fs/read_file", "allowed": True},
        {"type": "tool_call", "tool": "mcp-git/git_commit", "allowed": True},
        {"type": "verification", "verification_id": clean["verification_id"], "sha256": clean["verification_sha256"]},
    ]
    leaves = _chain_events(events)
    tree = AuditMerkleTree(leaves)
    root = tree.get_root()
    proof = tree.get_proof(1)
    proof_ok = AuditMerkleTree.verify_proof(leaves[1], proof, root)
    proof_bad = AuditMerkleTree.verify_proof(leaves[1], proof, hashlib.sha256(b"tampered").hexdigest())
    out["steps"]["run_evidence"] = {
        "chain_len": len(leaves), "merkle_root": root,
        "inclusion_proof_verified": proof_ok, "tampered_root_rejected": not proof_bad,
    }

    # 3. Signed policy bundle + tamper rejection
    authority = PolicyBundleAuthority()
    bundle = authority.create_and_sign_bundle(
        bundle_id="kbundle-spike-001", org_id="spike-org", version=1,
        allowed_tools=[t["tool_name"] for t in tools],
        allowed_repos=["keelway"], sensitive_patterns=["sk-"], ttl_days=30,
    )
    ok, msg = LocalPolicyBundleVerifier().verify_and_load(bundle, "spike-org")
    tampered = bundle.model_copy(deep=True)
    tampered.payload.max_cost_cents = 999999
    ok2, msg2 = LocalPolicyBundleVerifier().verify_and_load(tampered, "spike-org")
    out["steps"]["policy_bundle"] = {
        "verify_ok": ok, "verify_msg": msg, "tamper_ok": ok2, "tamper_msg": msg2,
    }

    # 4. Exportable artifact: one JSON any third party can re-verify
    artifact = {
        "schema": "keelway-evidence/v0-spike",
        "policy_bundle": bundle.model_dump(),
        "lockfile": json.loads(pin["lockfile_json"]),
        "run_chain_leaves": leaves,
        "run_merkle_root": root,
        "events": events,
        "verifications": [clean["verification_sha256"], rug["verification_sha256"]],
    }
    artifact_path = tmp / "evidence.json"
    artifact_path.write_text(json.dumps(artifact, indent=2))

    # standalone re-verify of the exported artifact
    loaded = json.loads(artifact_path.read_text())
    re_leaves = _chain_events(loaded["events"])
    re_root = AuditMerkleTree(re_leaves).get_root()
    re_ok = (
        re_root == loaded["run_merkle_root"]
        and LocalPolicyBundleVerifier().verify_and_load(
            type(bundle)(**loaded["policy_bundle"]), "spike-org"
        )[0]
    )
    out["steps"]["exported_artifact"] = {
        "path": str(artifact_path), "re_verified": re_ok, "root_match": re_root == root,
    }

    all_pass = (
        pin["status"] == "PINNED" and clean["verdict"] == "LOCK_VERIFIED"
        and rug["verdict"] == "DRIFT_RUG_PULL_BLOCKED" and proof_ok and not proof_bad
        and ok and not ok2 and re_ok
    )
    out["verdict"] = "FEASIBLE" if all_pass else "SPIKE_FAILURE"
    return out


if __name__ == "__main__":
    result = run_spike()
    print(json.dumps(result, indent=2))
    sys.exit(0 if result["verdict"] == "FEASIBLE" else 1)
