import asyncio
from io import BytesIO

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image

from app.main import app


def make_test_jpeg() -> bytes:
    img = Image.new("RGB", (600, 600), (140, 88, 72))
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


@pytest.mark.asyncio
async def test_printable_bundle_gating_generation_and_analytics_funnel():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Register creator & contributor
        creator_res = await client.post(
            "/api/auth/register",
            json={"email": "m3creator@example.com", "password": "password123", "display_name": "Kiran"},
        )
        assert creator_res.status_code == 201
        creator_headers = {"Authorization": f"Bearer {creator_res.json()['access_token']}"}

        friend_res = await client.post(
            "/api/auth/register",
            json={"email": "m3friend@example.com", "password": "password123", "display_name": "Tara"},
        )
        friend_headers = {"Authorization": f"Bearer {friend_res.json()['access_token']}"}

        # 2. Create book & submit contribution with photo
        book_res = await client.post(
            "/api/books",
            headers=creator_headers,
            json={
                "title": "Tara's Graduation Pack",
                "recipient_name": "Tara",
                "occasion": "farewell",
                "description": "Four unforgettable years.",
            },
        )
        assert book_res.status_code == 201
        book_id = book_res.json()["id"]
        invite_token = book_res.json()["invite_token"]

        # Public view increments preview_viewed
        assert (await client.get(f"/api/invite/{invite_token}")).status_code == 200

        # Track client invite_shared and contributor_cta_clicked events
        assert (
            await client.post(
                "/api/analytics/events",
                headers=creator_headers,
                json={"event_name": "invite_shared", "book_id": book_id},
            )
        ).status_code == 202

        contrib_res = await client.post(
            f"/api/invite/{invite_token}/contributions",
            headers=friend_headers,
            json={
                "author_name": "Tara",
                "relationship_label": "Friend",
                "kind": "photo_memory",
                "title": "Final Day",
                "body": "So glad we captured this day together!",
            },
        )
        assert contrib_res.status_code == 201
        contrib_id = contrib_res.json()["id"]

        assert (
            await client.post(
                f"/api/contributions/{contrib_id}/photos",
                headers=friend_headers,
                files={"file": ("grad.jpg", make_test_jpeg(), "image/jpeg")},
            )
        ).status_code == 201

        assert (
            await client.post(
                "/api/analytics/events",
                headers=friend_headers,
                json={"event_name": "contributor_cta_clicked", "book_id": book_id},
            )
        ).status_code == 202

        # 3. Unpaid gating on printables
        assert (await client.post(f"/api/books/{book_id}/printables", headers=creator_headers)).status_code == 403
        assert (await client.get(f"/api/books/{book_id}/printables", headers=creator_headers)).status_code == 403

        # 4. Purchase standalone printable_bundle (₹99) — should unlock printables but NOT full book PDF
        ord_res = await client.post(
            f"/api/books/{book_id}/orders",
            headers=creator_headers,
            json={"sku": "printable_bundle"},
        )
        assert ord_res.status_code == 201
        order_id = ord_res.json()["provider_order_id"]

        verify_res = await client.post(
            "/api/payments/verify",
            headers=creator_headers,
            json={"provider_order_id": order_id, "provider_payment_id": "pay_mock_print1", "provider_signature": "mock"},
        )
        assert verify_res.status_code == 200

        # Full book PDF must STILL be 403 because only printable_bundle was purchased
        assert (await client.post(f"/api/books/{book_id}/pdf", headers=creator_headers)).status_code == 403

        # 5. Request printable bundle PDF and wait for Playwright job completion
        pr_res = await client.post(f"/api/books/{book_id}/printables", headers=creator_headers)
        assert pr_res.status_code == 202
        job_id = pr_res.json()["id"]
        assert pr_res.json()["job_type"] == "printable_bundle"

        completed_job = None
        for _ in range(40):
            list_res = await client.get(f"/api/books/{book_id}/printables", headers=creator_headers)
            assert list_res.status_code == 200
            target = next((j for j in list_res.json() if j["id"] == job_id), None)
            if target and target["status"] == "completed":
                completed_job = target
                break
            if target and target["status"] == "failed":
                pytest.fail(f"Printable job failed: {target['error_message']}")
            await asyncio.sleep(0.25)

        assert completed_job is not None
        assert completed_job["page_count"] == 2  # 1 poster sheet + 1 cut-card sheet
        assert completed_job["download_url"] is not None

        dl_res = await client.get(completed_job["download_url"], headers=creator_headers)
        assert dl_res.status_code == 200
        assert dl_res.headers.get("content-type") == "application/pdf"
        assert dl_res.content.startswith(b"%PDF-")

        # 6. Check live analytics & validation metrics
        metrics_res = await client.get("/api/analytics/metrics", headers=creator_headers)
        assert metrics_res.status_code == 200
        metrics = metrics_res.json()
        assert metrics["creator"]["books_created"] == 1
        assert metrics["creator"]["total_contributions"] == 1
        assert metrics["creator"]["total_revenue_inr"] == 99
        assert metrics["creator"]["printable_downloads"] == 1
        assert metrics["funnel"]["book_created"] == 1
        assert metrics["funnel"]["invite_shared"] == 1
        assert metrics["funnel"]["preview_viewed"] == 1
        assert metrics["funnel"]["contribution_submitted"] == 1
        assert metrics["funnel"]["checkout_started"] == 1
        assert metrics["funnel"]["payment_succeeded"] == 1
        assert metrics["funnel"]["contributor_cta_clicked"] == 1
        assert metrics["validation_target"]["books_goal"] == 100
        assert metrics["validation_target"]["paying_customers_goal"] == 20
