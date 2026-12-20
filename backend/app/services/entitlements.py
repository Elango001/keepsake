import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import BookEntitlement


@dataclass(frozen=True)
class SkuInfo:
    sku: str
    name: str
    description: str
    price_inr: int
    grants: tuple[str, ...]


SKU_CATALOG: dict[str, SkuInfo] = {
    "watermark_pdf": SkuInfo(
        sku="watermark_pdf",
        name="Watermark Removal + High-Res PDF",
        description="Removes preview watermarks from all photos and unlocks print-ready PDF downloads.",
        price_inr=199,
        grants=("watermark_free", "pdf_export"),
    ),
    "premium_theme": SkuInfo(
        sku="premium_theme",
        name="Premium Themes Pack",
        description="Unlocks editorial premium themes and curated typography options.",
        price_inr=49,
        grants=("premium_themes",),
    ),
    "custom_cover": SkuInfo(
        sku="custom_cover",
        name="Custom Cover Upgrade",
        description="Unlocks custom cover ribbons, edition badges, and cover alignment styles.",
        price_inr=39,
        grants=("custom_cover",),
    ),
    "decoration_pack": SkuInfo(
        sku="decoration_pack",
        name="Decoration & Sticker Pack",
        description="Unlocks archival corner mounts, washi tape accents, and page border decorations.",
        price_inr=29,
        grants=("decoration_pack",),
    ),
    "printable_bundle": SkuInfo(
        sku="printable_bundle",
        name="Printable Bundle",
        description="Unlocks printable keepsake layout options.",
        price_inr=99,
        grants=("printable_bundle",),
    ),
    "complete_bundle": SkuInfo(
        sku="complete_bundle",
        name="Complete Premium Bundle",
        description="Unlocks watermark removal, high-res PDF, premium themes, custom covers, decorations, and printables.",
        price_inr=299,
        grants=("watermark_free", "pdf_export", "premium_themes", "custom_cover", "decoration_pack", "printable_bundle"),
    ),
}

WATERMARK_FREE_SKUS = {"watermark_pdf", "complete_bundle"}
PREMIUM_THEME_SKUS = {"premium_theme", "complete_bundle"}
CUSTOM_COVER_SKUS = {"custom_cover", "complete_bundle"}
DECORATION_SKUS = {"decoration_pack", "complete_bundle"}
PRINTABLE_SKUS = {"printable_bundle", "complete_bundle"}


async def get_active_book_entitlements(db: AsyncSession, book_id: uuid.UUID) -> list[str]:
    result = await db.execute(
        select(BookEntitlement.sku).where(
            BookEntitlement.book_id == book_id,
            BookEntitlement.status == "active",
        )
    )
    return list(result.scalars().all())


async def get_book_capabilities(db: AsyncSession, book_id: uuid.UUID) -> dict[str, bool]:
    skus = set(await get_active_book_entitlements(db, book_id))
    return {
        "watermark_free": bool(skus & WATERMARK_FREE_SKUS),
        "pdf_export": bool(skus & WATERMARK_FREE_SKUS),
        "premium_themes": bool(skus & PREMIUM_THEME_SKUS),
        "custom_cover": bool(skus & CUSTOM_COVER_SKUS),
        "decoration_pack": bool(skus & DECORATION_SKUS),
        "printable_bundle": bool(skus & PRINTABLE_SKUS),
    }


async def has_watermark_removal(db: AsyncSession, book_id: uuid.UUID) -> bool:
    skus = await get_active_book_entitlements(db, book_id)
    return any(sku in WATERMARK_FREE_SKUS for sku in skus)


async def has_printable_bundle(db: AsyncSession, book_id: uuid.UUID) -> bool:
    skus = await get_active_book_entitlements(db, book_id)
    return any(sku in PRINTABLE_SKUS for sku in skus)
