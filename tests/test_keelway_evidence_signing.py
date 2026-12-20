"""ed25519 keygen + sign/verify — real signing, no shared-secret constants."""
from keelway_evidence.signing import (
    generate_keypair, load_private_key, load_public_key, public_key_pem, sign, verify,
)


def test_keygen_roundtrip(tmp_path):
    priv_path, pub_path = generate_keypair(tmp_path / "k.pem")
    assert priv_path.exists() and pub_path.exists()
    assert (priv_path.stat().st_mode & 0o777) == 0o600
    priv = load_private_key(priv_path)
    pub = load_public_key(pub_path)
    assert public_key_pem(pub) == pub_path.read_text()


def test_sign_verify(tmp_path):
    priv_path, pub_path = generate_keypair(tmp_path / "k.pem")
    priv, pub = load_private_key(priv_path), load_public_key(pub_path)
    sig = sign(priv, b"payload")
    assert verify(pub, b"payload", sig)


def test_wrong_message_rejected(tmp_path):
    priv_path, pub_path = generate_keypair(tmp_path / "k.pem")
    priv, pub = load_private_key(priv_path), load_public_key(pub_path)
    sig = sign(priv, b"payload")
    assert not verify(pub, b"other-payload", sig)


def test_wrong_key_rejected(tmp_path):
    p1, u1 = generate_keypair(tmp_path / "k1.pem")
    _, u2 = generate_keypair(tmp_path / "k2.pem")
    sig = sign(load_private_key(p1), b"payload")
    assert not verify(load_public_key(u2), b"payload", sig)


def test_no_hardcoded_key_constant():
    """Regression guard: the platform's shared BUNDLE_AUTHORITY_KEY must not reappear."""
    import keelway_evidence.signing as s
    assert not hasattr(s, "BUNDLE_AUTHORITY_KEY")
    assert not hasattr(s, "AUTHORITY_KEY")
