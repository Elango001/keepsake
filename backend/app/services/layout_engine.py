import uuid
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import Settings
from app.models import Book, BookPage, Contribution, ContributionPhoto
from app.services.storage import mint_media_token

FREE_THEMES = [
    {
        "id": "classic-linen",
        "name": "Classic Linen",
        "description": "Cool archival paper with slate ink and generous breathing room.",
        "paper_bg": "#f7f9fa",
        "accent": "#0d7480",
        "ink": "#1f3038",
        "is_premium": False,
    },
    {
        "id": "slate-journal",
        "name": "Slate Journal",
        "description": "Crisp studio monograph styling with cool blue-grey plates.",
        "paper_bg": "#ecf0f2",
        "accent": "#1d5fbf",
        "ink": "#1f3038",
        "is_premium": False,
    },
    {
        "id": "warm-parchment",
        "name": "Warm Parchment",
        "description": "Soft off-white stationery with deep charcoal captions.",
        "paper_bg": "#f6f4ef",
        "accent": "#2b4c59",
        "ink": "#20282d",
        "is_premium": False,
    },
    {
        "id": "campus-scrapbook",
        "name": "Campus Folio",
        "description": "Structured yearbook grid designed for farewells and group trips.",
        "paper_bg": "#f4f6f8",
        "accent": "#0d7480",
        "ink": "#18242b",
        "is_premium": False,
    },
]

PREMIUM_THEMES = [
    {
        "id": "midnight-velvet",
        "name": "Midnight Velvet",
        "description": "Deep evening navy paper with warm ivory typography and gold rules.",
        "paper_bg": "#18232c",
        "accent": "#d9a95b",
        "ink": "#f5f3ee",
        "is_premium": True,
    },
    {
        "id": "botanical-press",
        "name": "Botanical Press",
        "description": "Soft sage herbarium stock with forest ink for family and anniversary keepsakes.",
        "paper_bg": "#eef3ee",
        "accent": "#2f6b4f",
        "ink": "#1c2c22",
        "is_premium": True,
    },
    {
        "id": "terracotta-folio",
        "name": "Terracotta Folio",
        "description": "Sunlit clay stationery with burnt sienna borders and editorial contrast.",
        "paper_bg": "#f9f1ec",
        "accent": "#b65133",
        "ink": "#2d1f1b",
        "is_premium": True,
    },
    {
        "id": "champagne-edition",
        "name": "Champagne Edition",
        "description": "Warm pearl vellum with bronze hairlines for milestone celebrations.",
        "paper_bg": "#faf6ee",
        "accent": "#8c6a32",
        "ink": "#262119",
        "is_premium": True,
    },
]

ALL_THEMES = FREE_THEMES + PREMIUM_THEMES
THEMES_BY_ID = {t["id"]: t for t in ALL_THEMES}

FONT_OPTIONS = [
    {"id": "albert", "name": "Albert Sans (Clean)", "css": "'Albert Sans', sans-serif", "is_premium": False},
    {"id": "imbue-serif", "name": "Editorial Serif Headings", "css": "'Georgia', 'Times New Roman', serif", "is_premium": True},
    {"id": "typewriter", "name": "Archival Typewriter", "css": "'Courier New', Courier, monospace", "is_premium": True},
]

DECORATION_OPTIONS = [
    {"id": "none", "name": "Clean plates (No ornament)", "is_premium": False},
    {"id": "corner-mounts", "name": "Archival photo corners", "is_premium": True},
    {"id": "tape-strip", "name": "Linen tape strips", "is_premium": True},
    {"id": "double-rule", "name": "Editorial double border", "is_premium": True},
]

COVER_STYLE_OPTIONS = [
    {"id": "standard", "name": "Classic top rule", "is_premium": False},
    {"id": "framed", "name": "Framed keepsake plaque", "is_premium": True},
    {"id": "ribbon", "name": "Edition ribbon seal", "is_premium": True},
]

OCCASIONS = [
    {"id": "birthday", "label": "Birthday"},
    {"id": "farewell", "label": "College Farewell"},
    {"id": "anniversary", "label": "Anniversary"},
    {"id": "family", "label": "Family Memory"},
    {"id": "friendship", "label": "Friendship"},
    {"id": "christmas", "label": "Christmas"},
    {"id": "new_year", "label": "New Year"},
    {"id": "custom", "label": "Custom Occasion"},
]

