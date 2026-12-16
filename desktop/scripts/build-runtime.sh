#!/usr/bin/env bash
# Build the packaged Keelway runtime sidecar (keelway-runtime).
#
# Produces desktop/runtime-dist/keelway-runtime — consumed by
# `tauri build` via bundle.resources and spawnable directly for smoke tests.
#
# Usage (from repo root):
#   desktop/scripts/build-runtime.sh
#
# Requires a Python env with the project deps + PyInstaller:
#   pip install -r requirements.txt -r desktop/requirements-build.txt
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

PYTHON="${KEELWAY_PYTHON:-}"
if [[ -z "$PYTHON" ]]; then
    for cand in "$REPO_ROOT/.venv/bin/python" "$REPO_ROOT/venv/bin/python"; do
        if [[ -x "$cand" ]]; then PYTHON="$cand"; break; fi
    done
fi
PYTHON="${PYTHON:-python3}"

OUT_DIR="$REPO_ROOT/desktop/runtime-dist"
mkdir -p "$OUT_DIR"

echo "==> Building keelway-runtime with $PYTHON"
"$PYTHON" -m PyInstaller \
    --noconfirm \
    --clean \
    --distpath "$OUT_DIR" \
    --workpath "$REPO_ROOT/desktop/runtime/build" \
    "$REPO_ROOT/desktop/runtime/keelway-runtime.spec"

BIN="$OUT_DIR/keelway-runtime/keelway-runtime"
if [[ ! -x "$BIN" ]]; then
    echo "error: expected binary not found at $BIN" >&2
    exit 1
fi

echo "==> Built $BIN ($(du -sh "$OUT_DIR/keelway-runtime" | cut -f1) total)"
echo "    Smoke test: KEELWAY_API_TOKEN=test $BIN 18777 &  then  curl /health"
