# PyInstaller spec — packaged Keelway runtime sidecar (keelway-runtime).
#
# Build from the repo root:
#   desktop/scripts/build-runtime.sh
#
# Produces desktop/runtime-dist/keelway-runtime — a single binary the Tauri
# shell spawns as the sidecar (see desktop/src-tauri/src/main.rs).

import os

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

block_cipher = None

REPO_ROOT = os.path.abspath(os.path.join(SPECPATH, "..", ".."))

# Every core submodule is reachable only through static imports today, but
# adapters/sandbox backends are the likeliest dynamic-import sites — collect
# them all so the frozen bundle matches the source tree.
hiddenimports = collect_submodules("core")
hiddenimports += collect_submodules("uvicorn")
hiddenimports += collect_submodules("fastapi")
# Lazy/dynamic imports PyInstaller's static analysis misses: the SQLAlchemy
# aiosqlite dialect, uvicorn protocol extras, and httpx/socks transports.
hiddenimports += [
    "aiosqlite",
    "websockets",
    "websockets.client",
    "websockets.server",
    "websockets.frames",
    "watchfiles",
    "httptools",
    "httpx._transports.default",
    "httpx._transports.wsgi",
    "cryptography.hazmat.primitives.serialization.ssh",
]

# Non-Python payloads the app resolves relative to core/main.py __file__:
#   core/dev_app_dist  -> /app SPA bundle
#   core/studio        -> legacy studio assets
#   web-console        -> /web-console fallback page
# Paths keep their repo-relative layout inside the bundle so
# Path(__file__).parent / "dev_app_dist" keeps working frozen.
datas = [
    (os.path.join(REPO_ROOT, "core/dev_app_dist"), "core/dev_app_dist"),
    (os.path.join(REPO_ROOT, "core/studio"), "core/studio"),
    (os.path.join(REPO_ROOT, "web-console"), "web-console"),
]
datas += collect_data_files("core")

a = Analysis(
    [os.path.join(SPECPATH, "keelway_runtime_entry.py")],
    pathex=[REPO_ROOT],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["pytest", "IPython", "notebook", "tkinter", "matplotlib"],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

# Onedir (not onefile): the bootloader runs the app in-process, so the
# Tauri shell's child.kill() actually terminates the runtime — a onefile
# build forks a child that survives parent death (verified orphan).
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="keelway-runtime",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="keelway-runtime",
)
