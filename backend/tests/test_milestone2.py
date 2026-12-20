import asyncio
import hashlib
import hmac
import json
from io import BytesIO

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image

from app.config import get_settings
from app.main import app
from app.models import PaymentOrder
from app.services.storage import mint_pdf_download_token


def make_test_jpeg(color: tuple[int, int, int] = (25, 95, 115)) -> bytes:
    img = Image.new("RGB", (640, 480), color)
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


@pytest.mark.asyncio
async def test_monetization_gating_razorpay_security_and_pdf_export():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Register creator and another user
        c_res = await client.post(
            "/api/auth/register",
            json={"email": "owner2@example.com", "password": "password123", "display_name": "Nikhil"},
        )
        assert c_res.status_code == 201
        owner_headers = {"Authorization": f"Bearer {c_res.json()['access_token']}"}
        owner_id = c_res.json()["user"]["id"]

        other_res = await client.post(
            "/api/auth/register",
            json={"email": "attacker@example.com", "password": "password123", "display_name": "Attacker"},
        )
        other_headers = {"Authorization": f"Bearer {other_res.json()['access_token']}"}

        # Create book and add photo memory
        book_res = await client.post(
            "/api/books",
            headers=owner_headers,
            json={
                "title": "Nikhil & Ananya Anniversary",
                "recipient_name": "Ananya",
                "occasion": "anniversary",
                "theme_id": "classic-linen",
            },
        )
        assert book_res.status_code == 201
        book = book_res.json()
        book_id = book["id"]
        invite_token = book["invite_token"]

        contrib_res = await client.post(
            f"/api/invite/{invite_token}/contributions",
            headers=other_headers,
            json={
                "author_name": "Rhea",
                "relationship_label": "Friend",
                "kind": "photo_memory",
                "title": "Goa Sunset",
                "body": "Unforgettable evening on the coast.",
            },
        )
        assert contrib_res.status_code == 201
        contrib_id = contrib_res.json()["id"]

        photo_res = await client.post(
            f"/api/contributions/{contrib_id}/photos",
            headers=other_headers,
            files={"file": ("goa.jpg", make_test_jpeg(), "image/jpeg")},
            data={"caption": "Sunset"},
        )
        assert photo_res.status_code == 201
        assert photo_res.json()["watermarked"] is True

        # 1. Unpaid gating: premium theme, font, decoration, custom cover, and PDF export must return 403
        assert (
            await client.patch(
                f"/api/books/{book_id}",
                headers=owner_headers,
                json={"theme_id": "midnight-velvet"},
            )
        ).status_code == 403

        assert (
            await client.patch(
                f"/api/books/{book_id}",
                headers=owner_headers,
                json={"editor_config": {"font_id": "imbue-serif", "decoration_id": "none", "text_align": "left"}},
            )
        ).status_code == 403

        assert (
            await client.patch(
                f"/api/books/{book_id}",
                headers=owner_headers,
                json={"editor_config": {"font_id": "albert", "decoration_id": "tape-strip", "text_align": "left"}},
            )
        ).status_code == 403

        assert (
            await client.patch(
                f"/api/books/{book_id}",
                headers=owner_headers,
                json={"cover_config": {"cover_style": "ribbon", "badge_text": "10 Years"}},
            )
        ).status_code == 403

        assert (await client.post(f"/api/books/{book_id}/pdf", headers=owner_headers)).status_code == 403
        assert (await client.get(f"/api/books/{book_id}/pdf", headers=owner_headers)).status_code == 403

        # 2. Create mock order; attacker cannot verify owner's order
        ord_res = await client.post(
            f"/api/books/{book_id}/orders",
            headers=owner_headers,
            json={"sku": "complete_bundle"},
        )
        assert ord_res.status_code == 201
        order_id = ord_res.json()["provider_order_id"]

        steal_verify = await client.post(
            "/api/payments/verify",
            headers=other_headers,
            json={"provider_order_id": order_id, "provider_payment_id": "pay_mock_123", "provider_signature": "mock"},
        )
        assert steal_verify.status_code == 403

        # Owner verifies mock order
        verify_res = await client.post(
            "/api/payments/verify",
            headers=owner_headers,
            json={"provider_order_id": order_id, "provider_payment_id": "pay_mock_999", "provider_signature": "mock"},
        )
        assert verify_res.status_code == 200
        assert verify_res.json()["status"] == "paid"

        # 3. Verify watermark removed + premium customization unlocked
        updated_book = await client.patch(
            f"/api/books/{book_id}",
            headers=owner_headers,
            json={
                "theme_id": "midnight-velvet",
                "cover_config": {"subtitle": "Ten Years", "dedication": "Always", "cover_style": "ribbon", "badge_text": "Collector Edition"},
                "editor_config": {"font_id": "imbue-serif", "decoration_id": "tape-strip", "text_align": "center"},
            },
        )
        assert updated_book.status_code == 200
        book_data = updated_book.json()
        assert book_data["watermark_enabled"] is False
        assert book_data["capabilities"]["pdf_export"] is True

        # Check photo served in preview is now unwatermarked original
        photo_url = book_data["pages"][1]["payload"]["items"][0]["photos"][0]["url"]
        media_resp = await client.get(photo_url)
        assert media_resp.status_code == 200
        assert media_resp.headers.get("x-watermarked") == "false"

        # 4. Non-owner still cannot trigger PDF export even after book is paid
        assert (await client.post(f"/api/books/{book_id}/pdf", headers=other_headers)).status_code == 403

        # 5. Owner triggers in-process Playwright PDF export and waits for background task completion
        export_res = await client.post(f"/api/books/{book_id}/pdf", headers=owner_headers)
        assert export_res.status_code == 202
        job_id = export_res.json()["id"]

        # Poll briefly until background task completes
        completed_job = None
        for _ in range(40):
            jobs_res = await client.get(f"/api/books/{book_id}/pdf", headers=owner_headers)
            assert jobs_res.status_code == 200
            jobs = jobs_res.json()
            target = next((j for j in jobs if j["id"] == job_id), None)
            if target and target["status"] == "completed":
                completed_job = target
                break
            if target and target["status"] == "failed":
                pytest.fail(f"PDF job failed: {target['error_message']}")
            await asyncio.sleep(0.25)

        assert completed_job is not None
        assert completed_job["page_count"] == 3  # cover + photo memory + roll_call
        assert completed_job["download_url"] is not None

        # Attacker cannot download using owner's download URL
        assert (await client.get(completed_job["download_url"], headers=other_headers)).status_code == 403
        # Unauthenticated request cannot download PDF
        assert (await client.get(completed_job["download_url"])).status_code == 401

        # Owner downloads valid PDF bytes
        pdf_dl = await client.get(completed_job["download_url"], headers=owner_headers)
        assert pdf_dl.status_code == 200
        assert pdf_dl.headers.get("content-type") == "application/pdf"
        assert pdf_dl.content.startswith(b"%PDF-")
        assert len(pdf_dl.content) > 10_000


