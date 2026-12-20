import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import Settings, get_settings
from app.database import get_db
from app.models import Book, BookPage, Contribution, ContributionPhoto, User
from app.schemas import (
    BatchPageUpdateRequest,
    BookCapabilities,
    BookCreate,
    BookDetailOut,
    BookPageOut,
    BookSummaryOut,
    BookUpdate,
    ContributionOut,
    CreateCollagePageRequest,
    PageReorderRequest,
    PhotoOut,
    UpdatePageLayoutRequest,
)
from app.services.auth import get_current_user
from app.services.analytics import track_event
from app.services.entitlements import SKU_CATALOG, get_book_capabilities, has_watermark_removal
from app.services.layout_engine import (
    ALL_THEMES,
    COVER_STYLE_OPTIONS,
    DECORATION_OPTIONS,
    FONT_OPTIONS,
    FRAME_OPTIONS,
    FREE_THEMES,
    OCCASION_PROFILES,
    OCCASIONS,
    PAPER_TEXTURES,
    SCRAPBOOK_DESIGNS,
    STICKER_ICONS,
    THEMES_BY_ID,
    regenerate_book_pages,
    resolve_pages_for_client,
)
from app.services.storage import delete_object, mint_media_token

router = APIRouter(prefix="/api", tags=["books"])

FREE_THEME_IDS = {t["id"] for t in FREE_THEMES}
PREMIUM_FONT_IDS = {f["id"] for f in FONT_OPTIONS if f["is_premium"]}
PREMIUM_DECORATION_IDS = {d["id"] for d in DECORATION_OPTIONS if d["is_premium"]}
PREMIUM_COVER_STYLES = {c["id"] for c in COVER_STYLE_OPTIONS if c["is_premium"]}


def serialize_contribution(
    contrib: Contribution,
    watermark_free: bool,
    settings: Settings,
    can_edit: bool,
) -> ContributionOut:
    variant = "original" if watermark_free else "watermarked"
    photos = [
        PhotoOut(
            id=photo.id,
            url=f"/api/media/{mint_media_token(photo.id, variant, settings)}",  # type: ignore[arg-type]
            caption=photo.caption,
            width=photo.width,
            height=photo.height,
            watermarked=not watermark_free,
            sort_order=photo.sort_order,
        )
        for photo in contrib.photos
    ]
    return ContributionOut(
        id=contrib.id,
        book_id=contrib.book_id,
        author_id=contrib.author_id,
        author_name=contrib.author_name,
        relationship_label=contrib.relationship_label,
        kind=contrib.kind,
        title=contrib.title,
        body=contrib.body,
        memory_when_where=contrib.memory_when_where,
        song_memory=contrib.song_memory,
        sticker_icon=contrib.sticker_icon,
        sort_order=contrib.sort_order,
        is_hidden=contrib.is_hidden,
        created_at=contrib.created_at,
        updated_at=contrib.updated_at,
        photos=photos,
        can_edit=can_edit,
    )


async def _get_owned_book(
    book_id: uuid.UUID,
    user: User,
    db: AsyncSession,
    load_children: bool = False,
) -> Book:
    stmt = select(Book).where(Book.id == book_id)
    if load_children:
        stmt = stmt.options(
            selectinload(Book.contributions).selectinload(Contribution.photos),
            selectinload(Book.pages),
        ).execution_options(populate_existing=True)
    result = await db.execute(stmt)
    book = result.scalar_one_or_none()
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory book not found.")
    if book.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not own this memory book.")
    return book


def _validate_theme(theme_id: str, can_use_premium: bool) -> str:
    if theme_id not in THEMES_BY_ID:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown theme ID.")
    if theme_id not in FREE_THEME_IDS and not can_use_premium:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Selected theme requires the Premium Themes Pack or Complete Bundle.",
        )
    return theme_id


