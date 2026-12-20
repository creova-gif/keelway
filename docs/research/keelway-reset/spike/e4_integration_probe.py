"""E4 integration probe: REAL codex rollout transcript -> signed evidence bundle -> standalone verify.

Closes the transcript-ingest leg left open by the first spike (which synthesized
events). Uses the real 2026-12-19 codex outside-voice rollout as the source run.

Note on E4 scope: the original pass bar named claude-code hooks; claude CLI is
logged out on this host (`claude auth status` -> loggedIn:false), so this probe
uses codex rollouts — a *different* vendor format, which if anything strengthens
the agent-neutrality claim. The claude-code hooks adapter remains open.

Verdict: FEASIBLE if ingest produces a non-trivial event set, the signed bundle
verifies standalone, and every tamper is caught.
"""

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
SPIKE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(SPIKE_DIR))

from core.security.merkle_audit import AuditMerkleTree  # noqa: E402
from keelway.policy.bundle import LocalPolicyBundleVerifier, PolicyBundleAuthority, SignedPolicyBundle  # noqa: E402
from transcript_ingest import chain_events, ingest_codex_rollout  # noqa: E402

ROLLOUT = Path.home() / ".codex/sessions/2026/12/19/rollout-2026-12-19T12-44-27-01a28f67-af9d-7fe3-8899-a1adbbfe6f84.jsonl"
OUT_PATH = SPIKE_DIR.parent / "evidence" / "spike-e4-artifact.json"


def run_probe(rollout_path=ROLLOUT):
    out = {"probe": "e4-real-transcript-ingest", "source": str(rollout_path), "steps": {}}

    events, stats = ingest_codex_rollout(rollout_path)
    out["steps"]["ingest"] = {"events": len(events), "stats": stats}

    # hash-chain + merkle over the real transcript
    leaves = chain_events(events)
    tree = AuditMerkleTree(leaves)
    root = tree.get_root()
    # prove inclusion for a real mid-run tool_call
    tool_idx = next(i for i, e in enumerate(events) if e["type"] == "tool_call")
    proof = tree.get_proof(tool_idx)
    proof_ok = AuditMerkleTree.verify_proof(leaves[tool_idx], proof, root)

    # sign the run's governing policy + evidence root into one exportable bundle
    authority = PolicyBundleAuthority()
    bundle = authority.create_and_sign_bundle(
        bundle_id=f"kev-{leaves[0][:8]}", org_id="codex-rollout", version=1,
        allowed_tools=sorted({e["data"].get("tool") for e in events if e["type"] == "tool_call"} - {None}),
        allowed_repos=[events[0]["data"].get("cwd", "")], sensitive_patterns=["sk-"],
        ttl_days=365,
    )

    artifact = {
        "schema": "keelway-evidence/v0-spike",
        "source_transcript": {"file": str(rollout_path), "sha256": __import__("hashlib").sha256(rollout_path.read_bytes()).hexdigest()},
        "session": events[0]["data"],
        "policy_bundle": bundle.model_dump(),
        "run_merkle_root": root,
        "event_count": len(events),
        "events": events,
        "chain_leaves": leaves,
    }
    OUT_PATH.write_text(json.dumps(artifact, indent=2))

    # ---- standalone verification of the exported artifact ----
    loaded = json.loads(OUT_PATH.read_text())
    re_leaves = chain_events(loaded["events"])
    re_root = AuditMerkleTree(re_leaves).get_root()
    bundle_ok, bundle_msg = LocalPolicyBundleVerifier().verify_and_load(
        SignedPolicyBundle(**loaded["policy_bundle"]), "codex-rollout"
    )
    # tamper probes: flip one event field; truncate the chain
    t1 = json.loads(json.dumps(loaded))
    t1["events"][tool_idx]["data"]["command"] = "rm -rf /"
    tamper1_caught = AuditMerkleTree(re_leaves := chain_events(t1["events"])).get_root() != loaded["run_merkle_root"]
    t2 = json.loads(json.dumps(loaded))
    t2["events"] = t2["events"][:-2]
    tamper2_caught = AuditMerkleTree(chain_events(t2["events"])).get_root() != loaded["run_merkle_root"]

    out["steps"]["verify"] = {
        "artifact": str(OUT_PATH),
        "root_match": re_root == loaded["run_merkle_root"],
        "inclusion_proof_ok": proof_ok,
        "bundle_verified": bundle_ok, "bundle_msg": bundle_msg,
        "tamper_edit_caught": tamper1_caught,
        "tamper_truncate_caught": tamper2_caught,
    }

    all_pass = (
        len(events) >= 10 and re_root == root and proof_ok and bundle_ok
        and tamper1_caught and tamper2_caught
        and stats.get("tool_call", 0) > 0
    )
    out["verdict"] = "FEASIBLE" if all_pass else "PROBE_FAILURE"
    return out


if __name__ == "__main__":
    result = run_probe()
    print(json.dumps(result, indent=2))
    sys.exit(0 if result["verdict"] == "FEASIBLE" else 1)
