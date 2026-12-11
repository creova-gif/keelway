"""PyInstaller entry point for the packaged Keelway runtime sidecar.

Runs the same FastAPI app the CLI serves (`core.main:app`) under uvicorn on a
loopback port supplied by the Tauri shell (argv[1] or KEELWAY_PORT). State
defaults to ~/.keelway (see core/config.py) — the packaged app carries no
repo checkout.
"""

import os
import sys

import uvicorn


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("KEELWAY_PORT", "8000"))
    host = os.environ.get("KEELWAY_HOST", "127.0.0.1")
    # Import the app object directly (not "core.main:app" string) so uvicorn
    # never re-imports through its own loader inside a frozen bundle.
    from core.main import app

    uvicorn.run(app, host=host, port=port, log_level="warning")


if __name__ == "__main__":
    main()
