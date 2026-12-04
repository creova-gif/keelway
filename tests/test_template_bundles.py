"""Template → portable signed bundle export tests (webapp/marketplace carrier)."""

import base64
import tempfile
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from core.agents.builder import BUILTIN_TEMPLATES, AgentBuilder
from core.agents.spec_bundle import SpecBundleError, import_spec_bundle
from core.agents.template_bundles import (
    export_template_bundle,
    install_template_agent,
    list_exportable_templates,
)
from core.agents.template_marketplace import template_marketplace_payloads
from core.platform.marketplace import MarketplaceRegistry
from core.platform.signing import Ed25519ManifestSigner, FirstPartySigningKeyUnavailable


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


def test_list_exportable_templates_covers_all_builtins() -> None:
    templates = list_exportable_templates()
    builtin_ids = {t["id"] for t in AgentBuilder.list_templates()}
    assert {t["id"] for t in templates} == builtin_ids
    assert all(t["bundle_exportable"] is True for t in templates)
    assert all(t["bundle_schema"] == "keelway.agent-bundle/v1" for t in templates)


@pytest.mark.parametrize("template_id", ["test-fixer", "code-reviewer", "doc-writer"])
def test_template_bundle_export_import_round_trip(template_id: str) -> None:
    pem, pub = _keypair()
    signer = Ed25519ManifestSigner(trusted_keys={"tpl-publisher": pub})

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        archive = tmp_path / f"{template_id}.tar.gz"
        bundle = export_template_bundle(
            template_id,
            agent_name=f"exported-{template_id}",
            author="eval-engineer",
            output_path=archive,
            signer=signer,
            private_key_pem=pem,
            key_id="tpl-publisher",
        )
        assert archive.is_file()
        assert bundle["agent_name"] == f"exported-{template_id}"
        assert bundle["file_count"] >= 4  # agent.json + spec.json + runner + test + readme

        dest = tmp_path / "remote" / "workspace"
        result = import_spec_bundle(archive, dest, signer=signer)
        assert result["status"] == "imported"
        assert result["signature"] == "VERIFIED_ED25519"
        assert result["agent_name"] == f"exported-{template_id}"
        assert any(f.endswith(".agent.json") for f in result["files_written"])
        assert (dest / "README.md").is_file()


def test_template_marketplace_payloads_shape() -> None:
    payloads = template_marketplace_payloads()
    assert len(payloads) == len(BUILTIN_TEMPLATES)
    for payload in payloads:
        assert payload["kind"] == "ai_agent"
        assert payload["publisher_tier"] == "first_party"
        assert payload["template_ref"]["bundle_schema"] == "keelway.agent-bundle/v1"
        assert payload["permissions"]["network"] in {"none", "allowlist"}


def test_marketplace_registry_surfaces_template_listings() -> None:
    registry = MarketplaceRegistry()
    template_ids = {f"keelway-template-{tid}" for tid in BUILTIN_TEMPLATES}
    packages = registry.list_packages(kind="ai_agent")
    listed_ids = {p["id"] for p in packages}
    assert template_ids <= listed_ids

    pkg = registry.get_package("keelway-template-test-fixer")
    assert pkg is not None
    assert pkg["template_ref"]["template_id"] == "test-fixer"
    assert pkg["security_verified"] is True
    assert pkg["manifest_sha256"]

    installed = registry.install_package(
        "keelway-template-doc-writer", workspace_id="ws-templates"
    )
    assert installed["installed"] is True
    assert installed["package_id"] == "keelway-template-doc-writer"


def test_template_bundle_export_requires_key_id_for_custom_key() -> None:
    pem, pub = _keypair()
    signer = Ed25519ManifestSigner(trusted_keys={"tpl-publisher": pub})
    with tempfile.TemporaryDirectory() as tmp:
        with pytest.raises(SpecBundleError, match="key_id"):
            export_template_bundle(
                "test-fixer",
                agent_name="custom-key-agent",
                author="eval",
                output_path=Path(tmp) / "x.tar.gz",
                signer=signer,
                private_key_pem=pem,
            )


def test_install_template_agent_exports_verifies_and_imports() -> None:
    pem, pub = _keypair()
    signer = Ed25519ManifestSigner(trusted_keys={"tpl-publisher": pub})
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp) / "installed-agent"
        result = install_template_agent(
            "doc-writer",
            dest,
            agent_name="installed-doc-writer",
            author="eval-engineer",
            signer=signer,
            private_key_pem=pem,
            key_id="tpl-publisher",
            import_signer=signer,
        )
        assert result["status"] == "imported"
        assert result["signature"] == "VERIFIED_ED25519"
        assert result["template_id"] == "doc-writer"
        assert result["agent_name"] == "installed-doc-writer"
        assert (dest / "installed-doc-writer.agent.json").is_file()
        assert (dest / "README.md").is_file()


def test_template_bundle_export_fails_closed_without_signing_key(monkeypatch) -> None:
    import core.agents.template_bundles as tb

    def _unavailable():
        raise FirstPartySigningKeyUnavailable("no key configured")

    monkeypatch.setattr(tb, "get_sorvex_first_party_keypair", _unavailable)
    monkeypatch.setattr(tb, "manifest_signer", Ed25519ManifestSigner(trusted_keys={}))
    with tempfile.TemporaryDirectory() as tmp:
        with pytest.raises(SpecBundleError, match="signing key"):
            export_template_bundle(
                "test-fixer",
                agent_name="no-key-agent",
                author="eval",
                output_path=Path(tmp) / "x.tar.gz",
            )


def test_cli_agent_catalog_lists_templates(capsys) -> None:
    from cli import cmd_agent

    assert cmd_agent("catalog") == 0
    out = capsys.readouterr().out
    assert "test-fixer" in out
    assert "ALL VERIFIED" in out


def test_cli_agent_tpl_export_and_install(tmp_path, capsys) -> None:
    from cli import cmd_agent

    out_dir = tmp_path / "catalog"
    assert cmd_agent("tpl-export", out=out_dir) == 0
    assert (out_dir / "catalog.json").is_file()
    assert (out_dir / "test-fixer.tar.gz").is_file()

    dest = tmp_path / "installed"
    assert cmd_agent("tpl-install", path="test-fixer", by="cli-agent", out=dest) == 0
    assert (dest / "cli-agent.agent.json").is_file()
    assert "VERIFIED_ED25519" in capsys.readouterr().out


def test_cli_integrations_list(capsys) -> None:
    from cli import cmd_integrations

    assert cmd_integrations("list") == 0
    out = capsys.readouterr().out
    assert "INTEGRATION CATALOG" in out
    assert "keelway-core-mcp" in out
    assert cmd_integrations("bogus") == 1
