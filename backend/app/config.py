import os
from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from process environment or backend/.env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: Literal["production", "development", "test"] = "production"

    # Required cloud PostgreSQL URL (Supabase / Neon / RDS / etc.).
    # Accepts postgres://, postgresql://, or postgresql+asyncpg://.
    database_url: str = ""
    cors_origins: str = ""

    auth_provider: Literal["local", "supabase"] = "supabase"
    local_jwt_secret: str = ""
    media_signing_secret: str = ""
    jwt_expire_minutes: int = 10080

    storage_provider: Literal["local", "supabase"] = "supabase"
    local_storage_dir: Path = Path("../.local/storage")

    supabase_url: str = ""
    supabase_secret_key: str = ""
    supabase_jwks_url: str = ""
    # Single private bucket holding one print-friendly JPEG per uploaded photo.
    # Watermarked previews and PDF exports are generated on-the-fly without extra storage.
    supabase_originals_bucket: str = "book-originals"

    payments_provider: Literal["mock", "razorpay"] = "razorpay"
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    # Injected at runtime by Vercel's service binding to the internal `pdf` service.
    # Do NOT set PDF_SERVICE_URL manually on Vercel.
    pdf_service_url: str = ""
    pdf_service_secret: str = ""

    posthog_api_key: str = ""
    posthog_host: str = "https://us.i.posthog.com"

    max_upload_bytes: int = 10 * 1024 * 1024  # 10 MB per photo

    @property
    def is_production(self) -> bool:
        return self.environment == "production" or os.environ.get("VERCEL") == "1"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def effective_supabase_jwks_url(self) -> str:
        if self.supabase_jwks_url.strip():
            return self.supabase_jwks_url.strip()
        if self.supabase_url.strip():
            return f"{self.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        return ""

    def parse_asyncpg_connection(self) -> tuple[str, dict]:
        """Normalize DATABASE_URL for SQLAlchemy asyncpg + cloud pooler/SSL compatibility."""
        raw = self.database_url.strip()
        if not raw:
            raise RuntimeError("DATABASE_URL is not configured. Set it in environment variables or backend/.env.")

        if raw.startswith("postgres://"):
            raw = "postgresql+asyncpg://" + raw[len("postgres://") :]
        elif raw.startswith("postgresql://"):
            raw = "postgresql+asyncpg://" + raw[len("postgresql://") :]

        parts = urlsplit(raw)
        query_pairs = parse_qsl(parts.query, keep_blank_values=True)
        ssl_mode = ""
        kept_pairs: list[tuple[str, str]] = []
        for k, v in query_pairs:
            if k.lower() == "sslmode":
                ssl_mode = v.lower().strip()
            else:
                kept_pairs.append((k, v))

        normalized_url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(kept_pairs), parts.fragment))
        connect_args: dict = {}

        host = (parts.hostname or "").lower()
        is_cloud_pg = any(
            suffix in host for suffix in ("supabase.co", "supabase.com", "neon.tech", "render.com", "railway.app")
        )
        if ssl_mode in ("require", "verify-ca", "verify-full") or (is_cloud_pg and ssl_mode != "disable"):
            connect_args["ssl"] = "require"

        # Supabase PgBouncer transaction pooler (port 6543) does not support asyncpg prepared statement caching.
        if parts.port == 6543 or "pooler.supabase.com" in host:
            connect_args["statement_cache_size"] = 0

        return normalized_url, connect_args

    def validate_production_settings(self) -> None:
        """Fail fast at startup if insecure or incomplete settings are active in production."""
        if not self.is_production:
            return

        errors: list[str] = []
        if not self.database_url.strip():
            errors.append("DATABASE_URL is required.")

        if len(self.media_signing_secret) < 32 or self.media_signing_secret.startswith("dev-"):
            errors.append("MEDIA_SIGNING_SECRET must be a strong random secret (min 32 chars).")

        if self.auth_provider == "supabase":
            if not self.effective_supabase_jwks_url:
                errors.append("SUPABASE_JWKS_URL or SUPABASE_URL is required when AUTH_PROVIDER=supabase.")
        else:
            if len(self.local_jwt_secret) < 32 or self.local_jwt_secret.startswith("dev-"):
                errors.append("LOCAL_JWT_SECRET must be a strong random secret (min 32 chars) when AUTH_PROVIDER=local.")

        if self.storage_provider != "supabase":
            errors.append("STORAGE_PROVIDER must be 'supabase' in production (serverless filesystem is ephemeral).")
        elif not self.supabase_url or not self.supabase_secret_key.strip():
            errors.append("SUPABASE_URL and SUPABASE_SECRET_KEY are required when STORAGE_PROVIDER=supabase.")

        if self.payments_provider != "razorpay":
            errors.append("PAYMENTS_PROVIDER must be 'razorpay' in production (mock checkout is disabled).")
        elif not self.razorpay_key_id or not self.razorpay_key_secret or not self.razorpay_webhook_secret:
            errors.append("RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required.")

        if errors:
            raise RuntimeError("Invalid production configuration:\n- " + "\n- ".join(errors))


@lru_cache
def get_settings() -> Settings:
    return Settings()
