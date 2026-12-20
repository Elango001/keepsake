from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import Base, engine, get_db
from app.routers import analytics, auth, books, contributions, media, payments, pdf

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.validate_production_settings()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(
            text("ALTER TABLE books ADD COLUMN IF NOT EXISTS editor_config JSONB NOT NULL DEFAULT '{}'::jsonb")
        )
        await conn.execute(
            text("ALTER TABLE pdf_export_jobs ADD COLUMN IF NOT EXISTS job_type VARCHAR(32) NOT NULL DEFAULT 'book'")
        )
        await conn.execute(
            text("ALTER TABLE contributions ADD COLUMN IF NOT EXISTS memory_when_where VARCHAR(120)")
        )
        await conn.execute(
            text("ALTER TABLE contributions ADD COLUMN IF NOT EXISTS song_memory VARCHAR(140)")
        )
        await conn.execute(
            text("ALTER TABLE contributions ADD COLUMN IF NOT EXISTS sticker_icon VARCHAR(32)")
        )
    yield
    await engine.dispose()


app = FastAPI(
    title="Keepsake API",
    description="Collaborative Digital Memory Book Platform API",
    version="0.2.0",
    lifespan=lifespan,
)

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.include_router(auth.router)
app.include_router(books.router)
app.include_router(contributions.router)
app.include_router(media.router)
app.include_router(payments.router)
app.include_router(pdf.router)
app.include_router(analytics.router)


@app.get("/api/health")
async def health(db: AsyncSession = Depends(get_db)) -> dict:
    await db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "environment": settings.environment,
        "database": "connected",
        "auth_provider": settings.auth_provider,
        "storage_provider": settings.storage_provider,
        "payments_provider": settings.payments_provider,
    }