@router.get("/meta/catalog")
async def get_catalog() -> dict:
    return {
        "themes": ALL_THEMES,
        "fonts": FONT_OPTIONS,
        "decorations": DECORATION_OPTIONS,
        "cover_styles": COVER_STYLE_OPTIONS,
        "occasions": OCCASIONS,
        "occasion_profiles": OCCASION_PROFILES,
        "scrapbook_designs": SCRAPBOOK_DESIGNS,
        "frame_styles": FRAME_OPTIONS,
        "paper_textures": PAPER_TEXTURES,
        "sticker_icons": STICKER_ICONS,
        "skus": [
            {
                "sku": s.sku,
                "name": s.name,
                "description": s.description,
                "price_inr": s.price_inr,
                "grants": list(s.grants),
            }
            for s in SKU_CATALOG.values()
        ],
    }


@router.get("/books", response_model=list[BookSummaryOut])
async def list_my_books(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[BookSummaryOut]:
    result = await db.execute(
        select(Book)
        .options(
            selectinload(Book.contributions).selectinload(Contribution.photos),
            selectinload(Book.pages),
        )
        .where(Book.owner_id == current_user.id)
        .order_by(Book.updated_at.desc())
    )
    books = list(result.scalars().all())
    summaries: list[BookSummaryOut] = []
    for book in books:
        caps = await get_book_capabilities(db, book.id)
        visible_contribs = [c for c in book.contributions if not c.is_hidden]
        photo_count = sum(len(c.photos) for c in visible_contribs)
        summaries.append(
            BookSummaryOut(
                id=book.id,
                title=book.title,
                recipient_name=book.recipient_name,
                occasion=book.occasion,
                description=book.description,
                theme_id=book.theme_id,
                cover_config=book.cover_config or {},
                editor_config=book.editor_config or {},
                invite_token=book.invite_token,
                is_public_preview=book.is_public_preview,
                status=book.status,
                watermark_enabled=not caps["watermark_free"],
                capabilities=BookCapabilities(**caps),
                contribution_count=len(visible_contribs),
                photo_count=photo_count,
                page_count=len(book.pages),
                created_at=book.created_at,
                updated_at=book.updated_at,
            )
        )
    return summaries


@router.post("/books", response_model=BookDetailOut, status_code=status.HTTP_201_CREATED)
async def create_book(
    payload: BookCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BookDetailOut:
    theme_id = _validate_theme(payload.theme_id, can_use_premium=False)
    if payload.cover_config.cover_style in PREMIUM_COVER_STYLES or payload.cover_config.badge_text:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Custom cover styles require the Custom Cover Upgrade or Complete Bundle.",
        )

    book = Book(
        owner_id=current_user.id,
        title=payload.title.strip(),
        recipient_name=(payload.recipient_name or "").strip(),
        occasion=payload.occasion,
        description=payload.description.strip() if payload.description else None,
        theme_id=theme_id,
        cover_config=payload.cover_config.model_dump(),
        editor_config={"font_id": "albert", "decoration_id": "none", "text_align": "left"},
        invite_token=secrets.token_urlsafe(18),
    )
    db.add(book)
    await db.commit()
    await db.refresh(book)

    pages = await regenerate_book_pages(db, book)
    await track_event(
        db,
        "book_created",
        user_id=current_user.id,
        book_id=book.id,
        properties={"occasion": book.occasion, "theme_id": book.theme_id},
    )
    resolved_pages = await resolve_pages_for_client(db, book.id, pages, False, settings)

    return BookDetailOut(
        id=book.id,
        title=book.title,
        recipient_name=book.recipient_name,
        occasion=book.occasion,
        description=book.description,
        theme_id=book.theme_id,
        cover_config=book.cover_config or {},
        editor_config=book.editor_config or {},
        invite_token=book.invite_token,
        is_public_preview=book.is_public_preview,
        status=book.status,
        watermark_enabled=True,
        capabilities=BookCapabilities(),
        contribution_count=0,
        photo_count=0,
        page_count=len(resolved_pages),
        created_at=book.created_at,
        updated_at=book.updated_at,
        contributions=[],
        pages=[BookPageOut(**p) for p in resolved_pages],
    )


@router.get("/books/{book_id}", response_model=BookDetailOut)
async def get_book_detail(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BookDetailOut:
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    caps = await get_book_capabilities(db, book.id)
    wm_free = caps["watermark_free"]
    pages = book.pages
    if not pages:
        pages = await regenerate_book_pages(db, book)

    resolved_pages = await resolve_pages_for_client(db, book.id, pages, wm_free, settings)
    visible_contribs = [c for c in book.contributions if not c.is_hidden]
    photo_count = sum(len(c.photos) for c in visible_contribs)

    return BookDetailOut(
        id=book.id,
        title=book.title,
        recipient_name=book.recipient_name,
        occasion=book.occasion,
        description=book.description,
        theme_id=book.theme_id,
        cover_config=book.cover_config or {},
        editor_config=book.editor_config or {},
        invite_token=book.invite_token,
        is_public_preview=book.is_public_preview,
        status=book.status,
        watermark_enabled=not wm_free,
        capabilities=BookCapabilities(**caps),
        contribution_count=len(visible_contribs),
        photo_count=photo_count,
        page_count=len(resolved_pages),
        created_at=book.created_at,
        updated_at=book.updated_at,
        contributions=[serialize_contribution(c, wm_free, settings, True) for c in book.contributions],
        pages=[BookPageOut(**p) for p in resolved_pages],
    )


@router.patch("/books/{book_id}", response_model=BookDetailOut)
async def update_book(
    book_id: uuid.UUID,
    payload: BookUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BookDetailOut:
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    caps = await get_book_capabilities(db, book.id)

    if payload.title is not None:
        book.title = payload.title.strip()
    if payload.recipient_name is not None:
        book.recipient_name = payload.recipient_name.strip()
    if payload.occasion is not None:
        book.occasion = payload.occasion
    if payload.description is not None:
        book.description = payload.description.strip() or None
    if payload.theme_id is not None:
        book.theme_id = _validate_theme(payload.theme_id, can_use_premium=caps["premium_themes"])
    if payload.cover_config is not None:
        if (payload.cover_config.cover_style in PREMIUM_COVER_STYLES or payload.cover_config.badge_text) and not caps["custom_cover"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Custom cover styles require the Custom Cover Upgrade or Complete Bundle.",
            )
        book.cover_config = payload.cover_config.model_dump()
    if payload.editor_config is not None:
        if payload.editor_config.font_id in PREMIUM_FONT_IDS and not caps["premium_themes"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Premium typography requires the Premium Themes Pack or Complete Bundle.",
            )
        if payload.editor_config.decoration_id in PREMIUM_DECORATION_IDS and not caps["decoration_pack"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Decorations require the Decoration & Sticker Pack or Complete Bundle.",
            )
        book.editor_config = payload.editor_config.model_dump()
    if payload.is_public_preview is not None:
        book.is_public_preview = payload.is_public_preview
    if payload.status is not None:
        book.status = payload.status

    await db.commit()
    await db.refresh(book)

    # Update cover and roll_call metadata in-place so custom page ordering and custom collages are preserved.
    cover_page = next((p for p in book.pages if p.layout_type == "cover"), None)
    if cover_page is not None:
        cover_page.payload = {
            **(cover_page.payload or {}),
            "title": book.title,
            "recipient_name": book.recipient_name,
            "occasion": book.occasion,
            "description": book.description or "",
            "theme_id": book.theme_id,
            "cover_config": book.cover_config or {},
            "editor_config": book.editor_config or {},
        }
        roll_page = next((p for p in book.pages if p.layout_type == "roll_call"), None)
        if roll_page is not None:
            roll_page.payload = {
                **(roll_page.payload or {}),
                "recipient_name": book.recipient_name,
                "compiled_by": (book.cover_config or {}).get("compiled_by", ""),
            }
        await db.commit()
    else:
        await regenerate_book_pages(db, book)

    return await get_book_detail(book_id, current_user, db, settings)


@router.post("/books/{book_id}/regenerate-invite", response_model=BookSummaryOut)
async def regenerate_invite_link(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BookSummaryOut:
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    book.invite_token = secrets.token_urlsafe(18)
    await db.commit()
    await db.refresh(book)
    caps = await get_book_capabilities(db, book.id)
    visible_contribs = [c for c in book.contributions if not c.is_hidden]
    return BookSummaryOut(
        id=book.id,
        title=book.title,
        recipient_name=book.recipient_name,
        occasion=book.occasion,
        description=book.description,
        theme_id=book.theme_id,
        cover_config=book.cover_config or {},
        editor_config=book.editor_config or {},
        invite_token=book.invite_token,
        is_public_preview=book.is_public_preview,
        status=book.status,
        watermark_enabled=not caps["watermark_free"],
        capabilities=BookCapabilities(**caps),
        contribution_count=len(visible_contribs),
        photo_count=sum(len(c.photos) for c in visible_contribs),
        page_count=len(book.pages),
        created_at=book.created_at,
        updated_at=book.updated_at,
    )


@router.post("/books/{book_id}/generate-pages", response_model=list[BookPageOut])
async def generate_pages(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[BookPageOut]:
    book = await _get_owned_book(book_id, current_user, db)
    pages = await regenerate_book_pages(db, book)
    wm_free = await has_watermark_removal(db, book.id)
    resolved = await resolve_pages_for_client(db, book.id, pages, wm_free, settings)
    return [BookPageOut(**p) for p in resolved]


@router.put("/books/{book_id}/pages/reorder", response_model=list[BookPageOut])
async def reorder_pages(
    book_id: uuid.UUID,
    payload: PageReorderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[BookPageOut]:
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    pages_by_id = {p.id: p for p in book.pages}
    if set(payload.page_ids) != set(pages_by_id.keys()) or len(payload.page_ids) != len(pages_by_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reorder list must contain every page ID of this book exactly once.",
        )

    cover_page = next((p for p in book.pages if p.layout_type == "cover"), None)
    if cover_page and payload.page_ids[0] != cover_page.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The cover page must remain page 1.",
        )

    for idx, pid in enumerate(payload.page_ids, start=1):
        pages_by_id[pid].page_number = idx

    await db.commit()
    ordered_pages = sorted(book.pages, key=lambda p: p.page_number)
    wm_free = await has_watermark_removal(db, book.id)
    resolved = await resolve_pages_for_client(db, book.id, ordered_pages, wm_free, settings)
    return [BookPageOut(**p) for p in resolved]


@router.post("/books/{book_id}/pages/collage", response_model=BookPageOut, status_code=status.HTTP_201_CREATED)
async def create_collage_page(
    book_id: uuid.UUID,
    payload: CreateCollagePageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BookPageOut:
    """Create a custom multi-photo collage page from photos belonging to this book."""
    book = await _get_owned_book(book_id, current_user, db, load_children=True)

    photo_res = await db.execute(
        select(ContributionPhoto).where(
            ContributionPhoto.book_id == book.id,
            ContributionPhoto.id.in_(payload.photo_ids),
        )
    )
    found_ids = {p.id for p in photo_res.scalars().all()}
    if len(found_ids) != len(set(payload.photo_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All selected photos must belong to this memory book.",
        )

    collage_payload: dict = {
        "items": [
            {
                "contribution_id": "custom-collage",
                "author_name": current_user.display_name,
                "relationship_label": "Book Creator",
                "title": payload.title.strip() if payload.title else None,
                "body": payload.caption.strip(),
                "kind": "collage",
                "photo_ids": [str(pid) for pid in payload.photo_ids],
            }
        ]
    }
    if payload.frame_style:
        collage_payload["frame_style"] = payload.frame_style
    if payload.photo_layout:
        collage_payload["photo_layout"] = {k: v.model_dump() for k, v in payload.photo_layout.items()}

    next_num = max((p.page_number for p in book.pages), default=0) + 1
    page = BookPage(
        book_id=book.id,
        page_number=next_num,
        layout_type=payload.layout_type,
        payload=collage_payload,
    )
    db.add(page)
    await db.commit()
    await db.refresh(page)

    wm_free = await has_watermark_removal(db, book.id)
    resolved = await resolve_pages_for_client(db, book.id, [page], wm_free, settings)
    return BookPageOut(**resolved[0])


async def _apply_page_patch(
    book: Book,
    page: BookPage,
    payload: UpdatePageLayoutRequest,
    db: AsyncSession,
) -> None:
    """Apply layout, frame, paper, sticker, text-box, item, and cover edits to a single page."""
    if payload.layout_type is not None:
        if page.layout_type == "cover" and payload.layout_type != "cover":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cover page layout cannot be changed.")
        if page.layout_type != "cover" and payload.layout_type != "cover":
            page.layout_type = payload.layout_type

    new_payload = dict(page.payload or {})
    if payload.frame_style is not None:
        new_payload["frame_style"] = payload.frame_style
    if payload.paper_texture is not None:
        new_payload["paper_texture"] = payload.paper_texture
    if payload.paper_tint is not None:
        new_payload["paper_tint"] = payload.paper_tint
    if payload.heading_font is not None:
        new_payload["heading_font"] = payload.heading_font
    if payload.text_align is not None:
        new_payload["text_align"] = payload.text_align
    if payload.stickers is not None:
        new_payload["stickers"] = [s.model_dump() for s in payload.stickers]
    if payload.text_boxes is not None:
        new_payload["text_boxes"] = [tb.model_dump() for tb in payload.text_boxes]
    if payload.photo_layout is not None:
        new_payload["photo_layout"] = {k: v.model_dump() for k, v in payload.photo_layout.items()}

    if payload.items_edits is not None and isinstance(new_payload.get("items"), list):
        items = [dict(it) for it in new_payload["items"]]
        edits_by_id = {e.contribution_id: e for e in payload.items_edits}
        for idx_it, it in enumerate(items):
            edit = edits_by_id.get(str(it.get("contribution_id")))
            if edit is None and len(items) == 1 and len(payload.items_edits) == 1 and idx_it == 0:
                edit = payload.items_edits[0]
            if edit is None:
                continue
            if edit.title is not None:
                it["title"] = edit.title.strip() or None
            if edit.body is not None:
                it["body"] = edit.body
            if edit.author_name is not None and edit.author_name.strip():
                it["author_name"] = edit.author_name.strip()
            if edit.relationship_label is not None:
                it["relationship_label"] = edit.relationship_label.strip() or None
            if edit.memory_when_where is not None:
                it["memory_when_where"] = edit.memory_when_where.strip() or None
            if edit.song_memory is not None:
                it["song_memory"] = edit.song_memory.strip() or None
            if edit.sticker_icon is not None:
                it["sticker_icon"] = edit.sticker_icon.strip() or None
            if edit.photo_angles is not None:
                it["photo_angles"] = edit.photo_angles
            if edit.photo_captions is not None:
                it["photo_captions"] = edit.photo_captions
        new_payload["items"] = items

    if payload.cover_edits is not None and page.layout_type == "cover":
        ce = payload.cover_edits
        cover_cfg = dict(book.cover_config or {})
        if ce.title is not None and ce.title.strip():
            book.title = ce.title.strip()
            new_payload["title"] = book.title
        if ce.recipient_name is not None:
            book.recipient_name = ce.recipient_name.strip()
            new_payload["recipient_name"] = book.recipient_name
        if ce.subtitle is not None:
            cover_cfg["subtitle"] = ce.subtitle.strip()
        if ce.dedication is not None:
            cover_cfg["dedication"] = ce.dedication.strip()
        if ce.compiled_by is not None:
            cover_cfg["compiled_by"] = ce.compiled_by.strip()
        if ce.milestone_date is not None:
            cover_cfg["milestone_date"] = ce.milestone_date.strip()
        if ce.cover_photo_id is not None:
            cover_cfg["cover_photo_id"] = ce.cover_photo_id or None
        if ce.badge_text is not None:
            caps = await get_book_capabilities(db, book.id)
            if ce.badge_text.strip() and not caps["custom_cover"]:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Custom cover badges require the Custom Cover Upgrade or Complete Bundle.",
                )
            cover_cfg["badge_text"] = ce.badge_text.strip()
        book.cover_config = cover_cfg
        new_payload["cover_config"] = cover_cfg
        if ce.cover_photo_id == "":
            new_payload.pop("cover_photo", None)
        roll_page = next((p for p in book.pages if p.layout_type == "roll_call"), None)
        if roll_page is not None:
            roll_page.payload = {
                **(roll_page.payload or {}),
                "recipient_name": book.recipient_name,
                "compiled_by": cover_cfg.get("compiled_by", ""),
            }

    page.payload = new_payload


@router.put("/books/{book_id}/pages/batch", response_model=list[BookPageOut])
async def batch_update_pages(
    book_id: uuid.UUID,
    payload: BatchPageUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[BookPageOut]:
    """Flush multiple edited pages in one single batched request (used by manual Save and exit keepalive sync)."""
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    pages_by_id = {p.id: p for p in book.pages}
    for item in payload.pages:
        page = pages_by_id.get(item.page_id)
        if page is None:
            continue
        await _apply_page_patch(book, page, item, db)

    await db.commit()
    ordered_pages = sorted(book.pages, key=lambda p: p.page_number)
    wm_free = await has_watermark_removal(db, book.id)
    resolved = await resolve_pages_for_client(db, book.id, ordered_pages, wm_free, settings)
    return [BookPageOut(**p) for p in resolved]


@router.patch("/books/{book_id}/pages/{page_id}", response_model=BookPageOut)
async def update_page_layout(
    book_id: uuid.UUID,
    page_id: uuid.UUID,
    payload: UpdatePageLayoutRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BookPageOut:
    """Update layout, frame style, paper texture, placed stickers, or text/photo edits on a book page."""
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    page = next((p for p in book.pages if p.id == page_id), None)
    if page is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book page not found.")

    await _apply_page_patch(book, page, payload, db)
    await db.commit()
    await db.refresh(page)

    wm_free = await has_watermark_removal(db, book.id)
    resolved = await resolve_pages_for_client(db, book.id, [page], wm_free, settings)
    return BookPageOut(**resolved[0])


@router.delete("/books/{book_id}/pages/{page_id}", response_model=list[BookPageOut])
async def delete_page(
    book_id: uuid.UUID,
    page_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[BookPageOut]:
    """Delete a non-cover page and renumber remaining pages (keeps underlying contributor photos/memories)."""
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    page = next((p for p in book.pages if p.id == page_id), None)
    if page is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book page not found.")
    if page.layout_type == "cover":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The cover page cannot be deleted.")

    await db.delete(page)
    await db.flush()

    remaining = sorted((p for p in book.pages if p.id != page_id), key=lambda p: p.page_number)
    for idx, pg in enumerate(remaining, start=1):
        pg.page_number = idx

    await db.commit()
    wm_free = await has_watermark_removal(db, book.id)
    resolved = await resolve_pages_for_client(db, book.id, remaining, wm_free, settings)
    return [BookPageOut(**p) for p in resolved]


@router.delete("/books/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_book(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    book = await _get_owned_book(book_id, current_user, db, load_children=True)
    for contrib in book.contributions:
        for photo in contrib.photos:
            await delete_object(photo.original_key, "original", settings)
    await db.delete(book)
    await db.commit()
