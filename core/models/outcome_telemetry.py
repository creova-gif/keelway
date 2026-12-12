"""
Keelway Outcome Telemetry — local-only execution outcome store (KEEL-MOAT-001 M2).

Records per-attempt model routing outcomes (success/failure, latency, cost,
coarse task class) so the gateway can rank providers by *observed* results
instead of static policy alone. This is the seed of the execution-intelligence
engine: every record stays on this machine (in-memory + optional local JSONL),
never leaves the host, and contains no prompt/response content — only provider,
model, task class, outcome, and resource counters.

Opt-in by design (program rule: telemetry is opt-in and local-only): the
default gateway singleton enables it only when KEELWAY_OUTCOME_TELEMETRY=1.
Persistence path: KEELWAY_OUTCOME_TELEMETRY_PATH (JSONL). Without a path the
store is in-memory only.
"""

from __future__ import annotations

import json
import os
import threading
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.api.schemas import Provider

TELEMETRY_ENV_FLAG = "KEELWAY_OUTCOME_TELEMETRY"
TELEMETRY_PATH_ENV = "KEELWAY_OUTCOME_TELEMETRY_PATH"

# A provider needs at least this many recorded attempts in a task class before
# its observed success rate is trusted enough to influence routing.
MIN_SAMPLES_FOR_ROUTING = 5
# Below this observed success rate (with enough samples) a provider is demoted
# behind healthier candidates for that task class.
DEMOTION_SUCCESS_RATE = 0.5


def telemetry_enabled_from_env() -> bool:
    return (os.environ.get(TELEMETRY_ENV_FLAG) or "").strip().lower() in {"1", "true", "yes", "on"}


def telemetry_path_from_env() -> Optional[Path]:
    raw = (os.environ.get(TELEMETRY_PATH_ENV) or "").strip()
    return Path(raw).expanduser() if raw else None


def task_class_for(request: Any) -> str:
    """Coarse, content-free task classification for outcome bucketing.

    Uses only structured request metadata (required capabilities + category
    preference) — never message content — so telemetry carries no PII.
    """
    caps = sorted(getattr(request, "required_capabilities", None) or [])
    cat = getattr(request, "category_preference", None)
    cat_val = getattr(cat, "value", cat) or "any"
    if caps:
        return f"{cat_val}:{'+'.join(caps)}"
    return f"{cat_val}:general"


@dataclass
class OutcomeRecord:
    id: str
    timestamp: str
    provider: str
    model: str
    task_class: str
    success: bool
    error_class: Optional[str]
    latency_ms: float
    cost_usd: float
    prompt_tokens: int
    completion_tokens: int

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _percentile(values: List[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    k = (len(s) - 1) * p
    f, c = int(k), min(int(k) + 1, len(s) - 1)
    if f == c:
        return round(s[f], 2)
    return round(s[f] * (c - k) + s[c] * (k - f), 2)


class OutcomeTelemetry:
    """Thread-safe, append-only local store of routing outcomes.

    Optional JSONL persistence mirrors CostLedger's pattern: records append to
    disk only when a persistence_path is configured.
    """

    def __init__(self, persistence_path: Optional[Path] = None):
        self._lock = threading.Lock()
        self._records: List[OutcomeRecord] = []
        self._counter = 0
        self.persistence_path = persistence_path
        if self.persistence_path and self.persistence_path.exists():
            self._load_from_disk()

    def _load_from_disk(self) -> None:
        path = self.persistence_path
        if path is None:
            return
        try:
            with open(path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line:
                        self._records.append(OutcomeRecord(**json.loads(line)))
            self._counter = len(self._records)
        except Exception:
            pass

    def record(
        self,
        provider: Provider | str,
        model: str,
        task_class: str,
        success: bool,
        latency_ms: float = 0.0,
        cost_usd: float = 0.0,
        error_class: Optional[str] = None,
        prompt_tokens: int = 0,
        completion_tokens: int = 0,
    ) -> OutcomeRecord:
        provider_val = provider.value if isinstance(provider, Provider) else str(provider)
        with self._lock:
            self._counter += 1
            rec = OutcomeRecord(
                id=f"kw-out-{self._counter:06d}",
                timestamp=datetime.now(timezone.utc).isoformat(),
                provider=provider_val,
                model=model or "unknown",
                task_class=task_class or "general",
                success=bool(success),
                error_class=error_class,
                latency_ms=round(latency_ms, 2),
                cost_usd=round(cost_usd, 6),
                prompt_tokens=int(prompt_tokens or 0),
                completion_tokens=int(completion_tokens or 0),
            )
            self._records.append(rec)
            if self.persistence_path:
                try:
                    self.persistence_path.parent.mkdir(parents=True, exist_ok=True)
                    with open(self.persistence_path, "a", encoding="utf-8") as f:
                        f.write(json.dumps(rec.to_dict()) + "\n")
                except Exception:
                    pass
            return rec

    def _stats_for(self, records: List[OutcomeRecord]) -> Dict[str, Any]:
        attempts = len(records)
        successes = sum(1 for r in records if r.success)
        latencies = [r.latency_ms for r in records if r.success]
        return {
            "attempts": attempts,
            "successes": successes,
            "success_rate": round(successes / attempts, 4) if attempts else None,
            "latency_p50_ms": _percentile(latencies, 0.50),
            "latency_p95_ms": _percentile(latencies, 0.95),
            "total_cost_usd": round(sum(r.cost_usd for r in records), 6),
            "last_error_class": next((r.error_class for r in reversed(records) if r.error_class), None),
        }

    def provider_stats(self, provider: Provider | str, task_class: Optional[str] = None) -> Dict[str, Any]:
        """Aggregated outcome stats for one provider, optionally scoped to a task class."""
        provider_val = provider.value if isinstance(provider, Provider) else str(provider)
        with self._lock:
            records = [
                r for r in self._records
                if r.provider == provider_val and (task_class is None or r.task_class == task_class)
            ]
        return self._stats_for(records)

    def routing_summary(self) -> Dict[str, Any]:
        """Per-provider stats across all recorded task classes (for /v1 diagnostics)."""
        with self._lock:
            providers = sorted({r.provider for r in self._records})
            return {
                p: self._stats_for([r for r in self._records if r.provider == p])
                for p in providers
            }

    def list_records(self, limit: int = 100, offset: int = 0) -> List[Dict[str, Any]]:
        with self._lock:
            return [r.to_dict() for r in self._records[offset : offset + limit]]

    def reset(self) -> None:
        with self._lock:
            self._records.clear()
            self._counter = 0
            if self.persistence_path and self.persistence_path.exists():
                try:
                    os.remove(self.persistence_path)
                except Exception:
                    pass


# Default singleton — enabled only via env flag; persistence optional via env path.
default_outcome_telemetry = (
    OutcomeTelemetry(persistence_path=telemetry_path_from_env())
    if telemetry_enabled_from_env()
    else None
)