OCCASION_PROFILES: dict[str, dict[str, Any]] = {
    "birthday": {
        "label": "Birthday",
        "cover_badge": "Birthday Memory Book",
        "default_prompt": "What is your funniest memory together or favorite wish for their year ahead?",
        "paper_texture": "dots",
        "tape_colors": ["#f4c563", "#d4474b"],
    },
    "farewell": {
        "label": "College Farewell",
        "cover_badge": "College Farewell Edition",
        "default_prompt": "Share a hostel, classroom, or late-night moment we will never forget!",
        "paper_texture": "ruled",
        "tape_colors": ["#0f766e", "#f4c563"],
    },
    "anniversary": {
        "label": "Anniversary",
        "cover_badge": "Anniversary Keepsake",
        "default_prompt": "What is your favorite moment with the couple or blessing for their next chapter?",
        "paper_texture": "linen",
        "tape_colors": ["#d4474b", "#e8b4b8"],
    },
    "family": {
        "label": "Family Memory",
        "cover_badge": "Family Archive",
        "default_prompt": "Share a family story, home tradition, or photo from over the years.",
        "paper_texture": "kraft",
        "tape_colors": ["#ab6b24", "#2f6b4f"],
    },
    "friendship": {
        "label": "Friendship",
        "cover_badge": "Friendship Anthology",
        "default_prompt": "When did you know they were a friend for life? Drop a photo or inside joke!",
        "paper_texture": "dots",
        "tape_colors": ["#0f766e", "#f4c563"],
    },
    "christmas": {
        "label": "Christmas",
        "cover_badge": "Christmas Memory Book",
        "default_prompt": "Leave a warm holiday wish, favorite winter memory, or family note under the tree.",
        "paper_texture": "linen",
        "tape_colors": ["#d4474b", "#1f6f55"],
    },
    "new_year": {
        "label": "New Year",
        "cover_badge": "New Year Keepsake",
        "default_prompt": "What was your proudest shared moment this year and your wish for the next one?",
        "paper_texture": "dots",
        "tape_colors": ["#f4c563", "#1d5fbf"],
    },
    "custom": {
        "label": "Custom Occasion",
        "cover_badge": "Special Keepsake Book",
        "default_prompt": "Share a favorite photo, story, or heartfelt note for this special moment!",
        "paper_texture": "linen",
        "tape_colors": ["#ab6b24", "#0f766e"],
    },
}

FRAME_OPTIONS: list[dict[str, str]] = [
    {"id": "polaroid", "name": "Classic Polaroid", "description": "White instant-print border with bottom caption lip"},
    {"id": "washi", "name": "Washi Corners", "description": "Crisp photo held with masking tape strips"},
    {"id": "stamp", "name": "Postage Stamp", "description": "Perforated vintage stamp outline around the memory"},
    {"id": "filmstrip", "name": "35mm Filmstrip", "description": "Classic cinema sprocket border top & bottom"},
    {"id": "torn", "name": "Torn Paper Edge", "description": "Soft hand-torn deckled paper cut"},
    {"id": "pastel", "name": "Playful Pastel Card", "description": "Soft tinted mat border that matches your theme"},
    {"id": "double", "name": "Museum Double Rule", "description": "Archival double hairline keepsake border"},
    {"id": "clean", "name": "Clean Rounded", "description": "Modern borderless rounded snapshot"},
]

PAPER_TEXTURES: list[dict[str, str]] = [
    {"id": "dots", "name": "Confetti Dots"},
    {"id": "ruled", "name": "Notebook Ruled"},
    {"id": "linen", "name": "Linen Grid"},
    {"id": "kraft", "name": "Warm Kraft"},
    {"id": "plain", "name": "Smooth Studio"},
]

STICKER_ICONS: list[dict[str, str]] = [
    {"id": "heart", "label": "Heart", "category": "Love"},
    {"id": "cake", "label": "Birthday Cake", "category": "Party"},
    {"id": "party", "label": "Confetti Popper", "category": "Party"},
    {"id": "flame", "label": "Candle Spark", "category": "Party"},
    {"id": "crown", "label": "Crown", "category": "Party"},
    {"id": "sparkles", "label": "Sparkles", "category": "Magic"},
    {"id": "star", "label": "Gold Star", "category": "Magic"},
    {"id": "zap", "label": "Lightning Bolt", "category": "Magic"},
    {"id": "sun", "label": "Sunshine", "category": "Nature"},
    {"id": "flower", "label": "Pressed Flower", "category": "Nature"},
    {"id": "smile", "label": "Smiley", "category": "Love"},
    {"id": "gift", "label": "Gift Box", "category": "Party"},
    {"id": "camera", "label": "Snapshot", "category": "Memory"},
    {"id": "music", "label": "Favorite Song", "category": "Memory"},
    {"id": "coffee", "label": "Chai / Coffee", "category": "Memory"},
    {"id": "plane", "label": "Travel / Next Chapter", "category": "Memory"},
    {"id": "map-pin", "label": "Place Pin", "category": "Memory"},
    {"id": "moon", "label": "Midnight", "category": "Holiday"},
    {"id": "award", "label": "Milestone Award", "category": "Party"},
    {"id": "bookmark", "label": "Memory Tag", "category": "Memory"},
]

