import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import Settings, get_settings
from app.database import get_db
from app.models import Book, Contribution, ContributionPhoto, User
from app.routers.books import serialize_contribution
from app.schemas import (
    BookPageOut,
    ContributionCreate,
    ContributionOut,
    ContributionUpdate,
    PhotoOut,
    PublicBookInviteOut,
)
from app.services.analytics import track_event
from app.services.auth import get_current_user, get_optional_user
from app.services.entitlements import has_watermark_removal
from app.services.layout_engine import regenerate_book_pages, resolve_pages_for_client
from app.services.storage import delete_object, mint_media_token, store_object
from app.services.watermark import process_original_image

router = APIRouter(prefix="/api", tags=["contributions"])

MAX_PHOTOS_PER_CONTRIBUTION = 8


@router.get("/invite/{invite_token}", response_model=PublicBookInviteOut)
async def get_public_invite_view(
    invite_token: str,
    current_user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PublicBookInviteOut:
    """Public read-only book & invite view: no login required to view."""
    result = await db.execute(
        select(Book)
        .options(
            selectinload(Book.contributions).selectinload(Contribution.photos),
            selectinload(Book.pages),
        )
        .where(Book.invite_token == invite_token)
    )
    book = result.scalar_one_or_none()
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation link not found.")

    is_owner = current_user is not None and book.owner_id == current_user.id
    if not book.is_public_preview and not is_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This memory book preview is currently private.",
        )

    pages = book.pages
    if not pages:
        pages = await regenerate_book_pages(db, book)

    wm_free = await has_watermark_removal(db, book.id)
    resolved_pages = await resolve_pages_for_client(db, book.id, pages, wm_free, settings)
    visible_contribs = [c for c in book.contributions if not c.is_hidden]

    await track_event(
        db,
        "preview_viewed",
        user_id=current_user.id if current_user else None,
        book_id=book.id,
        properties={"is_owner": is_owner},
    )

    my_contribs: list[ContributionOut] = []
    if current_user is not None:
        my_contribs = [
            serialize_contribution(c, wm_free, settings, True)
            for c in book.contributions
            if c.author_id == current_user.id
        ]

    return PublicBookInviteOut(
        id=book.id,
        title=book.title,
        recipient_name=book.recipient_name,
        occasion=book.occasion,
        description=book.description,
        theme_id=book.theme_id,
        cover_config=book.cover_config or {},
        editor_config=book.editor_config or {},
        status=book.status,
        watermark_enabled=not wm_free,
        contribution_count=len(visible_contribs),
        photo_count=sum(len(c.photos) for c in visible_contribs),
        pages=[BookPageOut(**p) for p in resolved_pages],
        my_contributions=my_contribs,
        is_owner=is_owner,
    )


@router.post("/invite/{invite_token}/contributions", response_model=ContributionOut, status_code=status.HTTP_201_CREATED)
async def create_contribution(
    invite_token: str,
    payload: ContributionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ContributionOut:
    """Create a memory contribution. Requires login (free account)."""
    result = await db.execute(select(Book).where(Book.invite_token == invite_token))
    book = result.scalar_one_or_none()
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation link not found.")
    if book.status == "archived":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This memory book is archived and no longer accepting contributions.",
        )

    contrib = Contribution(
        book_id=book.id,
        author_id=current_user.id,
        author_name=payload.author_name.strip(),
        relationship_label=payload.relationship_label.strip() if payload.relationship_label else None,
        kind=payload.kind,
        title=payload.title.strip() if payload.title else None,
        body=payload.body.strip(),
        memory_when_where=payload.memory_when_where.strip() if payload.memory_when_where else None,
        song_memory=payload.song_memory.strip() if payload.song_memory else None,
        sticker_icon=payload.sticker_icon.strip() if payload.sticker_icon else None,
    )
    db.add(contrib)
    await db.commit()
    await db.refresh(contrib, attribute_names=["photos"])

    await regenerate_book_pages(db, book)
    await track_event(
        db,
        "contribution_submitted",
        user_id=current_user.id,
        book_id=book.id,
        properties={"kind": contrib.kind},
    )
    wm_free = await has_watermark_removal(db, book.id)
    return serialize_contribution(contrib, wm_free, settings, True)


