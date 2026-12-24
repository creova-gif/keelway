"""P4 console evidence verification — thin adapter over the authoritative verifier.

The console NEVER re-implements bundle verification (founder requirement: no
duplicate verification engine). These routes delegate every verdict to
`pkgs/keelway-evidence/keelway_evidence/bundle.py::verify_bundle` — the same
offline ladder (schema -> chain -> merkle -> inclusion -> ed25519 signature ->
signer pinning) that the `keelway-verify` CLI and `serve.py` run.

Trust model mirrors `keelway_evidence.serve`: org signer keys are pinned
server-side from `KEELWAY_EVIDENCE_KEYS_DIR` (`<org_id>.pub` PEM files,
re-read per request so operators can rotate keys without a restart). Callers
never supply the expected key — that would reopen the self-certification hole
signer pinning exists to close.

This is deliberately a separate path from the runtime `POST /v1/evidence/verify`
(EvidenceRoom capsule integrity check — different artifact, different contract;
see docs/design/p4/ACTION_ENDPOINT_CONTRACT.md F-1/F-2).

When `keelway_evidence` is not importable the endpoints stay up but report
verdict-shaped unavailability (`verifier_unavailable`) rather than fabricating
verdicts — the console distinguishes reachability from verdict.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from core.security.auth import Principal, record_audit, require
from core.security.rbac import Permission

# The keelway-evidence package lives in the repo under pkgs/ but is not a
# declared core dependency (zero-dependency posture). Resolve it once, at
# module top — no inline function-body imports (repo rule).
try:
    from keelway_evidence.bundle import verify_bundle
except ImportError:
    _pkg_dir = Path(__file__).resolve().parents[2] / "pkgs" / "keelway-evidence"
    if _pkg_dir.is_dir() and str(_pkg_dir) not in sys.path:
        sys.path.append(str(_pkg_dir))
    try:
        from keelway_evidence.bundle import verify_bundle
    except ImportError:
        verify_bundle = None  # type: ignore[assignment]

EVIDENCE_KEYS_DIR_ENV = "KEELWAY_EVIDENCE_KEYS_DIR"

router = APIRouter(tags=["Console Evidence"])


def _load_pinned_org_keys() -> Dict[str, str]:
    """Map org_id -> pinned public key PEM from `<keys_dir>/<org_id>.pub`.

    Mirrors `keelway_evidence.serve.load_org_keys`. Read at request time (not
    import time) so tests and operators can set `KEELWAY_EVIDENCE_KEYS_DIR`
    without a process restart.
    """
    keys_dir = os.environ.get(EVIDENCE_KEYS_DIR_ENV)
    if not keys_dir:
        return {}
    root = Path(keys_dir)
    if not root.is_dir():
        return {}
    keys: Dict[str, str] = {}
    for pub in sorted(root.glob("*.pub")):
        keys[pub.stem] = pub.read_text()
    return keys


class EvidenceVerifyRequest(BaseModel):
    """POST body — `bundle` is `Any` so a non-dict payload still reaches the
    verdict path (`untrusted_org_id`) instead of a bare 422."""
    bundle: Any = None


class EvidenceVerifyResponse(BaseModel):
    ok: bool
    findings: List[str]
    schema_version: Optional[str] = None
    org_id: Optional[str] = None
    bundle_id: Optional[str] = None
    merkle_root: Optional[str] = None
    event_count: Optional[int] = None


class EvidenceStatusResponse(BaseModel):
    verifier_available: bool
    trust_configured: bool
    pinned_orgs: List[str]


@router.get("/v1/console/evidence/status", response_model=EvidenceStatusResponse)
async def evidence_verifier_status(
    _: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS)),
) -> EvidenceStatusResponse:
    """Report verification-surface availability and signer-trust configuration.

    Honest capability probe: `verifier_available=false` means the
    keelway-evidence package could not be imported — bundles can only be shown
    as `recorded`, never `verified`. `trust_configured=false` means no org
    signer keys are pinned, so every bundle verdicts `signer_trust_unconfigured`.
    """
    pinned = _load_pinned_org_keys()
    return EvidenceStatusResponse(
        verifier_available=verify_bundle is not None,
        trust_configured=bool(pinned),
        pinned_orgs=sorted(pinned),
    )


@router.post("/v1/console/evidence/verify", response_model=EvidenceVerifyResponse)
async def verify_evidence_bundle(
    request: EvidenceVerifyRequest,
    principal: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS)),
) -> EvidenceVerifyResponse:
    """Verify one `keelway-evidence/v0` bundle through the authoritative ladder.

    Always HTTP 200 with a verdict-shaped body: transport errors are HTTP, but
    verification outcomes (including an unavailable verifier) are data —
    `{"ok": false, "findings": [...]}` — so the console can render the ladder
    honestly instead of collapsing reachability into a verdict.
    """
    data = request.bundle
    org = (data.get("policy") or {}).get("org_id") if isinstance(data, dict) else None

    def respond(ok: bool, findings: List[str]) -> EvidenceVerifyResponse:
        return EvidenceVerifyResponse(
            ok=ok,
            findings=findings,
            schema_version=data.get("schema_version") if isinstance(data, dict) else None,
            org_id=org,
            bundle_id=(data.get("policy") or {}).get("bundle_id") if isinstance(data, dict) else None,
            merkle_root=data.get("merkle_root") if isinstance(data, dict) else None,
            event_count=data.get("event_count") if isinstance(data, dict) else None,
        )

    if verify_bundle is None:
        ok, findings = False, ["verifier_unavailable: keelway-evidence package not importable"]
    else:
        pinned_keys = _load_pinned_org_keys()
        if not pinned_keys:
            ok, findings = False, [
                f"signer_trust_unconfigured: {EVIDENCE_KEYS_DIR_ENV} not set or contains no .pub keys"
            ]
        else:
            pinned = pinned_keys.get(org) if org else None
            if pinned is None:
                ok, findings = False, [f"untrusted_org_id: {org or 'missing'} (not pinned server-side)"]
            else:
                ok, findings = verify_bundle(data, expected_public_key_pem=pinned)

    await record_audit(
        principal,
        "evidence_bundle_verify",
        f"ok={ok} org={org or 'missing'} findings={len(findings)}",
        ok,
    )
    return respond(ok, findings)
