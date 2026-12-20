from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, get_settings
from app.database import get_db
from app.models import ContributionPhoto
from app.services.entitlements import has_watermark_removal
from app.services.storage import fetch_object, verify_media_token
from app.services.watermark import apply_watermark

router = APIRouter(prefix="/api", tags=["media"])


@router.get("/media/{token}")
async def serve_signed_media(
    token: str,
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    photo_id, variant = verify_media_token(token, settings)

    result = await db.execute(select(ContributionPhoto).where(ContributionPhoto.id == photo_id))
    photo = result.scalar_one_or_none()
    if photo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found.")

    # Belt-and-suspenders check: never serve an original asset if the book is unpaid.
    if variant == "original":
        is_paid = await has_watermark_removal(db, photo.book_id)
        if not is_paid:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Original unwatermarked media requires an active watermark-removal entitlement.",
            )

    raw_bytes = await fetch_object(photo.original_key, "original", settings)
    if variant == "original":
        return Response(
            content=raw_bytes,
            media_type=photo.mime_type or "image/jpeg",
            headers={
                "Cache-Control": "private, max-age=300",
                "X-Watermarked": "false",
            },
        )

    watermarked_bytes = await run_in_threadpool(apply_watermark, raw_bytes)
    return Response(
        content=watermarked_bytes,
        media_type="image/jpeg",
        headers={
            "Cache-Control": "private, max-age=3600",
            "X-Watermarked": "true",
        },
    )
