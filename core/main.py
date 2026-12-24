"""
Keelway Core — FastAPI Application Entrypoint.
"""

from contextlib import asynccontextmanager
import logging
from typing import AsyncGenerator, Awaitable, Callable
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
from fastapi.responses import JSONResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from core.config import settings
from core.security.origin import extra_origins, origin_allowed
from core.api.routes import router
from core.api.studio import router as studio_router
from core.api.auth_routes import router as auth_router
from core.api.messaging_routes import relay, router as messaging_router
from core.api.sync_routes import router as sync_router
from core.api.opencore_routes import router as opencore_router
from core.api.responses_routes import router as responses_router
from core.api.governance_routes import router as governance_router
from core.api.platform_routes import router as platform_router
from core.api.platform_runtime_routes import router as platform_runtime_router
from core.api.platform_mcp_routes import router as platform_mcp_router
from core.api.platform_kflow_routes import router as platform_kflow_router
from core.api.platform_enterprise_routes import router as platform_enterprise_router
from core.api.platform_kbrain_routes import router as platform_kbrain_router
from core.api.platform_devx_routes import router as platform_devx_routes_router
from core.api.platform_studio_routes import platform_studio_router
from core.api.platform_debugger_routes import platform_debugger_router
from core.api.platform_cyclic_routes import platform_cyclic_router
from core.api.platform_healing_routes import platform_healing_router
from core.api.platform_safety_mesh_routes import platform_safety_mesh_router
from core.api.platform_harness_routes import platform_harness_router
from core.api.platform_distill_routes import platform_distill_router
from core.api.platform_supply_chain_routes import platform_supply_chain_router
from core.api.mcp_gateway_routes import router as mcp_gateway_router
from core.api.console_evidence_routes import router as console_evidence_router
from .api.cluster_routes import router as cluster_router
import asyncio
from core.security.auth import launch_token
import os
from core.storage.database import init_db