SCRAPBOOK_DESIGNS: list[dict[str, Any]] = [
    {
        "id": "birthday-confetti",
        "occasion": "birthday",
        "name": "Confetti Party Polka",
        "tagline": "Festive polka dots, sunny gold tape & Polaroid party prints",
        "theme_id": "warm-parchment",
        "paper_texture": "dots",
        "paper_tint": "#fff8e8",
        "accent_color": "#d4474b",
        "tape_colors": ["#f4c563", "#d4474b"],
        "frame_style": "polaroid",
        "heading_font": "display",
        "suggested_stickers": ["cake", "party", "sparkles"],
        "cover_subtitle": "Count every happy moment",
    },
    {
        "id": "birthday-photobooth",
        "occasion": "birthday",
        "name": "Retro Photobooth Countdown",
        "tagline": "Classic 35mm cinema strips & handwritten punchy captions",
        "theme_id": "classic-linen",
        "paper_texture": "ruled",
        "paper_tint": "#fbf5ea",
        "accent_color": "#e07a2f",
        "tape_colors": ["#2b1a10", "#f4c563"],
        "frame_style": "filmstrip",
        "heading_font": "handwritten",
        "suggested_stickers": ["camera", "crown", "star"],
        "cover_subtitle": "Captured in snapshots",
    },
    {
        "id": "farewell-notebook",
        "occasion": "farewell",
        "name": "Campus Notebook & Doodles",
        "tagline": "Hostel ruled stationery, chai stamps & washi-taped snapshots",
        "theme_id": "campus-scrapbook",
        "paper_texture": "ruled",
        "paper_tint": "#f4f8fa",
        "accent_color": "#0f766e",
        "tape_colors": ["#0f766e", "#f4c563"],
        "frame_style": "washi",
        "heading_font": "handwritten",
        "suggested_stickers": ["plane", "coffee", "award"],
        "cover_subtitle": "Here is to our next chapter",
    },
    {
        "id": "anniversary-timeline",
        "occasion": "anniversary",
        "name": "Pressed Flowers & Keepsakes",
        "tagline": "Linen stationery, double keepsake borders & romantic blush tape",
        "theme_id": "warm-parchment",
        "paper_texture": "linen",
        "paper_tint": "#fdf5f3",
        "accent_color": "#b8405e",
        "tape_colors": ["#d4474b", "#e8b4b8"],
        "frame_style": "double",
        "heading_font": "display",
        "suggested_stickers": ["heart", "flower", "sparkles"],
        "cover_subtitle": "Then, now & always",
    },
    {
        "id": "family-hearth",
        "occasion": "family",
        "name": "Heritage Kraft & Warm Hearth",
        "tagline": "Warm kraft album stock with torn-paper heirloom photo mounts",
        "theme_id": "warm-parchment",
        "paper_texture": "kraft",
        "paper_tint": "#f5ebdc",
        "accent_color": "#ab6b24",
        "tape_colors": ["#ab6b24", "#2f6b4f"],
        "frame_style": "torn",
        "heading_font": "display",
        "suggested_stickers": ["heart", "flower", "sun"],
        "cover_subtitle": "Stories & recipes from home",
    },
    {
        "id": "friendship-polaroid",
        "occasion": "friendship",
        "name": "Core Memories Polaroid Dump",
        "tagline": "Playful dot-grid pastel cards, music tags & inside-joke stickers",
        "theme_id": "classic-linen",
        "paper_texture": "dots",
        "paper_tint": "#f7f8ff",
        "accent_color": "#e04f7b",
        "tape_colors": ["#0f766e", "#f4c563"],
        "frame_style": "pastel",
        "heading_font": "handwritten",
        "suggested_stickers": ["smile", "music", "zap"],
        "cover_subtitle": "Bestie core memories",
    },
    {
        "id": "christmas-garland",
        "occasion": "christmas",
        "name": "Holiday Garland & Postage",
        "tagline": "Crimson & evergreen tape with perforated holiday stamp frames",
        "theme_id": "classic-linen",
        "paper_texture": "linen",
        "paper_tint": "#f9f5ee",
        "accent_color": "#c93b3f",
        "tape_colors": ["#d4474b", "#1f6f55"],
        "frame_style": "stamp",
        "heading_font": "display",
        "suggested_stickers": ["gift", "sparkles", "star"],
        "cover_subtitle": "Merry wishes under the tree",
    },
    {
        "id": "new-year-sparkler",
        "occasion": "new_year",
        "name": "Midnight Sparkler Yearbook",
        "tagline": "Countdown filmstrips, champagne gold accents & year-in-review dots",
        "theme_id": "slate-journal",
        "paper_texture": "dots",
        "paper_tint": "#eef3f8",
        "accent_color": "#1d5fbf",
        "tape_colors": ["#f4c563", "#1d5fbf"],
        "frame_style": "filmstrip",
        "heading_font": "display",
        "suggested_stickers": ["sparkles", "party", "moon"],
        "cover_subtitle": "Cheers to the year ahead",
    },
    {
        "id": "custom-atelier",
        "occasion": "custom",
        "name": "Open Scrapbook Atelier",
        "tagline": "Clean linen stationery ready for trips, club albums, or solo journals",
        "theme_id": "classic-linen",
        "paper_texture": "linen",
        "paper_tint": "#fbf7ef",
        "accent_color": "#0d7480",
        "tape_colors": ["#ab6b24", "#0f766e"],
        "frame_style": "polaroid",
        "heading_font": "display",
        "suggested_stickers": ["camera", "star", "bookmark"],
        "cover_subtitle": "Moments worth keeping",
    },
]

