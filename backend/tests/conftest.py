import os
import sys
import tempfile
from pathlib import Path

from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = str(BACKEND_DIR.parent)
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)


def _read_dotenv_value(dotenv_path: Path, key: str) -> str:
    if not dotenv_path.is_file():
        return ""
    for line in dotenv_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        k, v = stripped.split("=", 1)
        if k.strip() == key:
            return v.strip().strip('"').strip("'")
    return ""


def _resolve_test_db_url() -> str:
    explicit = os.environ.get("TEST_DATABASE_URL", "").strip()
    if explicit:
        url = make_url(explicit)
    else:
        base_raw = (os.environ.get("DATABASE_URL") or _read_dotenv_value(BACKEND_DIR / ".env", "DATABASE_URL")).strip()
        if not base_raw:
            raise RuntimeError(
                "TEST_DATABASE_URL is required to run pytest (e.g., TEST_DATABASE_URL=postgresql+asyncpg://.../<db>_test)."
            )
        base_url = make_url(base_raw)
        test_db_name = base_url.database if (base_url.database or "").endswith("_test") else f"{base_url.database or 'app'}_test"
        url = base_url.set(database=test_db_name)

    if not (url.database or "").endswith("_test"):
        raise RuntimeError(f"Refusing to run destructive test fixture on non-test database: {url.database!r}")
    return url.render_as_string(hide_password=False)


TEST_DB_URL = _resolve_test_db_url()
TEST_STORAGE_DIR = tempfile.mkdtemp(prefix="keepsake_test_storage_")

os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = TEST_DB_URL
os.environ["AUTH_PROVIDER"] = "local"
os.environ["STORAGE_PROVIDER"] = "local"
os.environ["PAYMENTS_PROVIDER"] = "mock"
os.environ["LOCAL_JWT_SECRET"] = "test-local-jwt-secret-key-at-least-32-bytes"
os.environ["MEDIA_SIGNING_SECRET"] = "test-media-signing-secret-key-at-least-32-bytes"
os.environ["LOCAL_STORAGE_DIR"] = TEST_STORAGE_DIR
os.environ["PDF_SERVICE_URL"] = "http://pdf-internal"
os.environ.setdefault("PDF_BROWSER_EXECUTABLE", "/usr/bin/google-chrome")

import httpx  # noqa: E402
import pytest  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.database import Base, engine  # noqa: E402
from app.services import pdf_renderer  # noqa: E402
from pdf_service.main import app as pdf_service_app  # noqa: E402

get_settings.cache_clear()
settings = get_settings()
settings.local_storage_dir = Path(TEST_STORAGE_DIR)


@pytest.fixture(autouse=True)
def route_pdf_service_via_asgi(monkeypatch):
    """Route backend -> PDF_SERVICE_URL calls straight to the internal pdf_service ASGI app in tests."""
    real_async_client = httpx.AsyncClient

    def _client_factory(*args, **kwargs):
        kwargs.setdefault("transport", httpx.ASGITransport(app=pdf_service_app))
        return real_async_client(*args, **kwargs)

    monkeypatch.setattr(pdf_renderer.httpx, "AsyncClient", _client_factory)


@pytest.fixture(autouse=True)
async def reset_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
