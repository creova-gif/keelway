"""KEEL-COMP-001 WS-I — local<->cloud connectivity capability spec.

Emits a deterministic ``keelway.connectivity-spec/v1`` document scoring
Keelway's pairing surface against committed code: opt-in outbound
pairing, device registration, revocable credentials, scoped remote
authorization, audit, no inbound firewall requirements, local-only
independence, and the cloud counterpart handshake.

Honesty contract: ``supported`` requires a committed, working mechanism;
``partial`` means a real but incomplete path; ``unsupported`` means no
code implements it. The cloud counterpart (WS-H) does not exist yet and
is scored as such rather than implied.
"""

from __future__ import annotations

from typing import Any, Dict, List

CONNECTIVITY_SPEC_SCHEMA = "keelway.connectivity-spec/v1"

CONNECTIVITY_CAPABILITIES = (
    "opt_in_outbound_pairing",
    "device_registration",
    "revocable_credentials",
    "scoped_remote_authorization",
    "audit",
    "no_inbound_requirements",
    "local_only_independence",
    "cloud_counterpart_handshake",
)

_STATUSES = ("supported", "partial", "unsupported")

_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "opt_in_outbound_pairing": {
        "status": "supported",
        "substrate": "explicit_device_registration",
        "evidence": "POST /v1/governance/devices — pairing exists only after an operator registers a device; nothing connects outbound at startup",
        "notes": "Pairing is an explicit operator act with a one-time credential reveal, never an ambient phone-home.",
    },
    "device_registration": {
        "status": "supported",
        "substrate": "paired_devices_registry",
        "evidence": "core/security/device_registry.py:DeviceRegistry persists DeviceRecord (id, name, endpoint, fingerprint, scopes, key binding, status) at .keelway/paired_devices.json",
        "notes": "Registration binds remote metadata to a scoped-key identity; raw secrets are never persisted by the registry.",
    },
    "revocable_credentials": {
        "status": "supported",
        "substrate": "scoped_key_revocation",
        "evidence": "DELETE /v1/governance/devices/{id} → DeviceRegistry.revoke → ScopedAPIKeyManager.revoke_key — the kw_live_... credential fails closed on next use",
        "notes": "Revocation is immediate and lands on the audit chain (device.revoke + key.revoke).",
    },
    "scoped_remote_authorization": {
        "status": "supported",
        "substrate": "unified_engine_key_scopes",
        "evidence": "POST /v1/governance/devices/{id}/authorize runs UnifiedPolicyEngine.authorize with the device's scopes as key_scopes — per-action decisions for remote callers",
        "notes": "Device scopes are enforcement inputs evaluated by the same engine as human-scoped keys (WS-M composition).",
    },
    "audit": {
        "status": "supported",
        "substrate": "hash_chained_device_events",
        "evidence": "device.register / device.revoke / key.issue / key.revoke / policy.authorize.* all append to the shared HashChainedGovernanceAuditLog",
        "notes": "Every pairing lifecycle event is tamper-evident on the same chain as governance decisions.",
    },
    "no_inbound_requirements": {
        "status": "supported",
        "substrate": "outbound_only_records",
        "evidence": "DeviceRegistry opens no sockets or listeners; pairing is a local record + credential mint. Any remote redemption is the counterpart's inbound call to this API or an outbound poll it initiates",
        "notes": "No inbound firewall rule, port mapping, or relay is required for the pairing lifecycle itself.",
    },
    "local_only_independence": {
        "status": "supported",
        "substrate": "zero_pairing_default",
        "evidence": "paired_devices.json absent by default; every local endpoint functions with zero devices; airgap mode independently blocks provider egress",
        "notes": "Local-first posture: cloud connectivity is strictly additive.",
    },
    "cloud_counterpart_handshake": {
        "status": "unsupported",
        "substrate": "none",
        "evidence": "No KeelwayCloud redeem/verify endpoint exists — that is WS-H scope",
        "notes": "The local side emits a complete registration payload (device id, scopes, one-time credential) but no cloud service consumes it yet. Scored unsupported rather than implied; the protocol surface is designed to be redeemed by WS-H when it lands.",
    },
}


def connectivity_spec() -> Dict[str, Any]:
    """Emit the connectivity capability spec document."""
    capabilities: List[Dict[str, Any]] = []
    for name in CONNECTIVITY_CAPABILITIES:
        entry = _CAPABILITY_MAP[name]
        capabilities.append({
            "capability": name,
            "status": entry["status"],
            "substrate": entry["substrate"],
            "evidence": entry["evidence"],
            "notes": entry["notes"],
        })
    statuses = [c["status"] for c in capabilities]
    return {
        "schema": CONNECTIVITY_SPEC_SCHEMA,
        "capabilities": capabilities,
        "summary": {
            "supported": statuses.count("supported"),
            "partial": statuses.count("partial"),
            "unsupported": statuses.count("unsupported"),
            "total": len(capabilities),
        },
    }


def spec_statuses() -> List[str]:
    return list(_STATUSES)