SCRAPBOOK_DESIGNS_BY_ID: dict[str, dict[str, Any]] = {d["id"]: d for d in SCRAPBOOK_DESIGNS}


def _contrib_item_dict(
    contrib: Contribution,
    photo_ids: list[str],
    title_override: str | None = None,
    body_override: str | None = None,
) -> dict[str, Any]:
    return {
        "contribution_id": str(contrib.id),
        "author_name": contrib.author_name,
        "relationship_label": contrib.relationship_label,
        "title": title_override if title_override is not None else contrib.title,
        "body": body_override if body_override is not None else contrib.body,
        "kind": contrib.kind,
        "memory_when_where": contrib.memory_when_where,
        "song_memory": contrib.song_memory,
        "sticker_icon": contrib.sticker_icon,
        "photo_ids": photo_ids,
    }


async def regenerate_book_pages(db: AsyncSession, book: Book) -> list[BookPage]:
    """Deterministically arrange visible contributions into structured scrapbook pages."""
    result = await db.execute(
        select(Contribution)
        .options(selectinload(Contribution.photos))
        .execution_options(populate_existing=True)
        .where(Contribution.book_id == book.id, Contribution.is_hidden.is_(False))
        .order_by(Contribution.sort_order.asc(), Contribution.created_at.asc())
    )
    contributions = list(result.scalars().all())

    await db.execute(delete(BookPage).where(BookPage.book_id == book.id))

    unique_authors = {c.author_id for c in contributions}
    total_photos = sum(len(c.photos) for c in contributions)

    pages: list[BookPage] = []
    page_num = 1

    pages.append(
        BookPage(
            book_id=book.id,
            page_number=page_num,
            layout_type="cover",
            payload={
                "title": book.title,
                "recipient_name": book.recipient_name,
                "occasion": book.occasion,
                "description": book.description or "",
                "theme_id": book.theme_id,
                "cover_config": book.cover_config or {},
                "editor_config": book.editor_config or {},
                "contributor_count": len(unique_authors),
                "memory_count": len(contributions),
                "photo_count": total_photos,
            },
        )
    )
    page_num += 1

    pending_short_notes: list[Contribution] = []

    def flush_short_notes() -> None:
        nonlocal page_num
        while pending_short_notes:
            pair = pending_short_notes[:2]
            del pending_short_notes[:2]
            layout = "notes_pair" if len(pair) == 2 else "letter_spread"
            pages.append(
                BookPage(
                    book_id=book.id,
                    page_number=page_num,
                    layout_type=layout,
                    payload={"items": [_contrib_item_dict(c, []) for c in pair]},
                )
            )
            page_num += 1

    for contrib in contributions:
        photo_ids = [str(p.id) for p in contrib.photos]
        if not photo_ids:
            if len(contrib.body) <= 260 and contrib.kind != "letter":
                pending_short_notes.append(contrib)
                if len(pending_short_notes) == 2:
                    flush_short_notes()
            else:
                flush_short_notes()
                pages.append(
                    BookPage(
                        book_id=book.id,
                        page_number=page_num,
                        layout_type="letter_spread",
                        payload={"items": [_contrib_item_dict(contrib, [])]},
                    )
                )
                page_num += 1
            continue

        flush_short_notes()
        chunk_size = 4
        for idx in range(0, len(photo_ids), chunk_size):
            chunk = photo_ids[idx : idx + chunk_size]
            if len(chunk) >= 3:
                layout_type = "collage_grid"
            elif len(chunk) == 2:
                layout_type = "collage_two"
            else:
                layout_type = "hero_photo_note"

            cont_title = (
                contrib.title
                if idx == 0
                else (f"{contrib.title} (cont.)" if contrib.title else "")
            )
            pages.append(
                BookPage(
                    book_id=book.id,
                    page_number=page_num,
                    layout_type=layout_type,
                    payload={
                        "items": [
                            _contrib_item_dict(
                                contrib,
                                chunk,
                                title_override=cont_title or None,
                                body_override=contrib.body if idx == 0 else "",
                            )
                        ]
                    },
                )
            )
            page_num += 1

    flush_short_notes()

    # Closing Signatures Roll Call page when at least one memory has been added
    if contributions:
        seen_names: set[str] = set()
        signatures: list[dict[str, Any]] = []
        for c in contributions:
            key = f"{c.author_id}:{c.author_name.lower()}"
            if key in seen_names:
                continue
            seen_names.add(key)
            signatures.append(
                {
                    "author_name": c.author_name,
                    "relationship_label": c.relationship_label,
                    "sticker_icon": c.sticker_icon or "heart",
                }
            )
        pages.append(
            BookPage(
                book_id=book.id,
                page_number=page_num,
                layout_type="roll_call",
                payload={
                    "recipient_name": book.recipient_name,
                    "compiled_by": (book.cover_config or {}).get("compiled_by", ""),
                    "signatures": signatures,
                },
            )
        )

    for page in pages:
        db.add(page)
    await db.commit()
    for page in pages:
        await db.refresh(page)
    db.expire(book, ["pages"])
    return pages


