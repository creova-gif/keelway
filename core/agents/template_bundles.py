"""
Export built-in agent templates as portable signed spec bundles.

Bridges the local template catalog (`AgentBuilder.BUILTIN_TEMPLATES`, surfaced
at ``GET /v1/agent/builder/templates`` and in the dev app) with the portable
``keelway.agent-bundle/v1`` format (``core.agents.spec_bundle``) so templates
can be shared to the marketplace and other Keelway surfaces as real,
verifiable packages — not mock listings.
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any, Dict, Optional, Union

from core.agents.builder import AgentBuilder
from core.agents.spec_bundle import SpecBundleError, export_spec_bundle, import_spec_bundle
from core.platform.signing import (
    Ed25519ManifestSigner,
    FirstPartySigningKeyUnavailable,
    SORVEX_FIRST_PARTY_KEY_ID,
    get_sorvex_first_party_keypair,
    manifest_signer,
)


def list_exportable_templates() -> list:
    """Built-in templates annotated with portable-bundle exportability."""
    return [
        {**tpl, "bundle_exportable": True, "bundle_schema": "keelway.agent-bundle/v1"}
        for tpl in AgentBuilder.list_templates()
    ]


def export_template_bundle(
    template_id: str,
    agent_name: str,
    author: str,
    output_path: Optional[Union[str, Path]] = None,
    *,
    overrides: Optional[Dict[str, Any]] = None,
    signer: Optional[Ed25519ManifestSigner] = None,
    private_key_pem: Optional[Union[bytes, str]] = None,
    key_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Compile a built-in template into a signed portable spec bundle.

    Signing defaults to the configured first-party key; when no signing key
    is configured this raises :class:`SpecBundleError` rather than emitting an
    unsigned bundle (portable bundles are always signed).
    """
    spec = AgentBuilder.create_from_template(
        template_id=template_id,
        name=agent_name,
        author=author,
        overrides=overrides,
    )
    manifest_dict = spec.to_manifest_dict()
    files = AgentBuilder.generate_source_artifacts(spec)

    active_signer = signer or manifest_signer
    resolved_first_party = False
    if private_key_pem is None:
        try:
            resolved_pem, _resolved_pub = get_sorvex_first_party_keypair()
        except FirstPartySigningKeyUnavailable as exc:
            raise SpecBundleError(
                "Template bundle export requires a configured first-party "
                "signing key (KEELWAY_MANIFEST_SIGNING_KEY / _SEED / "
                "KEELWAY_MANIFEST_KEY_FILE, or KEELWAY_DEV_INSECURE_KEY=1 "
                "for local development)."
            ) from exc
        private_key_pem = resolved_pem
        resolved_first_party = True
    active_key_id = key_id or (SORVEX_FIRST_PARTY_KEY_ID if resolved_first_party else None)
    if not active_key_id:
        raise SpecBundleError(
            "key_id is required when exporting with a custom signing key."
        )

    return export_spec_bundle(
        manifest_dict,
        files=files,
        output_path=output_path,
        signer=active_signer,
        private_key_pem=private_key_pem,
        key_id=active_key_id,
    )


def install_template_agent(
    template_id: str,
    dest_dir: Union[str, Path],
    *,
    agent_name: Optional[str] = None,
    author: str = "Sorvex Labs",
    overrides: Optional[Dict[str, Any]] = None,
    signer: Optional[Ed25519ManifestSigner] = None,
    private_key_pem: Optional[Union[bytes, str]] = None,
    key_id: Optional[str] = None,
    import_signer: Optional[Ed25519ManifestSigner] = None,
) -> Dict[str, Any]:
    """Export a built-in template as a signed bundle and verify-import it.

    One-motion marketplace install: the bundle is exported to a temporary
    archive, then ``import_spec_bundle`` re-verifies the Ed25519 signature,
    spec digest, and per-file SHA-256 digests before writing anything into
    ``dest_dir``. ``import_signer`` defaults to the platform manifest signer
    (first-party trust set); pass a matching signer when exporting with a
    custom key.
    """
    spec_name = agent_name or template_id
    with tempfile.TemporaryDirectory(prefix="keelway-tpl-bundle-") as td:
        archive = Path(td) / f"{template_id}.tar.gz"
        export_template_bundle(
            template_id,
            agent_name=spec_name,
            author=author,
            output_path=archive,
            overrides=overrides,
            signer=signer,
            private_key_pem=private_key_pem,
            key_id=key_id,
        )
        result = import_spec_bundle(
            archive,
            dest_dir,
            signer=import_signer or manifest_signer,
        )
    result["template_id"] = template_id
    return result
