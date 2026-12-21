"""Audit Merkle tree & cryptographic inclusion proofs.

Lifted verbatim from core.security.merkle_audit (pure-stdlib tree logic;
the sqlalchemy-backed EnterpriseAuditExporter is intentionally not part of
the standalone evidence package).
"""
from __future__ import annotations

import hashlib
from typing import Dict, List


def _node_hash(left: str, right: str) -> str:
    """Compute parent hash of two children: sha256((left + right).encode()).hexdigest()."""
    return hashlib.sha256((left + right).encode("utf-8")).hexdigest()


class AuditMerkleTree:
    """Binary Merkle Tree built over an audit event hash sequence."""

    def __init__(self, leaves: List[str]):
        self.leaves = list(leaves)
        self.levels: List[List[str]] = []
        self._build()

    def _build(self) -> None:
        if not self.leaves:
            return
        curr = list(self.leaves)
        self.levels.append(curr)
        while len(curr) > 1:
            # If odd number of nodes at any level, duplicate the last node
            if len(curr) % 2 != 0:
                curr.append(curr[-1])
            nxt = []
            for i in range(0, len(curr), 2):
                nxt.append(_node_hash(curr[i], curr[i + 1]))
            curr = nxt
            self.levels.append(curr)

    def get_root(self) -> str:
        """Returns the root hash (empty string if 0 leaves, single leaf hash if 1 leaf)."""
        if not self.leaves:
            return ""
        if len(self.leaves) == 1:
            return self.leaves[0]
        return self.levels[-1][0]

    def get_proof(self, leaf_index: int) -> List[Dict[str, str]]:
        """
        Returns list of {"direction": "left" | "right", "hash": str} up to root.
        'direction' denotes the sibling's position relative to the current branch.
        """
        if leaf_index < 0 or leaf_index >= len(self.leaves):
            raise IndexError(f"leaf_index {leaf_index} out of range [0, {len(self.leaves)})")
        if len(self.leaves) <= 1:
            return []

        proof: List[Dict[str, str]] = []
        idx = leaf_index
        for lvl_idx in range(len(self.levels) - 1):
            curr_level = list(self.levels[lvl_idx])
            if len(curr_level) % 2 != 0:
                curr_level.append(curr_level[-1])

            if idx % 2 == 0:
                # Current node is left child, sibling is right
                sibling = curr_level[idx + 1]
                proof.append({"direction": "right", "hash": sibling})
            else:
                # Current node is right child, sibling is left
                sibling = curr_level[idx - 1]
                proof.append({"direction": "left", "hash": sibling})

            idx = idx // 2

        return proof

    @staticmethod
    def verify_proof(leaf_hash: str, proof: List[Dict[str, str]], root_hash: str) -> bool:
        """Verifies whether leaf_hash reproduces root_hash given the inclusion proof."""
        if not proof:
            return leaf_hash == root_hash

        curr = leaf_hash
        for step in proof:
            direction = step.get("direction")
            sibling = step.get("hash", "")
            if direction == "right":
                curr = _node_hash(curr, sibling)
            elif direction == "left":
                curr = _node_hash(sibling, curr)
            else:
                return False

        return curr == root_hash
