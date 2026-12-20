import hmac
import os
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Response, status
from playwright.async_api import async_playwright
from pydantic import BaseModel, Field

MAX_HTML_BYTES = 25 * 1024 * 1024  # 25 MB (covers base64-embedded book photos)

app = FastAPI(
    title="Keepsake PDF Service",
    description="Internal stateless HTML-to-PDF renderer powered by Playwright",
    version="0.1.0",
)


class RenderRequest(BaseModel):
    html: str = Field(min_length=1)
    landscape: bool = True
    format: Literal["A4", "Letter"] = "A4"


def _verify_internal_secret(provided: str | None) -> None:
    expected = os.environ.get("PDF_SERVICE_SECRET", "").strip()
    if not expected:
        return
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid internal service secret.",
        )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "pdf"}


@app.post("/render")
async def render_pdf(
    payload: RenderRequest,
    x_internal_secret: str | None = Header(default=None, alias="X-Internal-Secret"),
) -> Response:
    _verify_internal_secret(x_internal_secret)

    if len(payload.html.encode("utf-8")) > MAX_HTML_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="HTML payload exceeds maximum allowed size.",
        )

    launch_kwargs: dict = {"args": ["--no-sandbox", "--disable-dev-shm-usage"]}
    browser_exe = os.environ.get("PDF_BROWSER_EXECUTABLE", "").strip()
    if browser_exe and Path(browser_exe).exists():
        launch_kwargs["executable_path"] = browser_exe

    async with async_playwright() as p:
        browser = await p.chromium.launch(**launch_kwargs)
        try:
            page = await browser.new_page()
            await page.set_content(payload.html, wait_until="load")
            pdf_bytes = await page.pdf(
                format=payload.format,
                landscape=payload.landscape,
                print_background=True,
                prefer_css_page_size=True,
            )
        finally:
            await browser.close()

    return Response(content=pdf_bytes, media_type="application/pdf")
