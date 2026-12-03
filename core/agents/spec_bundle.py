"""
Portable agent-spec bundle export/import (`keelway.agent-bundle/v1`).

A spec bundle packages a validated `keelway.agent/v1` manifest plus optional
payload files into a single tar.gz archive whose `bundle_manifest.json` is
Ed25519-signed — a portable provenance anchor that verifies on any machine
trusting the publisher key (unlike the workspace-local HMAC manifest
signature, which is an attestation scoped to the originating workspace).

Import is fail-closed: tar-slip protection, per-file SHA-256 verification,
Ed25519 signature verification, and full `keelway.agent/v1` re-validation all
run before anything is written to the destination.
"""

from __future__ import annotations

import hashlib
import io
import json
import tarfile
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

from core.agents import manifest as agent_manifest
from core.platform.signing import Ed25519ManifestSigner, canonical_manifest_bytes

SPEC_BUNDLE_SCHEMA = "keelway.agent-bundle/v1"
SPEC_MEMBER = "agent.spec.json"
MANIFEST_MEMBER = "bundle_manifest.json"
FILES_PREFIX = "files/"


class SpecBundleError(ValueError):
    """Raised when a spec bundle cannot be exported or fails verification."""


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _safe_member_name(name: str) -> str:
    normalized = name.replace("\\", "/").lstrip("/")
    if not normalized or normalized.startswith("..") or "/../" in f"/{normalized}/":
        raise SpecBundleError(f"Unsafe bundle member path: {name!r}")
    return normalized


def _manifest_dict(manifest: Union[agent_manifest.AgentManifest, Dict[str, Any]]) -> Dict[str, Any]:
    if isinstance(manifest, agent_manifest.AgentManifest):
        return manifest.model_dump(mode="json", by_alias=True)
    if isinstance(manifest, dict):
        return dict(manifest)
    raise SpecBundleError("manifest must be an AgentManifest or dict")