@pytest.mark.asyncio
async def test_razorpay_signature_and_webhook_verification(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "payments_provider", "razorpay")
    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_key")
    monkeypatch.setattr(settings, "razorpay_key_secret", "rzp_test_secret_123")
    monkeypatch.setattr(settings, "razorpay_webhook_secret", "rzp_webhook_secret_456")

    from app.database import AsyncSessionLocal

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        reg = await client.post(
            "/api/auth/register",
            json={"email": "rzp@example.com", "password": "password123", "display_name": "Riya"},
        )
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        user_id = reg.json()["user"]["id"]

        book_res = await client.post(
            "/api/books",
            headers=headers,
            json={"title": "Riya's Birthday", "recipient_name": "Riya", "occasion": "birthday"},
        )
        book_id = book_res.json()["id"]

        # Seed a Razorpay-mode order directly so we don't call external Razorpay HTTP in offline unit test
        async with AsyncSessionLocal() as db:
            db.add(
                PaymentOrder(
                    book_id=book_id,
                    user_id=user_id,
                    sku="watermark_pdf",
                    amount_inr=199,
                    currency="INR",
                    provider="razorpay",
                    provider_order_id="order_rzp_live_1",
                    status="created",
                )
            )
            await db.commit()

        # Forged signature must be rejected
        bad_verify = await client.post(
            "/api/payments/verify",
            headers=headers,
            json={
                "provider_order_id": "order_rzp_live_1",
                "provider_payment_id": "pay_rzp_1",
                "provider_signature": "forged_sig",
            },
        )
        assert bad_verify.status_code == 400
        assert (await client.post(f"/api/books/{book_id}/pdf", headers=headers)).status_code == 403

        # Valid Razorpay webhook unlocks entitlement
        webhook_payload = json.dumps(
            {
                "event": "payment.captured",
                "payload": {"payment": {"entity": {"id": "pay_rzp_1", "order_id": "order_rzp_live_1"}}},
            }
        ).encode("utf-8")
        bad_wh = await client.post(
            "/api/payments/webhook",
            content=webhook_payload,
            headers={"X-Razorpay-Signature": "wrong"},
        )
        assert bad_wh.status_code == 403

        good_sig = hmac.new(b"rzp_webhook_secret_456", webhook_payload, hashlib.sha256).hexdigest()
        good_wh = await client.post(
            "/api/payments/webhook",
            content=webhook_payload,
            headers={"X-Razorpay-Signature": good_sig},
        )
        assert good_wh.status_code == 200

        # Now PDF export is unlocked
        ent = await client.get(f"/api/books/{book_id}/entitlements", headers=headers)
        assert ent.status_code == 200
        assert ent.json()["capabilities"]["pdf_export"] is True

        # Minting a PDF token for an arbitrary nonexistent job still returns 404/403
        fake_token = mint_pdf_download_token("00000000-0000-0000-0000-000000000001", reg.json()["user"]["id"], settings)
        assert (await client.get(f"/api/pdf/download/{fake_token}", headers=headers)).status_code == 404
