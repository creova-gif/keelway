"""Evidence bundle — the signed, exportable artifact at the center of the wedge.

`keelway-evidence/v0` schema: a bundle binds
  - source: what produced the events (transcript file sha, agent identity, cwd)
  - policy: the governing policy summary (allowed tools, org, bundle id/version)
  - events: the normalized, DLP-scrubbed, hash-chained run record
  - merkle_root: commitment over the chain leaves
  - signature: ed25519 over canonical({schema, source, policy, merkle_root, leaves})

Verification is fully offline: re-derive chain -> root -> inclusion proof ->
signature, using only the embedded public key.
"""
from __future__ import annotations

import hashlib
from typing import Any, Dict, List, Optional, Tuple

from cryptography.hazmat.primitives import serialization
from pydantic import BaseModel

from ._helpers import _canonical_json, _utc_now
from .chain import chain_events
from .merkle import AuditMerkleTree
from .signing import public_key_pem, sign as ed_sign, verify as ed_verify

BUNDLE_SCHEMA = "keelway-evidence/v0"


class EvidenceSource(BaseModel):
    kind: str  # e.g. "codex_rollout", "manual", "wrapped_run"
    detail: Dict[str, Any] = {}


class EvidencePolicy(BaseModel):
    bundle_id: str
    org_id: str
    version: int = 1
    allowed_tools: List[str] = []
    allowed_repos: List[str] = []
    issued_at: str = ""


class EvidenceBundle(BaseModel):
    schema_version: str = BUNDLE_SCHEMA
    created_at: str
    source: EvidenceSource
    policy: EvidencePolicy
    event_count: int
    events: List[Dict[str, Any]]
    chain_leaves: List[str]
    merkle_root: str
    public_key_pem: str
    signature: str


def _signed_payload(b: EvidenceBundle) -> bytes:
    return _canonical_json(
        {
            "schema_version": b.schema_version,
            "source": b.source.model_dump(),
            "policy": b.policy.model_dump(),
            "event_count": b.event_count,
            "merkle_root": b.merkle_root,
            "chain_leaves": b.chain_leaves,
            "events": b.events,
        }
    ).encode("utf-8")


def produce_bundle(
    events: List[Dict[str, Any]],
    *,
    source: EvidenceSource,
    policy: EvidencePolicy,
    private_key,
) -> EvidenceBundle:
    """Chain events, commit via merkle root, sign the whole record."""
    if not events:
        raise ValueError("cannot produce an evidence bundle over zero events")
    leaves = chain_events(events)
    root = AuditMerkleTree(leaves).get_root()
    b = EvidenceBundle(
        created_at=_utc_now(),
        source=source,
        policy=EvidencePolicy(**{**policy.model_dump(), "issued_at": policy.issued_at or _utc_now()}),
        event_count=len(events),
        events=events,
        chain_leaves=leaves,
        merkle_root=root,
        public_key_pem=public_key_pem(private_key.public_key()),
        signature="",
    )
    b.signature = ed_sign(private_key, _signed_payload(b))
    return b


def verify_bundle(
    data: Dict[str, Any], *, expected_public_key_pem: Optional[str] = None
) -> Tuple[bool, List[str]]:
    """Offline verification of an evidence bundle dict.

    Checks, in order: schema -> chain integrity -> merkle root -> inclusion
    proofs (first/last event) -> ed25519 signature -> signer pinning.
    Returns (ok, findings).

    `expected_public_key_pem` pins the trust anchor: when given, the embedded
    signer key MUST equal it, closing the "re-sign a tampered bundle with an
    attacker keypair" hole that trusting the embedded key alone leaves open.
    """
    findings: List[str] = []
    try:
        b = EvidenceBundle(**data)
    except Exception as e:
        return False, [f"schema_invalid: {e}"]

    if b.schema_version != BUNDLE_SCHEMA:
        findings.append(f"schema_version_mismatch: {b.schema_version}")
        return False, findings

    # 1. chain integrity — recompute hash chain over stored events
    recomputed = chain_events(b.events)
    if recomputed != b.chain_leaves:
        findings.append("chain_integrity_fail: events hash-chain does not reproduce stored leaves")
        return False, findings

    # 2. merkle root commitment
    root = AuditMerkleTree(recomputed).get_root()
    if root != b.merkle_root:
        findings.append("merkle_root_mismatch")
        return False, findings

    # 3. inclusion proofs — first and last event must be inside the tree
    tree = AuditMerkleTree(recomputed)
    for idx in (0, len(recomputed) - 1):
        proof = tree.get_proof(idx)
        if not AuditMerkleTree.verify_proof(recomputed[idx], proof, b.merkle_root):
            findings.append(f"inclusion_proof_fail: leaf {idx}")
            return False, findings

    # 4. ed25519 signature over the full record
    try:
        pub = serialization.load_pem_public_key(b.public_key_pem.encode())
        if not ed_verify(pub, _signed_payload(b), b.signature):
            findings.append("signature_invalid")
            return False, findings
    except Exception as e:
        findings.append(f"signature_error: {e}")
        return False, findings

    # 5. signer pinning — the embedded key must be the expected one
    if expected_public_key_pem is not None:
        if b.public_key_pem.strip() != expected_public_key_pem.strip():
            findings.append("signer_key_mismatch: bundle signer is not the pinned key")
            return False, findings

    return True, ["verified"]
