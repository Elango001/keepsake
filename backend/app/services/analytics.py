import logging
import uuid
from typing import Any

import httpx
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models import AnalyticsEvent, Book, Contribution, PaymentOrder

logger = logging.getLogger(__name__)


async def track_event(
    db: AsyncSession,
    event_name: str,
    user_id: uuid.UUID | None = None,
    book_id: uuid.UUID | None = None,
    properties: dict[str, Any] | None = None,
) -> None:
    """Persist analytics event to PostgreSQL and optionally forward to PostHog."""
    props = properties or {}
    db.add(
        AnalyticsEvent(
            event_name=event_name,
            user_id=user_id,
            book_id=book_id,
            properties=props,
        )
    )
    await db.commit()

    settings = get_settings()
    if settings.posthog_api_key:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                await client.post(
                    f"{settings.posthog_host.rstrip('/')}/capture/",
                    json={
                        "api_key": settings.posthog_api_key,
                        "event": event_name,
                        "distinct_id": str(user_id or book_id or "anonymous"),
                        "properties": {
                            **props,
                            **({"book_id": str(book_id)} if book_id else {}),
                        },
                    },
                )
        except Exception:
            logger.debug("PostHog capture skipped due to network/timeout error", exc_info=True)


async def get_creator_and_validation_metrics(db: AsyncSession, owner_id: uuid.UUID) -> dict[str, Any]:
    """Compute creator funnel metrics plus anonymized platform validation progress."""
    owner_books_res = await db.execute(select(Book.id, Book.status).where(Book.owner_id == owner_id))
    owner_books = list(owner_books_res.all())
    owner_book_ids = [row[0] for row in owner_books]
    books_created = len(owner_books)

    if owner_book_ids:
        contrib_count = (
            await db.execute(
                select(func.count(Contribution.id)).where(
                    Contribution.book_id.in_(owner_book_ids),
                    Contribution.is_hidden.is_(False),
                )
            )
        ).scalar_one() or 0

        orders_res = await db.execute(
            select(PaymentOrder.amount_inr, PaymentOrder.book_id)
            .where(PaymentOrder.user_id == owner_id, PaymentOrder.status == "paid")
        )
        paid_orders = list(orders_res.all())
    else:
        contrib_count = 0
        paid_orders = []

    paid_book_count = len({row[1] for row in paid_orders})
    total_revenue_inr = sum(row[0] for row in paid_orders)
    avg_purchase_inr = round(total_revenue_inr / len(paid_orders), 1) if paid_orders else 0.0
    conversion_pct = round((paid_book_count / books_created) * 100, 1) if books_created else 0.0
    contributions_per_book = round(contrib_count / books_created, 1) if books_created else 0.0

    # Funnel counts scoped to owner's books / user
    event_names = [
        "book_created",
        "invite_shared",
        "contribution_submitted",
        "preview_viewed",
        "checkout_started",
        "payment_succeeded",
        "pdf_downloaded",
        "printable_downloaded",
        "contributor_cta_clicked",
    ]
    funnel: dict[str, int] = {}
    for name in event_names:
        if owner_book_ids:
            cnt = (
                await db.execute(
                    select(func.count(AnalyticsEvent.id)).where(
                        AnalyticsEvent.event_name == name,
                        (AnalyticsEvent.user_id == owner_id) | (AnalyticsEvent.book_id.in_(owner_book_ids)),
                    )
                )
            ).scalar_one() or 0
        else:
            cnt = (
                await db.execute(
                    select(func.count(AnalyticsEvent.id)).where(
                        AnalyticsEvent.event_name == name,
                        AnalyticsEvent.user_id == owner_id,
                    )
                )
            ).scalar_one() or 0
        funnel[name] = cnt

    # Platform validation milestone counts (anonymized totals against 100 books / 20 paying customers)
    platform_books = (await db.execute(select(func.count(Book.id)))).scalar_one() or 0
    platform_paying_customers = (
        await db.execute(select(func.count(distinct(PaymentOrder.user_id))).where(PaymentOrder.status == "paid"))
    ).scalar_one() or 0
    repeat_creators = (
        await db.execute(
            select(func.count()).select_from(
                select(Book.owner_id).group_by(Book.owner_id).having(func.count(Book.id) >= 2).subquery()
            )
        )
    ).scalar_one() or 0

    return {
        "creator": {
            "books_created": books_created,
            "total_contributions": contrib_count,
            "contributions_per_book": contributions_per_book,
            "paid_books": paid_book_count,
            "paid_orders": len(paid_orders),
            "total_revenue_inr": total_revenue_inr,
            "average_purchase_value_inr": avg_purchase_inr,
            "free_to_paid_conversion_pct": conversion_pct,
            "pdf_downloads": funnel["pdf_downloaded"],
            "printable_downloads": funnel["printable_downloaded"],
            "invites_shared": funnel["invite_shared"],
        },
        "funnel": funnel,
        "validation_target": {
            "books_created": platform_books,
            "books_goal": 100,
            "paying_customers": platform_paying_customers,
            "paying_customers_goal": 20,
            "repeat_creators": repeat_creators,
        },
    }
