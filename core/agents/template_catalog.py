"""Seed template catalog for the marketplace / webapp surfaces (KEEL-COMP-001 §8).

Builds a deterministic, platform-neutral catalog of the built-in agent
templates. Every entry is a real, runnable ``keelway.agent/v1`` definition —
not a mock listing — and is screened by the marketplace pre-publish
:class:`MarketplaceSecurityScanner` before it can be surfaced.

``export_template_catalog`` materializes the catalog: each template is
compiled into a signed ``keelway.agent-bundle/v1`` archive (see
``core.agents.template_bundles``) and ``catalog.json`` records per-template
archive SHA-256 digests so downstream surfaces can verify what they serve.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

from core.agents.builder import AgentBuilder, BUILTIN_TEMPLATES
from core.agents.template_bundles import export_template_bundle
from core.platform.marketplace import MarketplaceSecurityScanner
from core.platform.signing import Ed25519ManifestSigner

TEMPLATE_CATALOG_SCHEMA = "keelway.template-catalog/v1"
CATALOG_FILENAME = "catalog.json"
DEFAULT_AUTHOR = "Sorvex Labs"


def _scan_template(template_id: str) -> Dict[str, Any]:
    """Run the marketplace pre-publish scanner over a canonical template instance."""
    spec = AgentBuilder.create_from_template(
        template_id=template_id,
        name=template_id,
        author=DEFAULT_AUTHOR,
    )
    artifacts = AgentBuilder.generate_source_artifacts(spec)
    report = MarketplaceSecurityScanner().scan_package(
        {"agent_manifest": spec.to_manifest_dict(), "files": artifacts}
    )
    return {
        "passed": report["passed"],
        "risk_grade": report["risk_grade"],
        "findings_count": report["findings_count"],
        "manifest_sha256": report["manifest_sha256"],
    }


def _catalog_entry(template_id: str) -> Dict[str, Any]:
    tpl = BUILTIN_TEMPLATES[template_id]
    permissions = tpl.get("permissions") or {}
    budget = tpl.get("budget") or {}
    return {
        "template_id": template_id,
        "name": tpl.get("name", template_id),
        "description": tpl.get("description", ""),
        "version": tpl.get("version", "0.1.0"),
        "tools": list(tpl.get("tools") or []),
        "autonomy": permissions.get("autonomy", "confirm_mutation"),
        "network": permissions.get("network", "none"),
        "max_budget_usd": budget.get("max_usd_per_run"),
        "max_steps": budget.get("max_steps"),
        "bundle_schema": "keelway.agent-bundle/v1",
        "bundle_exportable": True,
        "security": _scan_template(template_id),
    }


def build_template_catalog() -> Dict[str, Any]:
    """Return the deterministic seed catalog of built-in agent templates.

    The catalog is canonical (no timestamps): identical template definitions
    always produce an identical catalog document.
    """
    entries: List[Dict[str, Any]] = [_catalog_entry(tid) for tid in BUILTIN_TEMPLATES]
    return {
        "schema": TEMPLATE_CATALOG_SCHEMA,
        "template_count": len(entries),
        "all_security_verified": all(e["security"]["passed"] for e in entries),
        "templates": entries,
    }


def export_template_catalog(
    output_dir: Union[str, Path],
    *,
    author: str = DEFAULT_AUTHOR,
    signer: Optional[Ed25519ManifestSigner] = None,
    private_key_pem: Optional[Union[bytes, str]] = None,
    key_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Export every built-in template as a signed bundle plus ``catalog.json``.

    Each archive lands at ``<output_dir>/<template_id>.tar.gz`` and the
    catalog records its SHA-256 so marketplace/webapp surfaces can pin and
    verify the exact artifact they distribute. Fails closed when no signing
    key is configured (portable bundles are always signed).
    """
    out = Path(output_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)

    catalog = build_template_catalog()
    for entry in catalog["templates"]:
        template_id = entry["template_id"]
        archive = out / f"{template_id}.tar.gz"
        bundle = export_template_bundle(
            template_id,
            agent_name=template_id,
            author=author,
            output_path=archive,
            signer=signer,
            private_key_pem=private_key_pem,
            key_id=key_id,
        )
        archive_bytes = archive.read_bytes()
        entry["bundle"] = {
            "archive": archive.name,
            "archive_sha256": hashlib.sha256(archive_bytes).hexdigest(),
            "bundle_name": bundle.get("bundle_name"),
            "signer_key_id": bundle.get("signer_key_id"),
            "signed": bool(bundle.get("ed25519_signature")),
        }

    catalog_path = out / CATALOG_FILENAME
    catalog_path.write_text(
        json.dumps(catalog, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    catalog["catalog_path"] = str(catalog_path)
    return catalog
