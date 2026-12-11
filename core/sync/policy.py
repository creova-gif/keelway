"""KEEL-COMP-001 WS-J — per-entity sync policy + credential exclusion.

`SovereignSyncEngine` moves opaque records between machines; this module
decides *which* entity classes may move at all, who owns truth for each,
and which payload shapes must never leave the machine. The posture is
fail-closed: an entity type with no declared policy does not sync, and
any payload containing a credential-shaped secret is refused at the
journal write path (and skipped on import from a misbehaving peer).

Credential detection composes `DLPScanner` (provider keys, bearers,
private keys, connection strings, generic secret assignments) plus the
house token formats (`kw_live_`, `wst_`, `keelway_`) that DLP doesn't
know about.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List

from core.security.firewall import DLPScanner

# House credential formats the generic DLP patterns miss.
_HOUSE_CREDENTIAL_PATTERNS = (
    ("SCOPED_API_KEY", re.compile(r"kw_live_[a-zA-Z0-9_\-]{8,}")),
    ("STREAM_TICKET", re.compile(r"wst_[a-f0-9]{20,}")),
    ("LAUNCH_TOKEN", re.compile(r"keelway_[a-zA-Z0-9_\-]{8,}")),
)

# Entity classes that carry credentials or session authority — never
# synced under any flag, per WS-J "never sync credentials
# indiscriminately".
CREDENTIAL_ENTITY_TYPES = frozenset(
    {"credential", "api_key", "session", "vault_secret", "device_credential", "scoped_key"}
)

SOURCE_OF_TRUTH_VALUES = ("local", "remote", "shared", "none")


class SyncPolicyError(PermissionError):
    """Raised when a sync operation violates the entity policy registry."""


@dataclass(frozen=True)
class SyncEntityPolicy:
    """Declared sync contract for one entity class."""

    entity_type: str
    syncable: bool
    source_of_truth: str
    requires_encryption: bool = True
    credential_scan: bool = True
    notes: str = ""

    def __post_init__(self) -> None:
        if self.source_of_truth not in SOURCE_OF_TRUTH_VALUES:
            raise ValueError(f"Invalid source_of_truth '{self.source_of_truth}'.")


_DENY_ALL = SyncEntityPolicy(
    entity_type="<undeclared>",
    syncable=False,
    source_of_truth="none",
    notes="Fail-closed default: undeclared entity types never sync.",
)

DEFAULT_ENTITY_POLICIES: Dict[str, SyncEntityPolicy] = {
    "task_state": SyncEntityPolicy(
        entity_type="task_state",
        syncable=True,
        source_of_truth="shared",
        notes="Concurrent edits resolved by Lamport + machine-id total order.",
    ),
    "flight_tape": SyncEntityPolicy(
        entity_type="flight_tape",
        syncable=True,
        source_of_truth="local",
        notes="Tapes are evidence: the producing machine owns truth; peers receive replicas.",
    ),
    "approval_decision": SyncEntityPolicy(
        entity_type="approval_decision",
        syncable=True,
        source_of_truth="shared",
        notes="Approval outcomes replicate; the nonce/grant material itself does not.",
    ),
    "workspace_meta": SyncEntityPolicy(
        entity_type="workspace_meta",
        syncable=True,
        source_of_truth="shared",
        notes="Workspace labels/layout metadata; no secrets by contract.",
    ),
    # Credential-bearing classes: declared explicitly as never-sync so
    # they are governed decisions, not omissions.
    **{
        t: SyncEntityPolicy(
            entity_type=t,
            syncable=False,
            source_of_truth="none",
            notes="Credential-bearing entity: never leaves the machine.",
        )
        for t in sorted(CREDENTIAL_ENTITY_TYPES)
    },
}


def scan_payload_for_credentials(payload: Any) -> List[str]:
    """Return credential findings in a payload; empty list means clean.

    Serializes the payload canonically, then applies DLPScanner's
    provider/bearer/private-key patterns plus the house token formats.
    """
    text = json.dumps(payload, sort_keys=True, default=str)
    _, findings = DLPScanner.redact(text)
    for name, pattern in _HOUSE_CREDENTIAL_PATTERNS:
        matches = pattern.findall(text)
        if matches:
            findings.append(f"Detected {name} ({len(matches)} occurrences)")
    return findings


@dataclass
class SyncPolicyRegistry:
    """Fail-closed registry of per-entity sync contracts."""

    policies: Dict[str, SyncEntityPolicy] = field(
        default_factory=lambda: dict(DEFAULT_ENTITY_POLICIES)
    )

    def policy_for(self, entity_type: str) -> SyncEntityPolicy:
        return self.policies.get(entity_type, _DENY_ALL)

    def is_syncable(self, entity_type: str) -> bool:
        return self.policy_for(entity_type).syncable

    def assert_record_allowed(
        self, entity_type: str, payload: Dict[str, Any]
    ) -> None:
        """Fail closed on unsyncable types and credential-bearing payloads."""
        policy = self.policy_for(entity_type)
        if not policy.syncable:
            raise SyncPolicyError(
                f"Entity type '{entity_type}' is not syncable"
                + (f" ({policy.notes})" if policy.notes else ".")
            )
        if policy.credential_scan:
            findings = scan_payload_for_credentials(payload)
            if findings:
                raise SyncPolicyError(
                    f"Payload for '{entity_type}' contains credential material: "
                    + "; ".join(findings)
                )

    def inbound_record_allowed(self, entity_type: str, payload: Dict[str, Any]) -> bool:
        """Advisory check for imported records — never raises."""
        if not self.is_syncable(entity_type):
            return False
        return not scan_payload_for_credentials(payload)
