import hashlib
import hmac
import json
import secrets
import uuid
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, get_settings
from app.database import get_db
from app.models import Book, BookEntitlement, PaymentOrder, User
from app.schemas import (
    BookCapabilities,
    BookEntitlementsOut,
    CreateOrderRequest,
    OrderOut,
    VerifyPaymentRequest,
)
from app.services.analytics import track_event
from app.services.auth import get_current_user
from app.services.entitlements import (
    SKU_CATALOG,
    get_active_book_entitlements,
    get_book_capabilities,
)

router = APIRouter(prefix="/api", tags=["payments"])


async def _get_owned_book(book_id: uuid.UUID, user: User, db: AsyncSession) -> Book:
    res = await db.execute(select(Book).where(Book.id == book_id))
    book = res.scalar_one_or_none()
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory book not found.")
    if book.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the book owner can purchase upgrades.")
    return book


async def _grant_entitlement_for_order(order: PaymentOrder, payment_id: str, db: AsyncSession) -> None:
    if order.status != "paid":
        order.status = "paid"
        order.provider_payment_id = payment_id
        order.paid_at = datetime.now(timezone.utc)

    existing = await db.execute(
        select(BookEntitlement).where(
            BookEntitlement.book_id == order.book_id,
            BookEntitlement.sku == order.sku,
            BookEntitlement.status == "active",
        )
    )
    if existing.scalar_one_or_none() is None:
        db.add(
            BookEntitlement(
                book_id=order.book_id,
                user_id=order.user_id,
                sku=order.sku,
                payment_provider=order.provider,
                provider_order_id=order.provider_order_id,
                provider_payment_id=payment_id,
                amount_inr=order.amount_inr,
                status="active",
            )
        )
    await db.commit()
    await track_event(
        db,
        "payment_succeeded",
        user_id=order.user_id,
        book_id=order.book_id,
        properties={"sku": order.sku, "amount_inr": order.amount_inr},
    )


def _serialize_order(order: PaymentOrder, settings: Settings) -> OrderOut:
    return OrderOut(
        id=order.id,
        book_id=order.book_id,
        sku=order.sku,
        amount_inr=order.amount_inr,
        currency=order.currency,
        provider=order.provider,
        provider_order_id=order.provider_order_id,
        provider_payment_id=order.provider_payment_id,
        status=order.status,
        razorpay_key_id=settings.razorpay_key_id if order.provider == "razorpay" else None,
        created_at=order.created_at,
        paid_at=order.paid_at,
    )


@router.get("/billing/catalog")
async def get_billing_catalog(settings: Settings = Depends(get_settings)) -> dict:
    return {
        "payments_provider": settings.payments_provider,
        "currency": "INR",
        "skus": [
            {
                "sku": info.sku,
                "name": info.name,
                "description": info.description,
                "price_inr": info.price_inr,
                "grants": list(info.grants),
            }
            for info in SKU_CATALOG.values()
        ],
    }


@router.get("/books/{book_id}/entitlements", response_model=BookEntitlementsOut)
async def get_book_entitlements(
    book_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BookEntitlementsOut:
    await _get_owned_book(book_id, current_user, db)
    active_skus = await get_active_book_entitlements(db, book_id)
    caps = await get_book_capabilities(db, book_id)

    orders_res = await db.execute(
        select(PaymentOrder)
        .where(PaymentOrder.book_id == book_id, PaymentOrder.user_id == current_user.id)
        .order_by(PaymentOrder.created_at.desc())
    )
    orders = [_serialize_order(o, settings) for o in orders_res.scalars().all()]

    return BookEntitlementsOut(
        book_id=book_id,
        active_skus=active_skus,
        capabilities=BookCapabilities(**caps),
        orders=orders,
    )


@router.post("/books/{book_id}/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
async def create_payment_order(
    book_id: uuid.UUID,
    payload: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OrderOut:
    await _get_owned_book(book_id, current_user, db)
    sku_info = SKU_CATALOG.get(payload.sku)
    if sku_info is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown product SKU.")

    active_skus = set(await get_active_book_entitlements(db, book_id))
    if payload.sku in active_skus or "complete_bundle" in active_skus:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This upgrade is already active on this book.")

    if settings.payments_provider == "razorpay":
        if not settings.razorpay_key_id or not settings.razorpay_key_secret:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Razorpay is enabled but RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are missing.",
            )
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.razorpay.com/v1/orders",
                auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
                json={
                    "amount": sku_info.price_inr * 100,
                    "currency": "INR",
                    "receipt": f"ks_{str(book_id)[:8]}_{secrets.token_hex(4)}",
                    "notes": {"book_id": str(book_id), "user_id": str(current_user.id), "sku": sku_info.sku},
                },
            )
            if resp.status_code >= 400:
                raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Failed to create Razorpay order.")
            provider_order_id = resp.json()["id"]
    else:
        provider_order_id = f"order_mock_{secrets.token_hex(8)}"

    order = PaymentOrder(
        book_id=book_id,
        user_id=current_user.id,
        sku=sku_info.sku,
        amount_inr=sku_info.price_inr,
        currency="INR",
        provider=settings.payments_provider,
        provider_order_id=provider_order_id,
        status="created",
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)
    await track_event(
        db,
        "checkout_started",
        user_id=current_user.id,
        book_id=book_id,
        properties={"sku": sku_info.sku, "amount_inr": sku_info.price_inr},
    )
    return _serialize_order(order, settings)


@router.post("/payments/verify", response_model=OrderOut)
async def verify_payment(
    payload: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OrderOut:
    res = await db.execute(select(PaymentOrder).where(PaymentOrder.provider_order_id == payload.provider_order_id))
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment order not found.")
    if order.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not own this payment order.")

    if order.provider == "razorpay":
        if settings.payments_provider != "razorpay" or not settings.razorpay_key_secret:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Razorpay verification not configured.")
        expected = hmac.new(
            settings.razorpay_key_secret.encode("utf-8"),
            f"{payload.provider_order_id}|{payload.provider_payment_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected, payload.provider_signature):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid Razorpay payment signature.")
    else:
        # Mock orders may ONLY be verified when server is explicitly running in mock dev mode.
        if settings.payments_provider != "mock":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Mock payment verification is disabled in production.",
            )
        if not payload.provider_payment_id.startswith("pay_mock_"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid mock payment id.")

    await _grant_entitlement_for_order(order, payload.provider_payment_id, db)
    await db.refresh(order)
    return _serialize_order(order, settings)


@router.post("/payments/webhook")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if not settings.razorpay_webhook_secret:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Webhook secret not configured.")
    if not x_razorpay_signature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing webhook signature header.")

    raw_body = await request.body()
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, x_razorpay_signature):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid webhook signature.")

    event = json.loads(raw_body.decode("utf-8"))
    if event.get("event") in ("payment.captured", "order.paid"):
        payment_entity = event.get("payload", {}).get("payment", {}).get("entity", {})
        order_id = payment_entity.get("order_id")
        payment_id = payment_entity.get("id")
        if order_id and payment_id:
            res = await db.execute(select(PaymentOrder).where(PaymentOrder.provider_order_id == order_id))
            order = res.scalar_one_or_none()
            if order is not None:
                await _grant_entitlement_for_order(order, payment_id, db)

    return {"status": "ok"}
