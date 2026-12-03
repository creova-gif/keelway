"""Marketplace listing payloads for built-in agent templates (KEEL-COMP-001 §8).

Kept separate from ``template_bundles`` deliberately: this module must stay
importable while ``core.platform.marketplace`` is still initializing (the
registry seeds template listings during construction), so it may only depend
on ``core.agents.builder`` — never on ``core.platform.*`` at module level.
"""

from __future__ import annotations

from typing import Any, Dict, List

from core.agents.builder import BUILTIN_TEMPLATES, AgentBuilder


def template_marketplace_payloads() -> List[Dict[str, Any]]:
    """Build ``keelway.package/v1`` publish payloads for every built-in template.

    Each payload references the portable bundle format so marketplace
    listings point at real, verifiable artifacts rather than mock entries.
    ``PackageKind`` is imported lazily to avoid a module cycle
    (``core.platform.marketplace`` imports this module for seeding).
    """
    from core.platform.marketplace import PackageKind  # circular: marketplace -> this module

    payloads = []
    for tpl in AgentBuilder.list_templates():
        tpl_def = BUILTIN_TEMPLATES[tpl["id"]]
        perms = tpl_def.get("permissions") or {}
        payloads.append(
            {
                "id": f"keelway-template-{tpl['id']}",
                "name": f"{tpl['name']} (Agent Template)",
                "kind": PackageKind.AI_AGENT.value,
                "version": str(tpl_def.get("version", "0.1.0")),
                "publisher": "Sorvex Labs",
                "publisher_tier": "first_party",
                "pricing_model": "free",
                "price_usd": 0.0,
                "description": tpl["description"],
                "permissions": {
                    "read_paths": list(perms.get("read_paths") or []),
                    "write_paths": list(perms.get("write_paths") or []),
                    "network": perms.get("network", "none"),
                    "requires_p10_approval": perms.get("autonomy") in {"confirm_all", "confirm_mutation"},
                },
                "template_ref": {
                    "template_id": tpl["id"],
                    "bundle_schema": "keelway.agent-bundle/v1",
                    "catalog_schema": "keelway.template-catalog/v1",
                    "export_endpoint": "/v1/agent/builder/templates/export",
                },
            }
        )
    return payloads