# Configure logging
logging.basicConfig(
    level=settings.log_level.upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logger = logging.getLogger("keelway.core")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Lifespan event handler for startup and shutdown."""
    logger.info("Initializing Keelway Core...")
    logger.info("Auto-initializing local storage tables...")
    try:
        await init_db()
    except Exception:
        logger.exception("Database initialization failed (database_url=%s)", settings.database_url.split("@")[-1])
        raise

    if settings.auth_required and not settings.keelway_api_token and not os.environ.get("KEELWAY_DEV_CLI"):
        logger.info("API auth on. Launch token for this process (owner role): %s", launch_token())
        logger.info("Open the Studio at /?token=<launch token>, or set KEELWAY_API_TOKEN to pin it.")
    elif not settings.auth_required:
        logger.warning("AUTH_REQUIRED=false: every request is treated as the local owner.")

    poller = asyncio.create_task(relay.run_telegram_poller()) if relay.config.telegram else None
    if relay.channels():
        logger.info("Approval messaging on: %s (blocked while air-gapped).", ", ".join(relay.channels()))

    try:
        from core.agents.builtin import load_builtin_manifests
        from core.agents.registry import ManifestRegistryError, register_manifest
        from core.storage.database import AsyncSessionLocal

        registered = 0
        async with AsyncSessionLocal() as session:
            for data in load_builtin_manifests():
                try:
                    await register_manifest(session, data, owner_override="system")
                    registered += 1
                except ManifestRegistryError:
                    pass
            await session.commit()
        if registered:
            logger.info("Registered %d builtin lifecycle agent manifests.", registered)
    except Exception:
        logger.exception("Builtin lifecycle manifest bootstrap failed")

    from core.orchestration.scheduler import flow_scheduler
    flow_scheduler.start()

    yield

    await flow_scheduler.stop()
    if poller:
        poller.cancel()
    logger.info("Shutting down Keelway Core...")


app = FastAPI(
    title="Keelway Core",
    version="1.2.0",
    description="Shared Intelligence Infrastructure & Multi-Provider Model Gateway.",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=extra_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def reject_foreign_origins(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    # CORS only hides responses from foreign pages; this stops the request from executing at all.
    if not origin_allowed(request.headers.get("origin"), request.headers.get("host")):
        return JSONResponse(status_code=403, content={"detail": "Origin not allowed."})
    return await call_next(request)


# Global zero-silent-failure exception handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "error": "InternalServerError",
            "message": str(exc) if settings.env == "development" else "An unexpected internal error occurred.",
            "path": request.url.path,
        },
    )


# Mount routes
app.include_router(router)
app.include_router(studio_router)
app.include_router(auth_router)
app.include_router(messaging_router)
app.include_router(sync_router)
app.include_router(opencore_router)
app.include_router(responses_router)
app.include_router(governance_router)
app.include_router(platform_router)
app.include_router(platform_runtime_router)
app.include_router(platform_mcp_router)
app.include_router(platform_kflow_router)
app.include_router(platform_enterprise_router)
app.include_router(platform_kbrain_router)
app.include_router(platform_devx_routes_router)
app.include_router(platform_studio_router)
app.include_router(platform_debugger_router)
app.include_router(platform_cyclic_router)
app.include_router(platform_healing_router)
app.include_router(platform_safety_mesh_router)
app.include_router(platform_harness_router)
app.include_router(platform_distill_router)
app.include_router(platform_supply_chain_router)
app.include_router(cluster_router)
app.include_router(mcp_gateway_router)
app.include_router(console_evidence_router)

# Mount Keelway Studio Web UI & Unified Sovereign Dev App
studio_dir = Path(__file__).resolve().parent / "studio"
index_file = studio_dir / "index.html"
web_console_file = Path(__file__).resolve().parent.parent / "web-console" / "index.html"
dev_app_dir = Path(__file__).resolve().parent / "dev_app_dist"
dev_app_index = dev_app_dir / "index.html"
app.mount("/studio/assets", StaticFiles(directory=studio_dir / "assets"), name="studio-assets")
if (dev_app_dir / "assets").exists():
    app.mount("/app/assets", StaticFiles(directory=dev_app_dir / "assets"), name="dev-app-assets")

# Studio is local-first: allow self only (scripts/styles/fonts/workers/connect).
_STUDIO_CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline'; "
    "font-src 'self'; "
    "img-src 'self' data:; "
    "connect-src 'self' ws: wss:; "
    "worker-src 'self' blob:; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'none'"
)


@app.get("/app", response_class=HTMLResponse, tags=["Studio"], include_in_schema=False)
@app.get("/app/{subpath:path}", response_class=HTMLResponse, tags=["Studio"], include_in_schema=False)
async def serve_unified_dev_app(subpath: str = "") -> Response:
    headers = {
        "Content-Security-Policy": _STUDIO_CSP,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-cache",
    }
    norm = subpath.lstrip("/")
    if norm and (norm == "assets" or norm.startswith("assets/")):
        return HTMLResponse(content="Not Found", status_code=404, headers=headers)
    if dev_app_index.exists():
        return HTMLResponse(content=dev_app_index.read_text(encoding="utf-8"), headers=headers)
    return HTMLResponse(
        content="<h1>Keelway Unified Dev App</h1><p>Compiled dev-app bundle not found.</p>",
        status_code=404,
        headers=headers,
    )


@app.get("/studio", response_class=HTMLResponse, tags=["Studio"])
@app.get("/", response_class=HTMLResponse, tags=["Studio"])
async def serve_studio() -> HTMLResponse:
    headers = {
        "Content-Security-Policy": _STUDIO_CSP,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
    }
    if index_file.exists():
        return HTMLResponse(content=index_file.read_text(encoding="utf-8"), headers=headers)
    return HTMLResponse(
        content="<h1>Keelway Core</h1><p>API is active. Studio assets loading...</p>",
        headers=headers,
    )

@app.get("/console", response_class=HTMLResponse, tags=["Web Console"])
@app.get("/web-console", response_class=HTMLResponse, tags=["Web Console"])
async def serve_web_console() -> HTMLResponse:
    if web_console_file.exists():
        return HTMLResponse(content=web_console_file.read_text(encoding="utf-8"))
    return HTMLResponse(content="<h1>Keelway Web Console</h1><p>Web Console loading...</p>")