def export_spec_bundle(
    manifest: Union[agent_manifest.AgentManifest, Dict[str, Any]],
    files: Optional[Dict[str, str]] = None,
    output_path: Optional[Union[str, Path]] = None,
    *,
    signer: Ed25519ManifestSigner,
    private_key_pem: Union[bytes, str],
    key_id: str,
) -> Dict[str, Any]:
    """Export a validated agent spec + payload files into a signed bundle.

    Returns the bundle manifest dict (also embedded in the archive).
    """
    spec = _manifest_dict(manifest)
    report = agent_manifest.validate(spec)
    if not report.ok or report.manifest is None:
        raise SpecBundleError(f"Invalid agent manifest: {'; '.join(report.errors)}")

    payload_files = files or {}
    file_bytes: Dict[str, bytes] = {}
    file_digests: Dict[str, str] = {}
    for rel, content in payload_files.items():
        safe = _safe_member_name(rel)
        if safe.startswith(FILES_PREFIX):
            raise SpecBundleError(f"Payload file path must not use reserved prefix '{FILES_PREFIX}': {rel!r}")
        data = content.encode("utf-8") if isinstance(content, str) else bytes(content)
        file_bytes[safe] = data
        file_digests[safe] = _sha256_bytes(data)

    spec_bytes = json.dumps(spec, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    agent_name = report.manifest.name
    agent_version = report.manifest.version
    bundle_name = f"{agent_name}-{agent_version}"

    bundle_manifest: Dict[str, Any] = {
        "schema": SPEC_BUNDLE_SCHEMA,
        "bundle_name": bundle_name,
        "agent_name": agent_name,
        "agent_version": agent_version,
        "agent_spec_sha256": _sha256_bytes(spec_bytes),
        "files": file_digests,
        "file_count": len(file_digests),
        "created_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    signed = signer.sign_manifest(bundle_manifest, private_key_pem, key_id)

    if output_path is not None:
        out = Path(output_path).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        manifest_bytes = json.dumps(signed, indent=2, sort_keys=True).encode("utf-8")
        with tarfile.open(out, "w:gz") as tar:
            for name, data in (
                (MANIFEST_MEMBER, manifest_bytes),
                (SPEC_MEMBER, spec_bytes),
                *((f"{FILES_PREFIX}{rel}", data) for rel, data in sorted(file_bytes.items())),
            ):
                ti = tarfile.TarInfo(name=name)
                ti.size = len(data)
                ti.mtime = 0  # deterministic archive metadata
                tar.addfile(ti, io.BytesIO(data))
        signed["archive_path"] = str(out)
    return signed


def _read_member(tar: tarfile.TarFile, name: str) -> bytes:
    member = tar.getmember(name) if name in tar.getnames() else None
    if member is None or not member.isfile():
        raise SpecBundleError(f"Bundle is missing required member '{name}'.")
    extracted = tar.extractfile(member)
    if extracted is None:
        raise SpecBundleError(f"Bundle member '{name}' could not be read.")
    return extracted.read()


def import_spec_bundle(
    archive_path: Union[str, Path],
    destination_dir: Union[str, Path],
    *,
    signer: Ed25519ManifestSigner,
) -> Dict[str, Any]:
    """Verify and unpack a spec bundle into ``destination_dir``.

    Fail-closed order: archive readable → tar-slip scan → bundle manifest →
    Ed25519 signature → agent spec SHA-256 → per-file digests →
    ``keelway.agent/v1`` re-validation → only then files are written.
    """
    archive = Path(archive_path).resolve()
    dest = Path(destination_dir).resolve()
    if not archive.is_file():
        raise SpecBundleError(f"Bundle archive not found: {archive}")

    with tarfile.open(archive, "r:gz") as tar:
        members = tar.getmembers()
        for member in members:
            target = (dest / _safe_member_name(member.name)).resolve()
            if not target.is_relative_to(dest):
                raise SpecBundleError(f"Directory traversal attack detected in bundle member: {member.name}")

        bundle_manifest = json.loads(_read_member(tar, MANIFEST_MEMBER).decode("utf-8"))
        if not isinstance(bundle_manifest, dict) or bundle_manifest.get("schema") != SPEC_BUNDLE_SCHEMA:
            raise SpecBundleError(f"Not a {SPEC_BUNDLE_SCHEMA} bundle.")

        sig_ok, sig_reason = signer.verify_manifest(bundle_manifest)
        if not sig_ok:
            raise SpecBundleError(f"Bundle signature verification failed: {sig_reason}")

        spec_bytes = _read_member(tar, SPEC_MEMBER)
        expected_spec_hash = bundle_manifest.get("agent_spec_sha256")
        if expected_spec_hash and _sha256_bytes(spec_bytes) != expected_spec_hash:
            raise SpecBundleError("Agent spec digest mismatch — bundle contents were modified.")

        spec = json.loads(spec_bytes.decode("utf-8"))
        report = agent_manifest.validate(spec)
        if not report.ok or report.manifest is None:
            raise SpecBundleError(f"Invalid agent manifest in bundle: {'; '.join(report.errors)}")

        extracted_files: Dict[str, bytes] = {}
        declared = bundle_manifest.get("files") or {}
        for member in members:
            name = _safe_member_name(member.name)
            if name.startswith(FILES_PREFIX) and member.isfile():
                rel = name[len(FILES_PREFIX):]
                data = tar.extractfile(member).read()  # type: ignore[union-attr]
                extracted_files[rel] = data
        if set(extracted_files) != set(declared):
            raise SpecBundleError("Bundle file list does not match manifest declarations.")
        for rel, data in extracted_files.items():
            if _sha256_bytes(data) != declared[rel]:
                raise SpecBundleError(f"Tampered file detected in bundle: {rel}")

        # All verification passed — now write payload files.
        written: List[str] = []
        for rel, data in extracted_files.items():
            target = (dest / rel).resolve()
            if not target.is_relative_to(dest):
                raise SpecBundleError(f"Unsafe payload path in bundle: {rel}")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            written.append(rel)

    return {
        "status": "imported",
        "schema": SPEC_BUNDLE_SCHEMA,
        "bundle_name": bundle_manifest.get("bundle_name"),
        "agent_name": report.manifest.name,
        "agent_version": report.manifest.version,
        "agent_digest": agent_manifest.digest(report.manifest),
        "signer_key_id": bundle_manifest.get("signer_key_id"),
        "signature": sig_reason,
        "files_written": sorted(written),
        "destination": str(dest),
    }
