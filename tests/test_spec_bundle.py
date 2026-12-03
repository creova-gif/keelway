"""M5 — portable agent-spec bundle export/import round-trip verification."""

import base64
import io
import json
import tarfile
import tempfile
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from core.agents import manifest as agent_manifest
from core.agents.spec_bundle import SpecBundleError, export_spec_bundle, import_spec_bundle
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


def _signer_for(pub_b64: str, key_id: str = "test-publisher") -> Ed25519ManifestSigner:
    return Ed25519ManifestSigner(trusted_keys={key_id: pub_b64})


def _valid_manifest_dict() -> dict:
    return {
        "schema": "keelway.agent/v1",
        "name": "portable-helper",
        "version": "1.0.0",
        "owner": "keelway-labs",
        "description": "Round-trip test agent",
        "instructions": "Summarize the workspace README.",
        "model": {"routing": "local_only", "preferred_provider": "local"},
        "tools": ["read_file", "list_dir"],
        "permissions": {
            "read_paths": ["**"],
            "write_paths": [],
            "commands": [],
            "network": "none",
            "autonomy": "confirm_mutation",
        },
        "budget": {"max_usd_per_run": 1.0, "max_steps": 10},
        "sandbox": "worktree",
    }


def test_spec_bundle_round_trip_signed() -> None:
    pem, pub = _keypair()
    signer = _signer_for(pub)
    spec = _valid_manifest_dict()

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        archive = tmp_path / "portable-helper-1.0.0.keelway-agent.tar.gz"
        bundle_manifest = export_spec_bundle(
            spec,
            files={"prompts/system.md": "You are helpful.", "tools/extra.py": "X = 1\n"},
            output_path=archive,
            signer=signer,
            private_key_pem=pem,
            key_id="test-publisher",
        )
        assert archive.is_file()
        assert bundle_manifest["schema"] == "keelway.agent-bundle/v1"
        assert bundle_manifest["agent_name"] == "portable-helper"
        assert "ed25519_signature" in bundle_manifest

        # Import into a *different* destination — simulating another machine.
        dest = tmp_path / "imported" / "elsewhere"
        result = import_spec_bundle(archive, dest, signer=signer)
        assert result["status"] == "imported"
        assert result["agent_name"] == "portable-helper"
        assert result["signature"] == "VERIFIED_ED25519"
        assert result["files_written"] == ["prompts/system.md", "tools/extra.py"]
        assert (dest / "prompts" / "system.md").read_text() == "You are helpful."
        assert (dest / "tools" / "extra.py").read_text() == "X = 1\n"
        # agent.spec.json is verified but not written to dest (spec lives in manifest result).
        assert not (dest / "agent.spec.json").exists()


def test_spec_bundle_rejects_untrusted_signer() -> None:
    pem, pub = _keypair()
    _, other_pub = _keypair()
    signer = _signer_for(pub)
    untrusted = _signer_for(other_pub, key_id="attacker")

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        archive = tmp_path / "bundle.tar.gz"
        export_spec_bundle(
            _valid_manifest_dict(),
            output_path=archive,
            signer=signer,
            private_key_pem=pem,
            key_id="test-publisher",
        )
        with pytest.raises(SpecBundleError, match="signature verification failed"):
            import_spec_bundle(archive, tmp_path / "dest", signer=untrusted)


def test_spec_bundle_detects_tampered_payload() -> None:
    pem, pub = _keypair()
    signer = _signer_for(pub)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        archive = tmp_path / "bundle.tar.gz"
        export_spec_bundle(
            _valid_manifest_dict(),
            files={"run.sh": "echo ok\n"},
            output_path=archive,
            signer=signer,
            private_key_pem=pem,
            key_id="test-publisher",
        )

        # Rewrite archive with mutated payload but original manifest.
        tampered = tmp_path / "tampered.tar.gz"
        with tarfile.open(archive, "r:gz") as src, tarfile.open(tampered, "w:gz") as dst:
            for member in src.getmembers():
                data = src.extractfile(member).read() if member.isfile() else b""
                if member.name == "files/run.sh":
                    data = b"echo pwned\n"
                ti = tarfile.TarInfo(name=member.name)
                ti.size = len(data)
                dst.addfile(ti, io.BytesIO(data))

        with pytest.raises(SpecBundleError, match="Tampered file detected"):
            import_spec_bundle(tampered, tmp_path / "dest", signer=signer)
        assert not (tmp_path / "dest" / "run.sh").exists()


def test_spec_bundle_rejects_invalid_agent_manifest() -> None:
    pem, pub = _keypair()
    signer = _signer_for(pub)
    bad_spec = {"schema": "keelway.agent/v1", "name": "BAD NAME!", "version": "1.0.0"}
    with tempfile.TemporaryDirectory() as tmp:
        with pytest.raises(SpecBundleError, match="Invalid agent manifest"):
            export_spec_bundle(
                bad_spec,
                output_path=Path(tmp) / "bad.tar.gz",
                signer=signer,
                private_key_pem=pem,
                key_id="test-publisher",
            )


def test_spec_bundle_rejects_traversal_members() -> None:
    pem, pub = _keypair()
    signer = _signer_for(pub)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        archive = tmp_path / "evil.tar.gz"
        with tarfile.open(archive, "w:gz") as tar:
            payload = b"pwned"
            ti = tarfile.TarInfo(name="../escape.txt")
            ti.size = len(payload)
            tar.addfile(ti, io.BytesIO(payload))
        with pytest.raises(SpecBundleError):
            import_spec_bundle(archive, tmp_path / "dest", signer=signer)
