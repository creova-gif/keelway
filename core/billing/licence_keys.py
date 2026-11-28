"""Public keys that may sign Keelway licences, by key id.

Licences are Ed25519-signed by Sorvex Labs. Only public keys live here, so a machine that checks a licence
offline cannot create one. `keelway-release-1` is the production signing key pair generated during the
KEEL-PROD-044 ceremony (2026-11-28); its private half lives off-repo in founder custody. Additional keys
are appended here on rotation — see docs/engineering/LICENCE_KEY_CEREMONY_RUNBOOK.md.
"""

from typing import Dict

TRUSTED_LICENCE_KEYS: Dict[str, str] = {
    "keelway-release-1": "ViNE1RwQBykBiIQ-gzLSyXgSvpUD3rOESa7GVUc0wlE",
}
