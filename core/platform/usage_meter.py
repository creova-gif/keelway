"""Per-execution usage metering for compute providers (KEEL-COMP-001 WS-C).

Honest, best-effort accounting — not billing-grade telemetry:

- ``usage_begin``/``usage_end`` measure a command's wall time and child-process
  CPU via ``resource.getrusage(RUSAGE_CHILDREN)`` deltas. ``ru_maxrss`` is the
  *largest* child's peak RSS (cumulative-max semantics), reported as
  ``peak_child_rss_bytes`` — never presented as per-process memory.
- ``docker_env_stats`` takes an instantaneous ``docker stats --no-stream``
  snapshot of a runner container at exec end (CPU% + memory).
- ``record_exec_usage`` appends one JSON line per exec to
  ``.keelway/usage/exec-usage.jsonl`` (atomic-ish append, fail-safe).
- ``usage_summary`` aggregates the log for ``GET /v1/platform/compute/usage``.

All functions degrade silently — metering must never break execution.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.config import legacy_aware

USAGE_DIR = legacy_aware(Path(".keelway/usage"), Path(".kora/usage"))
USAGE_LOG = USAGE_DIR / "exec-usage.jsonl"

_MEM_RE = re.compile(r"^\s*([0-9.]+)\s*([KMGT]?i?B|B)?\s*$", re.IGNORECASE)
_MEM_UNITS = {
    "b": 1, "kib": 1024, "mib": 1024**2, "gib": 1024**3, "tib": 1024**4,
    "kb": 1000, "k": 1000, "mb": 1000**2, "m": 1000**2,
    "gb": 1000**3, "g": 1000**3,
}


def _children_usage() -> Dict[str, float]:
    import resource
    r = resource.getrusage(resource.RUSAGE_CHILDREN)
    # ru_maxrss is bytes on Linux, KiB on macOS.
    scale = 1 if os.uname().sysname == "Linux" else 1024
    return {
        "cpu_user_s": float(r.ru_utime),
        "cpu_sys_s": float(r.ru_stime),
        "peak_child_rss_bytes": int(r.ru_maxrss) * scale,
    }


def usage_begin() -> Dict[str, float]:
    """Snapshot child-process usage before an execution."""
    snap = _children_usage()
    snap["monotonic"] = time.monotonic()
    return snap


def usage_end(begin: Dict[str, float]) -> Dict[str, Any]:
    """Delta usage since ``usage_begin``. CPU is summed user+sys child time."""
    after = _children_usage()
    cpu_user_ms = max(0.0, (after["cpu_user_s"] - begin["cpu_user_s"]) * 1000.0)
    cpu_sys_ms = max(0.0, (after["cpu_sys_s"] - begin["cpu_sys_s"]) * 1000.0)
    return {
        "wall_ms": round((time.monotonic() - begin["monotonic"]) * 1000.0, 2),
        "cpu_user_ms": round(cpu_user_ms, 2),
        "cpu_sys_ms": round(cpu_sys_ms, 2),
        "cpu_ms": round(cpu_user_ms + cpu_sys_ms, 2),
        "peak_child_rss_bytes": after["peak_child_rss_bytes"],
        "meter": "rusage_children",
    }


def _parse_mem_bytes(text: str) -> Optional[int]:
    m = _MEM_RE.match(text or "")
    if not m:
        return None
    value = float(m.group(1))
    unit = (m.group(2) or "B").lower()
    return int(value * _MEM_UNITS.get(unit, 1))


def docker_env_stats(container: str) -> Optional[Dict[str, Any]]:
    """Instantaneous docker stats snapshot for a runner container.

    Returns ``{"cpu_percent", "memory_used_bytes", "memory_limit_bytes",
    "meter": "docker_stats"}`` or None when docker/stats is unavailable.
    """
    try:
        res = subprocess.run(
            ["docker", "stats", "--no-stream", "--format",
             "{{.CPUPerc}}|{{.MemUsage}}", container],
            capture_output=True, text=True, timeout=10,
        )
        if res.returncode != 0 or "|" not in (res.stdout or ""):
            return None
        cpu_str, mem_str = res.stdout.strip().split("|", 1)
        parts = mem_str.split("/", 1)
        used = _parse_mem_bytes(parts[0])
        limit = _parse_mem_bytes(parts[1]) if len(parts) > 1 else None
        try:
            cpu_pct = float(cpu_str.strip().rstrip("%"))
        except ValueError:
            cpu_pct = None
        if cpu_pct is None and used is None:
            return None
        return {
            "cpu_percent": cpu_pct,
            "memory_used_bytes": used,
            "memory_limit_bytes": limit,
            "meter": "docker_stats",
        }
    except Exception:
        return None


def record_exec_usage(provider_id: str, ref_id: str, usage: Optional[Dict[str, Any]]) -> None:
    """Append one usage sample to the exec-usage JSONL log. Fail-safe."""
    if not usage:
        return
    try:
        USAGE_DIR.mkdir(parents=True, exist_ok=True)
        record = {
            "ts": time.time(),
            "provider": provider_id,
            "ref": str(ref_id)[:120],
            "usage": usage,
        }
        with USAGE_LOG.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, default=str) + "\n")
    except Exception:
        pass


def usage_summary(limit: int = 10000) -> Dict[str, Any]:
    """Aggregate recorded exec-usage samples for the compute usage endpoint."""
    per_provider: Dict[str, Dict[str, Any]] = {}
    total = 0
    if USAGE_LOG.exists():
        try:
            lines = USAGE_LOG.read_text(encoding="utf-8").splitlines()[-limit:]
        except Exception:
            lines = []
        for line in lines:
            try:
                rec = json.loads(line)
            except Exception:
                continue
            total += 1
            prov = str(rec.get("provider") or "unknown")
            bucket = per_provider.setdefault(prov, {
                "execs": 0, "cpu_ms": 0.0, "wall_ms": 0.0,
                "meters": set(),
            })
            usage = rec.get("usage") or {}
            bucket["execs"] += 1
            bucket["cpu_ms"] += float(usage.get("cpu_ms") or 0.0)
            bucket["wall_ms"] += float(usage.get("wall_ms") or usage.get("duration_ms") or 0.0)
            if usage.get("meter"):
                bucket["meters"].add(str(usage["meter"]))
    return {
        "schema": "keelway.compute-usage/v1",
        "log": str(USAGE_LOG),
        "total_samples": total,
        "providers": {
            k: {**v, "meters": sorted(v["meters"]),
                "cpu_ms": round(v["cpu_ms"], 2), "wall_ms": round(v["wall_ms"], 2)}
            for k, v in sorted(per_provider.items())
        },
    }
