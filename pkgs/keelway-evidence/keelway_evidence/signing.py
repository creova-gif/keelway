"""ed25519 signing for evidence bundles.

Replaces the platform's hardcoded shared HMAC key — a signed bundle must be
verifiable by a third party who holds only the public key. Keys are PEM files;
`keygen` emits a private key (0600) and the public key alongside.
"""
from __future__ import annotations

import os
from pathlib import Path
from typing import Tuple

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey


def generate_keypair(private_path: Path) -> Tuple[Path, Path]:
    """Generate an ed25519 keypair; writes `<private_path>` and `<private_path>.pub`."""
    private_path = Path(private_path)
    priv = Ed25519PrivateKey.generate()
    private_path.parent.mkdir(parents=True, exist_ok=True)
    private_path.write_bytes(
        priv.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    os.chmod(private_path, 0o600)
    pub_path = private_path.with_name(private_path.name + ".pub")
    pub_path.write_bytes(
        priv.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
    )
    return private_path, pub_path


def load_private_key(path: Path) -> Ed25519PrivateKey:
    key = serialization.load_pem_private_key(Path(path).read_bytes(), password=None)
    if not isinstance(key, Ed25519PrivateKey):
        raise ValueError(f"Key at {path} is not ed25519")
    return key


def load_public_key(path: Path) -> Ed25519PublicKey:
    key = serialization.load_pem_public_key(Path(path).read_bytes())
    if not isinstance(key, Ed25519PublicKey):
        raise ValueError(f"Key at {path} is not ed25519")
    return key


def public_key_pem(key: Ed25519PublicKey) -> str:
    return key.public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()


def sign(private_key: Ed25519PrivateKey, payload: bytes) -> str:
    """Return hex ed25519 signature over `payload`."""
    return private_key.sign(payload).hex()


def verify(public_key: Ed25519PublicKey, payload: bytes, signature_hex: str) -> bool:
    try:
        public_key.verify(bytes.fromhex(signature_hex), payload)
        return True
    except Exception:
        return False
