import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, get_settings
from app.database import get_db
from app.models import Book, PdfExportJob, User
from app.schemas import PdfJobOut
from app.services.analytics import track_event
from app.services.auth import get_current_user
from app.services.entitlements import has_printable_bundle, has_watermark_removal
from app.services.pdf_renderer import compute_export_page_count, render_pdf_bytes_for_job
from app.services.storage import mint_pdf_download_token, verify_pdf_download_token

router = APIRouter(prefix="/api", tags=["pdf"])
logger = logging.getLogger(__name__)

MAX_PDF_JOBS_PER_HOUR = 10


def _serialize_job(job: PdfExportJob, user_id: uuid.UUID, settings: Settings) -> PdfJobOut:
    download_url = None
    if job.status == "completed":
        token = mint_pdf_download_token(job.id, user_id, settings)
        download_url = f"/api/pdf/download/{token}"
    return PdfJobOut(
        id=job.id,
        book_id=job.book_id,
        job_type=job.job_type,
        status=job.status,
        page_count=job.page_count,
        file_size_bytes=job.file_size_bytes,
        error_message=job.error_message,
        download_url=download_url,
        created_at=job.created_at,
        completed_at=job.completed_at,
    )


async def _require_entitled_book_owner(
    book_id: uuid.UUID,
    user: User,
    job_type: str,
    db: AsyncSession,
) -> Book:
    res = await db.execute(select(Book).where(Book.id == book_id))
    book = res.scalar_one_or_none()
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory book not found.")
    if book.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the book creator can export PDFs.")

    if job_type == "printable_bundle":
        if not await has_printable_bundle(db, book.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Printable pack requires the Printable Bundle or Complete Bundle upgrade.",
            )
    else:
        if not await has_watermark_removal(db, book.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="High-resolution PDF export requires the Watermark Removal + PDF or Complete Bundle upgrade.",
            )
    return book


async def _create_export_job(
    book_id: uuid.UUID,
    job_type: str,
    current_user: User,
    db: AsyncSession,
    settings: Settings,
) -> PdfJobOut:
    book = await _require_entitled_book_owner(book_id, current_user, job_type, db)

    one_hour_ago = datetime.now(timezone.utc) - timedelta(hours=1)
    recent_count_res = await db.execute(
        select(func.count(PdfExportJob.id)).where(
            PdfExportJob.book_id == book_id,
            PdfExportJob.created_at >= one_hour_ago,
        )
    )
    if (recent_count_res.scalar_one() or 0) >= MAX_PDF_JOBS_PER_HOUR:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Hourly export limit reached for this book. Please download an existing export or wait.",
        )

    page_count = await compute_export_page_count(db, book, job_type)
    job = PdfExportJob(
        book_id=book_id,
        user_id=current_user.id,
        job_type=job_type,
        status="completed",
        storage_key=None,
        page_count=page_count,
        completed_at=datetime.now(timezone.utc),
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    return _serialize_job(job, current_user.id, settings)


@router.post("/books/{book_id}/pdf", response_model=PdfJobOut, status_code=status.HTTP_202_ACCEPTED)
async def request_pdf_export(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PdfJobOut:
    return await _create_export_job(book_id, "book", current_user, db, settings)


@router.get("/books/{book_id}/pdf", response_model=list[PdfJobOut])
async def list_pdf_exports(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[PdfJobOut]:
    await _require_entitled_book_owner(book_id, current_user, "book", db)
    res = await db.execute(
        select(PdfExportJob)
        .where(
            PdfExportJob.book_id == book_id,
            PdfExportJob.user_id == current_user.id,
            PdfExportJob.job_type == "book",
        )
        .order_by(PdfExportJob.created_at.desc())
        .limit(10)
    )
    return [_serialize_job(j, current_user.id, settings) for j in res.scalars().all()]


@router.post("/books/{book_id}/printables", response_model=PdfJobOut, status_code=status.HTTP_202_ACCEPTED)
async def request_printable_export(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PdfJobOut:
    return await _create_export_job(book_id, "printable_bundle", current_user, db, settings)


@router.get("/books/{book_id}/printables", response_model=list[PdfJobOut])
async def list_printable_exports(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[PdfJobOut]:
    await _require_entitled_book_owner(book_id, current_user, "printable_bundle", db)
    res = await db.execute(
        select(PdfExportJob)
        .where(
            PdfExportJob.book_id == book_id,
            PdfExportJob.user_id == current_user.id,
            PdfExportJob.job_type == "printable_bundle",
        )
        .order_by(PdfExportJob.created_at.desc())
        .limit(10)
    )
    return [_serialize_job(j, current_user.id, settings) for j in res.scalars().all()]


@router.get("/pdf/download/{token}")
async def download_pdf(
    token: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    job_id, token_user_id = verify_pdf_download_token(token, settings)
    if token_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Download link does not belong to you.")

    job_res = await db.execute(select(PdfExportJob).where(PdfExportJob.id == job_id))
    job = job_res.scalar_one_or_none()
    if job is None or job.status != "completed":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Completed PDF export not found.")

    book = await _require_entitled_book_owner(job.book_id, current_user, job.job_type, db)

    try:
        pdf_bytes, page_count = await render_pdf_bytes_for_job(db, book, job.job_type, settings)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("On-the-fly PDF generation failed for job %s", job.id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not generate PDF right now. Please try again.",
        ) from exc

    job.page_count = page_count
    job.file_size_bytes = len(pdf_bytes)
    await db.commit()

    event_name = "printable_downloaded" if job.job_type == "printable_bundle" else "pdf_downloaded"
    await track_event(db, event_name, user_id=current_user.id, book_id=book.id, properties={"job_id": str(job.id)})

    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", book.title).strip("-").lower() or "keepsake-book"
    suffix = "-printables" if job.job_type == "printable_bundle" else ""
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_slug}{suffix}.pdf"',
            "Cache-Control": "private, no-store",
        },
    )
