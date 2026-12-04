"""Seed template catalog tests (KEEL-COMP-001 §8 marketplace/webapp catalog)."""

import base64
import hashlib
import json
import tempfile
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from core.agents.builder import BUILTIN_TEMPLATES
from core.agents.spec_bundle import import_spec_bundle
from core.agents.template_catalog import (
    CATALOG_FILENAME,
    TEMPLATE_CATALOG_SCHEMA,
    build_template_catalog,
    export_template_catalog,
)
from core.platform.signing import Ed25519ManifestSigner


def _keypair():
    priv = Ed25519PrivateKey.generate()
    pem = priv.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    pub_raw = priv.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )
    return pem, base64.b64encode(pub_raw).decode()


def test_catalog_covers_all_builtin_templates_and_is_deterministic() -> None:
    catalog = build_template_catalog()
    assert catalog["schema"] == TEMPLATE_CATALOG_SCHEMA
    assert catalog["template_count"] == len(BUILTIN_TEMPLATES)
    assert {e["template_id"] for e in catalog["templates"]} == set(BUILTIN_TEMPLATES)
    assert catalog["all_security_verified"] is True
    for entry in catalog["templates"]:
        assert entry["bundle_exportable"] is True
        assert entry["bundle_schema"] == "keelway.agent-bundle/v1"
        assert entry["security"]["passed"] is True
        assert entry["security"]["findings_count"] == 0
    # Canonical: no timestamps, identical output across calls.
    assert build_template_catalog() == catalog


def test_export_template_catalog_writes_signed_bundles_and_digests() -> None:
    pem, pub = _keypair()
    signer = Ed25519ManifestSigner(trusted_keys={"tpl-publisher": pub})

    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "catalog"
        catalog = export_template_catalog(
            out,
            author="eval-engineer",
            signer=signer,
            private_key_pem=pem,
            key_id="tpl-publisher",
        )

        assert (out / CATALOG_FILENAME).is_file()
        on_disk = json.loads((out / CATALOG_FILENAME).read_text())
        assert on_disk["schema"] == TEMPLATE_CATALOG_SCHEMA

        for entry in catalog["templates"]:
            archive = out / entry["bundle"]["archive"]
            assert archive.is_file()
            assert entry["bundle"]["archive_sha256"] == hashlib.sha256(
                archive.read_bytes()
            ).hexdigest()
            assert entry["bundle"]["signed"] is True
            assert entry["bundle"]["signer_key_id"] == "tpl-publisher"

        # Spot-check: an exported bundle verifies and imports cleanly.
        dest = Path(tmp) / "imported"
        result = import_spec_bundle(
            out / "test-fixer.tar.gz", dest, signer=signer
        )
        assert result["status"] == "imported"
        assert result["signature"] == "VERIFIED_ED25519"
        assert result["agent_name"] == "test-fixer"
