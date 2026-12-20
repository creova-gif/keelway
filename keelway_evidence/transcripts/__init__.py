"""Transcript ingest adapters: agent-session formats -> normalized evidence events."""
from __future__ import annotations

from typing import Any, Dict, List, Tuple

from . import codex

ADAPTERS = {"codex": codex.ingest}


def ingest(kind: str, path) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    if kind not in ADAPTERS:
        raise ValueError(f"unsupported transcript format '{kind}'; have: {sorted(ADAPTERS)}")
    return ADAPTERS[kind](path)