async def resolve_pages_for_client(
    db: AsyncSession,
    book_id: uuid.UUID,
    pages: list[BookPage],
    watermark_free: bool,
    settings: Settings,
) -> list[dict[str, Any]]:
    """Resolve photo IDs inside BookPage payloads into signed media URLs respecting watermark entitlement."""
    photo_res = await db.execute(select(ContributionPhoto).where(ContributionPhoto.book_id == book_id))
    photos_by_id = {str(p.id): p for p in photo_res.scalars().all()}
    variant = "original" if watermark_free else "watermarked"

    resolved: list[dict[str, Any]] = []
    for page in pages:
        payload = dict(page.payload or {})
        if page.layout_type == "cover":
            cover_pid = (payload.get("cover_config") or {}).get("cover_photo_id")
            if cover_pid and str(cover_pid) in photos_by_id:
                photo = photos_by_id[str(cover_pid)]
                token = mint_media_token(photo.id, variant, settings)  # type: ignore[arg-type]
                payload["cover_photo"] = {
                    "id": str(photo.id),
                    "url": f"/api/media/{token}",
                    "caption": photo.caption,
                    "width": photo.width,
                    "height": photo.height,
                    "watermarked": not watermark_free,
                }
        items = payload.get("items")
        if isinstance(items, list):
            new_items = []
            for item in items:
                item_copy = dict(item)
                caption_overrides = item_copy.get("photo_captions") or {}
                resolved_photos = []
                for pid in item_copy.get("photo_ids", []):
                    photo = photos_by_id.get(str(pid))
                    if photo is None:
                        continue
                    token = mint_media_token(photo.id, variant, settings)  # type: ignore[arg-type]
                    resolved_caption = caption_overrides.get(str(pid), photo.caption)
                    resolved_photos.append(
                        {
                            "id": str(photo.id),
                            "url": f"/api/media/{token}",
                            "caption": resolved_caption,
                            "width": photo.width,
                            "height": photo.height,
                            "watermarked": not watermark_free,
                        }
                    )
                item_copy["photos"] = resolved_photos
                new_items.append(item_copy)
            payload["items"] = new_items

        resolved.append(
            {
                "id": str(page.id),
                "page_number": page.page_number,
                "layout_type": page.layout_type,
                "payload": payload,
            }
        )
    return resolved
