"""Hosted evidence verification — the same offline verify path, over HTTP.

`keelway-verify serve --keys-dir <dir>` starts a stateless verification
service: POST a keelway-evidence/v0 bundle, get the verify_bundle verdict.

Trust model: the server pins org signer keys at startup from `--keys-dir`
(one `<org_id>.pub` PEM per line-item file). A bundle verifies only when its
`policy.org_id` resolves to a pinned key AND the signature chain validates
under it. Callers never supply the expected key — that would repeat the
self-certification hole the --key pin was built to close.

v0 is intentionally stateless: verify-and-return, no storage. A hosted
evidence vault (persist + query bundles) is the SaaS wedge's later tranche.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any, Dict, Optional

import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .bundle import verify_bundle


def load_org_keys(keys_dir: Path) -> Dict[str, str]:
    """Map org_id -> pinned public key PEM from `<keys_dir>/<org_id>.pub` files."""
    keys: Dict[str, str] = {}
    for pub in sorted(Path(keys_dir).glob("*.pub")):
        keys[pub.stem] = pub.read_text()
    return keys


def create_app(org_keys: Dict[str, str]) -> FastAPI:
    app = FastAPI(title="keelway-evidence verify", version="0.1.0")

    @app.get("/healthz")
    def healthz() -> Dict[str, Any]:
        return {"status": "ok", "pinned_orgs": sorted(org_keys)}

    @app.post("/v1/evidence/verify")
    async def verify(request: Request) -> JSONResponse:
        try:
            data = await request.json()
        except Exception:
            return JSONResponse({"ok": False, "findings": ["malformed_json_body"]}, status_code=422)

        org = (data.get("policy") or {}).get("org_id") if isinstance(data, dict) else None
        pinned = org_keys.get(org) if org else None
        if pinned is None:
            ok, findings = False, [f"untrusted_org_id: {org or 'missing'} (not pinned server-side)"]
        else:
            ok, findings = verify_bundle(data, expected_public_key_pem=pinned)

        return JSONResponse({
            "ok": ok,
            "findings": findings,
            "schema_version": data.get("schema_version") if isinstance(data, dict) else None,
            "org_id": org,
            "bundle_id": (data.get("policy") or {}).get("bundle_id") if isinstance(data, dict) else None,
            "merkle_root": data.get("merkle_root") if isinstance(data, dict) else None,
            "event_count": data.get("event_count") if isinstance(data, dict) else None,
        })

    return app


def run(keys_dir, host: str, port: int) -> int:
    org_keys = load_org_keys(Path(keys_dir))
    if not org_keys:
        print(f"error: no *.pub files under {keys_dir} — server would trust nothing", file=sys.stderr)
        return 2
    print(f"pinned orgs: {sorted(org_keys)}")
    uvicorn.run(create_app(org_keys), host=host, port=port)
    return 0


def main(argv: Optional[list] = None) -> int:
    p = argparse.ArgumentParser(prog="keelway-evidence-serve", description="Hosted evidence verification service")
    p.add_argument("--keys-dir", required=True, help="dir of <org_id>.pub pinned signer keys")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8790)
    args = p.parse_args(argv)
    return run(args.keys_dir, args.host, args.port)


if __name__ == "__main__":
    raise SystemExit(main())
