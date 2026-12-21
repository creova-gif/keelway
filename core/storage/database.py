"""
Database connection and session lifecycle for Keelway Core.
"""

from typing import Any, AsyncGenerator, Dict
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

from core.config import settings
from core.storage.models import Base
from core.storage.migrations import run_pending_migrations

# Dynamic engine configuration (SQLite for local/test, PostgreSQL for production)
is_sqlite = settings.database_url.startswith("sqlite")

engine_kwargs: Dict[str, Any] = {
    "echo": (settings.log_level.upper() == "DEBUG"),
}

if is_sqlite:
    sqlite_path = make_url(settings.database_url).database
    if sqlite_path and sqlite_path != ":memory:" and not sqlite_path.startswith("file:"):
        p = Path(sqlite_path).expanduser()
        try:
            p.parent.mkdir(parents=True, exist_ok=True)
            test_file = p.parent / ".perm_check"
            test_file.touch()
            test_file.unlink()
        except (PermissionError, OSError):
            fallback_dir = Path("/tmp/keelway").resolve()
            try:
                fallback_dir.mkdir(parents=True, exist_ok=True)
                settings.database_url = f"sqlite+aiosqlite:///{fallback_dir}/keelway.db"
            except Exception:
                local_dir = Path("./.keelway").resolve()
                local_dir.mkdir(parents=True, exist_ok=True)
                settings.database_url = f"sqlite+aiosqlite:///{local_dir}/keelway.db"
    # timeout=30: sqlite busy-timeout. The default 5s is too tight under CI
    # contention (gates subset + suite share one keelway-ci.db file); contended
    # writers were failing with "database is locked" and hanging SSE observes.
    engine_kwargs["connect_args"] = {"check_same_thread": False, "timeout": 30}
    # NullPool for file-backed sqlite: each session gets a fresh aiosqlite
    # connection whose worker thread lives and dies on the caller's event
    # loop. Pooled aiosqlite connections are reused across TestClient portal
    # loops; if a worker thread dies delivering a result to an already-closed
    # loop, the pooled connection hangs every later await forever (observed as
    # _terminate_graceful_close -> connection.close() deadlocking pytest
    # teardown). :memory: keeps the default pool so sessions share one db.
    if ":memory:" not in settings.database_url:
        engine_kwargs["poolclass"] = NullPool
else:
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_size"] = 10
    engine_kwargs["max_overflow"] = 20

engine = create_async_engine(settings.database_url, **engine_kwargs)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency for yielding an async database session.

    The ``commit()`` below runs in post-yield teardown, which FastAPI
    (>=0.118) executes *after* the response is sent. Write endpoints that
    need durability before the client proceeds must ``await db.commit()``
    explicitly inside the handler; the teardown commit then no-ops.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def check_db_health() -> bool:
    """Verifies database connectivity."""
    try:
        async with engine.connect() as conn:
            result = await conn.execute(text("SELECT 1"))
            return result.scalar() == 1
    except Exception:
        return False


async def init_db() -> None:
    """Initialize tables in local/test development with automatic column migration."""
    async with engine.begin() as conn:
        if is_sqlite:
            # WAL lets readers proceed while a writer holds the commit lock and
            # persists in the db file, so pooled aiosqlite connections stop
            # serializing every audit write behind each other under CI load.
            await conn.execute(text("PRAGMA journal_mode=WAL"))
            res = await conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'kora_%'")
            )
            existing = {
                r[0]
                for r in (
                    await conn.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))
                ).fetchall()
            }
            for (old_name,) in res.fetchall():
                new_name = f"keelway_{old_name[len('kora_'):]}"
                if new_name not in existing:
                    await conn.execute(text(f'ALTER TABLE "{old_name}" RENAME TO "{new_name}"'))
        await conn.run_sync(Base.metadata.create_all)
        await run_pending_migrations(conn, is_sqlite)


async def close_db() -> None:
    """Close and dispose database engine connections."""
    await engine.dispose()
