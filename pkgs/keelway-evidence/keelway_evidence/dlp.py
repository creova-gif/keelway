"""Deterministic pre-storage secret redaction for evidence payloads.

Patterns lifted verbatim from core.platform.flight_tape (`_DLP_SCRUB_PATTERNS`,
`_SENSITIVE_DICT_KEYS`, `scrub_flight_text`, `_scrub_obj`, `scrub_flight_state`)
and core.platform.shadow_distillation (`_EXTRA_DLP_PATTERNS`,
`LocalDLPSanitizer`) — behavior identical, platform deps removed.
"""
from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Pattern, Tuple

_SENSITIVE_DICT_KEYS = frozenset(
    {"password", "passwd", "api_key", "apikey", "secret", "client_secret", "access_token", "auth_token", "private_key"}
)
_DLP_SCRUB_PATTERNS: Tuple[Tuple[Pattern[str], str], ...] = (
    (re.compile(r"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----(?:[\s\S]*?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|[^\r\n]*)"), "[REDACTED_SECRET]"),
    (re.compile(r"(?i)(?:postgres|postgresql|mysql|mongodb|redis)://[^:\s/]+:[^@\s/]+@"), "[REDACTED_SECRET]@"),
    (re.compile(r"\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{10,}"), "[REDACTED_SECRET]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9_]{12,}"), "[REDACTED_SECRET]"),
    (re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"), "[REDACTED_SECRET]"),
    (re.compile(r"\bBearer\s+(?!\[REDACTED_SECRET\])[A-Za-z0-9._\-~+/]{12,}=*"), "Bearer [REDACTED_SECRET]"),
    (re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}"), "[REDACTED_SECRET]"),
    (
        re.compile(
            r"(?i)\b(password|passwd|api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|auth[_-]?token)"
            r"\s*([:=])\s*(['\"]?)(?!\[REDACTED_SECRET\])[^\s'\",;}{)(\]\[]{6,}\3"
        ),
        r"\1\2[REDACTED_SECRET]",
    ),
)

_EXTRA_DLP_PATTERNS: Tuple[Tuple[Pattern[str], str], ...] = (
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----(?:[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----|[^\r\n]*)"), "[REDACTED_SECRET]"),
    (re.compile(r"(?i)(?:-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|\bBEGIN [A-Z0-9 ]*PRIVATE KEY\b)"), "[REDACTED_SECRET]"),
    (re.compile(r"\bsk-live-[A-Za-z0-9_-]+"), "[REDACTED_SECRET]"),
    (re.compile(r"\bsk-(?:ant-|proj-|test-)?[A-Za-z0-9_-]{4,}"), "[REDACTED_SECRET]"),
    (re.compile(r"\bghp_[A-Za-z0-9]+"), "[REDACTED_SECRET]"),
    (re.compile(r"\bgh[ousr]_[A-Za-z0-9_-]{4,}"), "[REDACTED_SECRET]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_SECRET]"),
    (re.compile(r"\b(?:AKIA|ASIA)[A-Za-z0-9_-]{6,}"), "[REDACTED_SECRET]"),
    (re.compile(r"\bBearer\s+(?!\[REDACTED_SECRET\])[A-Za-z0-9._\-~+/]{6,}=*"), "Bearer [REDACTED_SECRET]"),
)


def scrub_text(text: str) -> Tuple[str, int]:
    """Scrub secret patterns into `[REDACTED_SECRET]` and return `(scrubbed_text, redaction_count)`."""
    current = str(text or "")
    if not current:
        return "", 0
    total = 0
    for pattern, replacement in _DLP_SCRUB_PATTERNS:
        current, count = pattern.subn(replacement, current)
        total += count
    return current, total


def _scrub_obj(value: Any) -> Tuple[Any, int]:
    if isinstance(value, str):
        return scrub_text(value)
    if isinstance(value, dict):
        out_dict: Dict[str, Any] = {}
        count = 0
        for raw_k, raw_v in value.items():
            clean_k, k_cnt = scrub_text(str(raw_k))
            count += k_cnt
            if clean_k.strip().lower() in _SENSITIVE_DICT_KEYS and isinstance(raw_v, str) and raw_v.strip():
                v_scrubbed, v_cnt = scrub_text(raw_v)
                out_dict[clean_k] = "[REDACTED_SECRET]" if (v_cnt == 0 and v_scrubbed != "[REDACTED_SECRET]") else v_scrubbed
                count += 1 if (v_cnt == 0 and v_scrubbed != "[REDACTED_SECRET]") else v_cnt
            else:
                v_clean, v_cnt = _scrub_obj(raw_v)
                out_dict[clean_k], count = v_clean, count + v_cnt
        return out_dict, count
    if isinstance(value, (list, tuple)):
        out_list: List[Any] = []
        count = 0
        for item in value:
            c_item, c_cnt = _scrub_obj(item)
            out_list.append(c_item)
            count += c_cnt
        return out_list, count
    return value, 0


class LocalDLPSanitizer:
    """Deterministic pre-storage secret redactor (flight-tape patterns + extra strictness)."""

    @staticmethod
    def scrub(text: str) -> Tuple[str, int]:
        current, total = scrub_text(str(text or ""))
        if not current:
            return "", 0
        for pattern, replacement in _EXTRA_DLP_PATTERNS:
            current, count = pattern.subn(replacement, current)
            total += count
        return current, total


def scrub_state(raw_state: Any) -> Tuple[Dict[str, Any], str, int]:
    """Normalize and scrub a state dict, returning `(state_dict, canonical_json, redactions)`."""
    if raw_state is None:
        base: Dict[str, Any] = {}
    elif isinstance(raw_state, dict):
        base = dict(raw_state)
    elif isinstance(raw_state, str):
        stripped = raw_state.strip()
        try:
            parsed = json.loads(stripped) if stripped else {}
            base = parsed if isinstance(parsed, dict) else {"value": parsed}
        except json.JSONDecodeError:
            base = {"raw_state": stripped}
    else:
        base = {"value": raw_state}
    scrubbed_dict, count = _scrub_obj(base)
    return scrubbed_dict, json.dumps(scrubbed_dict, sort_keys=True, separators=(",", ":"), ensure_ascii=False), count
