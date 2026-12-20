"""Merkle tree tests — lifted logic must behave identically to platform's."""
import hashlib

import pytest

from keelway_evidence.merkle import AuditMerkleTree, _node_hash


def _leaves(n):
    return [hashlib.sha256(f"event-{i}".encode()).hexdigest() for i in range(n)]


def test_empty_tree_root():
    assert AuditMerkleTree([]).get_root() == ""


def test_single_leaf_root_is_leaf():
    leaves = _leaves(1)
    assert AuditMerkleTree(leaves).get_root() == leaves[0]


def test_root_deterministic():
    leaves = _leaves(5)
    assert AuditMerkleTree(leaves).get_root() == AuditMerkleTree(leaves).get_root()


def test_root_changes_on_any_leaf_edit():
    leaves = _leaves(4)
    root = AuditMerkleTree(leaves).get_root()
    for i in range(4):
        tampered = list(leaves)
        tampered[i] = hashlib.sha256(b"tampered").hexdigest()
        assert AuditMerkleTree(tampered).get_root() != root


@pytest.mark.parametrize("n", [2, 3, 4, 5, 7, 8, 9, 16, 17])
def test_inclusion_proof_roundtrip(n):
    leaves = _leaves(n)
    tree = AuditMerkleTree(leaves)
    root = tree.get_root()
    for i in range(n):
        proof = tree.get_proof(i)
        assert AuditMerkleTree.verify_proof(leaves[i], proof, root)


def test_proof_fails_against_wrong_root():
    leaves = _leaves(4)
    tree = AuditMerkleTree(leaves)
    proof = tree.get_proof(1)
    bad_root = hashlib.sha256(b"other").hexdigest()
    assert not AuditMerkleTree.verify_proof(leaves[1], proof, bad_root)


def test_proof_fails_for_foreign_leaf():
    leaves = _leaves(4)
    tree = AuditMerkleTree(leaves)
    proof = tree.get_proof(1)
    foreign = hashlib.sha256(b"not-in-tree").hexdigest()
    assert not AuditMerkleTree.verify_proof(foreign, proof, tree.get_root())


def test_get_proof_out_of_range():
    tree = AuditMerkleTree(_leaves(3))
    with pytest.raises(IndexError):
        tree.get_proof(3)