@router.post("/contributions/{contribution_id}/photos", response_model=PhotoOut, status_code=status.HTTP_201_CREATED)
async def upload_contribution_photo(
    contribution_id: uuid.UUID,
    file: UploadFile = File(...),
    caption: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PhotoOut:
    """Upload a photo to a contribution; validates, saves private original + server-watermarked derivative."""
    result = await db.execute(
        select(Contribution)
        .options(selectinload(Contribution.photos), selectinload(Contribution.book))
        .where(Contribution.id == contribution_id)
    )
    contrib = result.scalar_one_or_none()
    if contrib is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contribution not found.")

    is_author = contrib.author_id == current_user.id
    is_owner = contrib.book.owner_id == current_user.id
    if not (is_author or is_owner):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only upload photos to your own contributions.",
        )

    if len(contrib.photos) >= MAX_PHOTOS_PER_CONTRIBUTION:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"A single contribution can include at most {MAX_PHOTOS_PER_CONTRIBUTION} photos.",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum upload size of {settings.max_upload_bytes // (1024 * 1024)} MB.",
        )

    original_bytes, mime_type, width, height = process_original_image(raw_bytes)
    file_id = uuid.uuid4()
    storage_key = f"{contrib.book_id}/{contrib.id}/{file_id}.jpg"

    await store_object(storage_key, original_bytes, mime_type, "original", settings)

    photo = ContributionPhoto(
        contribution_id=contrib.id,
        book_id=contrib.book_id,
        original_key=storage_key,
        watermarked_key=storage_key,
        caption=caption.strip()[:240] if caption else None,
        width=width,
        height=height,
        mime_type=mime_type,
        sort_order=len(contrib.photos),
    )
    db.add(photo)
    await db.commit()
    await db.refresh(photo)

    await regenerate_book_pages(db, contrib.book)
    wm_free = await has_watermark_removal(db, contrib.book_id)
    variant = "original" if wm_free else "watermarked"
    token = mint_media_token(photo.id, variant, settings)  # type: ignore[arg-type]

    return PhotoOut(
        id=photo.id,
        url=f"/api/media/{token}",
        caption=photo.caption,
        width=photo.width,
        height=photo.height,
        watermarked=not wm_free,
        sort_order=photo.sort_order,
    )


@router.patch("/contributions/{contribution_id}", response_model=ContributionOut)
async def update_contribution(
    contribution_id: uuid.UUID,
    payload: ContributionUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ContributionOut:
    result = await db.execute(
        select(Contribution)
        .options(selectinload(Contribution.photos), selectinload(Contribution.book))
        .where(Contribution.id == contribution_id)
    )
    contrib = result.scalar_one_or_none()
    if contrib is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contribution not found.")

    is_author = contrib.author_id == current_user.id
    is_owner = contrib.book.owner_id == current_user.id
    if not (is_author or is_owner):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own contribution.",
        )

    if (payload.is_hidden is not None or payload.sort_order is not None) and not is_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the book creator can moderate or reorder contributions.",
        )

    if payload.author_name is not None:
        contrib.author_name = payload.author_name.strip()
    if payload.relationship_label is not None:
        contrib.relationship_label = payload.relationship_label.strip() or None
    if payload.kind is not None:
        contrib.kind = payload.kind
    if payload.title is not None:
        contrib.title = payload.title.strip() or None
    if payload.body is not None:
        contrib.body = payload.body.strip()
    if payload.memory_when_where is not None:
        contrib.memory_when_where = payload.memory_when_where.strip() or None
    if payload.song_memory is not None:
        contrib.song_memory = payload.song_memory.strip() or None
    if payload.sticker_icon is not None:
        contrib.sticker_icon = payload.sticker_icon.strip() or None
    if payload.is_hidden is not None:
        contrib.is_hidden = payload.is_hidden
    if payload.sort_order is not None:
        contrib.sort_order = payload.sort_order

    await db.commit()
    await db.refresh(contrib, attribute_names=["photos"])
    await regenerate_book_pages(db, contrib.book)
    wm_free = await has_watermark_removal(db, contrib.book_id)
    return serialize_contribution(contrib, wm_free, settings, True)


@router.delete("/contributions/{contribution_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_contribution(
    contribution_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    result = await db.execute(
        select(Contribution)
        .options(selectinload(Contribution.photos), selectinload(Contribution.book))
        .where(Contribution.id == contribution_id)
    )
    contrib = result.scalar_one_or_none()
    if contrib is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contribution not found.")

    is_author = contrib.author_id == current_user.id
    is_owner = contrib.book.owner_id == current_user.id
    if not (is_author or is_owner):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own contribution.",
        )

    book = contrib.book
    for photo in contrib.photos:
        await delete_object(photo.original_key, "original", settings)

    await db.delete(contrib)
    await db.commit()
    await regenerate_book_pages(db, book)


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_photo(
    photo_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    result = await db.execute(
        select(ContributionPhoto)
        .options(selectinload(ContributionPhoto.contribution).selectinload(Contribution.book))
        .where(ContributionPhoto.id == photo_id)
    )
    photo = result.scalar_one_or_none()
    if photo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found.")

    is_author = photo.contribution.author_id == current_user.id
    is_owner = photo.contribution.book.owner_id == current_user.id
    if not (is_author or is_owner):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not permitted to remove this photo.")

    book = photo.contribution.book
    await delete_object(photo.original_key, "original", settings)
    await db.delete(photo)
    await db.commit()
    await regenerate_book_pages(db, book)
