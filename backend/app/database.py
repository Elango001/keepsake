import os
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.config import get_settings

settings = get_settings()
_db_url, _connect_args = settings.parse_asyncpg_connection()

_engine_kwargs: dict = {
    "echo": False,
    "pool_pre_ping": True,
    "connect_args": _connect_args,
}
# Serverless environments (Vercel Functions) should use NullPool to avoid exhausting PgBouncer/Postgres slots.
if os.environ.get("VERCEL") == "1":
    _engine_kwargs["poolclass"] = NullPool

engine = create_async_engine(_db_url, **_engine_kwargs)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
