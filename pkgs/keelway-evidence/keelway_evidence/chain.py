"""Hash-chained evidence events — the append-only spine of a run record.

Each event commits to the previous event's hash (audit-chain semantics):
modifying, deleting, or reordering any event invalidates the chain and every
hash after that point.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any, Dict, List

GENESIS = "GENESIS"


def chain_events(events: List[Dict[str, Any]]) -> List[str]:
    """Return the leaf hashes for a hash-chained event sequence."""
    leaves, prev = [], GENESIS
    for ev in events:
        h = hashlib.sha256((prev + json.dumps(ev, sort_keys=True)).encode()).hexdigest()
        leaves.append(h)
        prev = h
    return leaves


def verify_chain(events: List[Dict[str, Any]], expected_leaves: List[str]) -> bool:
    """Recompute the chain over `events` and compare to stored leaf hashes."""
    return chain_events(events) == list(expected_leaves)
