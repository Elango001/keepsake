from io import BytesIO

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image

from app.config import get_settings
from app.main import app
from app.services.storage import mint_media_token


def make_test_jpeg(color: tuple[int, int, int] = (42, 110, 130), size: tuple[int, int] = (800, 600)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


@pytest.mark.asyncio
async def test_end_to_end_milestone1_flow():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Health & catalog
        health = await client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["database"] == "connected"

        catalog = await client.get("/api/meta/catalog")
        assert catalog.status_code == 200
        assert len(catalog.json()["themes"]) >= 4
        assert "christmas" in catalog.json()["occasion_profiles"]
        assert "new_year" in catalog.json()["occasion_profiles"]

        # 2. Register creator & contributor
        creator_res = await client.post(
            "/api/auth/register",
            json={"email": "creator@example.com", "password": "password123", "display_name": "Aarav"},
        )
        assert creator_res.status_code == 201
        creator_token = creator_res.json()["access_token"]
        creator_headers = {"Authorization": f"Bearer {creator_token}"}

        contrib_res = await client.post(
            "/api/auth/register",
            json={"email": "friend@example.com", "password": "password123", "display_name": "Maya"},
        )
        assert contrib_res.status_code == 201
        contrib_token = contrib_res.json()["access_token"]
        contrib_headers = {"Authorization": f"Bearer {contrib_token}"}

        other_res = await client.post(
            "/api/auth/register",
            json={"email": "stranger@example.com", "password": "password123", "display_name": "Rohan"},
        )
        other_headers = {"Authorization": f"Bearer {other_res.json()['access_token']}"}

        # 3. Create memory book
        book_res = await client.post(
            "/api/books",
            headers=creator_headers,
            json={
                "title": "Class of 2026 Farewell",
                "recipient_name": "Neha",
                "occasion": "farewell",
                "description": "Four years of hostel nights and road trips.",
                "theme_id": "classic-linen",
                "cover_config": {
                    "subtitle": "Batch of 2026",
                    "dedication": "For all the memories",
                    "compiled_by": "Block B Crew",
                    "milestone_date": "May 2026",
                },
            },
        )
        assert book_res.status_code == 201
        book = book_res.json()
        book_id = book["id"]
        invite_token = book["invite_token"]
        assert book["watermark_enabled"] is True
        assert book["page_count"] == 1  # cover page

        # Non-owner cannot access creator detail
        forbidden_detail = await client.get(f"/api/books/{book_id}", headers=contrib_headers)
        assert forbidden_detail.status_code == 403

        # 4. Public invite link viewing requires NO login
        public_view = await client.get(f"/api/invite/{invite_token}")
        assert public_view.status_code == 200
        assert public_view.json()["title"] == "Class of 2026 Farewell"
        assert public_view.json()["watermark_enabled"] is True

        # 5. Adding a contribution WITHOUT login is rejected (401)
        anon_contrib = await client.post(
            f"/api/invite/{invite_token}/contributions",
            json={"author_name": "Anon", "kind": "story", "body": "Should not work"},
        )
        assert anon_contrib.status_code == 401

        # 6. Authenticated contributor submits memory + 2 photos
        c1_res = await client.post(
            f"/api/invite/{invite_token}/contributions",
            headers=contrib_headers,
            json={
                "author_name": "Maya",
                "relationship_label": "Lab partner",
                "kind": "photo_memory",
                "title": "Late night canteen",
                "body": "Remember when we studied till 3 AM before finals and ordered Maggi?",
                "memory_when_where": "Hostel Canteen · 2025",
                "song_memory": "Kun Faya Kun",
                "sticker_icon": "coffee",
            },
        )
        assert c1_res.status_code == 201
        c1_id = c1_res.json()["id"]

        raw_jpeg = make_test_jpeg()
        p1_res = await client.post(
            f"/api/contributions/{c1_id}/photos",
            headers=contrib_headers,
            files={"file": ("canteen.jpg", raw_jpeg, "image/jpeg")},
            data={"caption": "3 AM Maggie run"},
        )
        assert p1_res.status_code == 201
        p1 = p1_res.json()
        assert p1["watermarked"] is True

        # Fetch watermarked media URL & verify server watermark header + modified pixels
        media_res = await client.get(p1["url"])
        assert media_res.status_code == 200
        assert media_res.headers.get("x-watermarked") == "true"
        assert media_res.content != raw_jpeg

        # Anti-exploit check: even if an attacker crafts/obtains an original token for an unpaid book, /api/media blocks it
        forged_original_token = mint_media_token(p1["id"], "original", get_settings())
        blocked_original = await client.get(f"/api/media/{forged_original_token}")
        assert blocked_original.status_code == 403

        # 7. Stranger cannot edit Maya's contribution; Maya can edit her own
        stranger_edit = await client.patch(
            f"/api/contributions/{c1_id}",
            headers=other_headers,
            json={"body": "Hacked edit"},
        )
        assert stranger_edit.status_code == 403

        maya_edit = await client.patch(
            f"/api/contributions/{c1_id}",
            headers=contrib_headers,
            json={"body": "Remember when we studied till 3 AM before finals and laughed nonstop?"},
        )
        assert maya_edit.status_code == 200

        # Add a second contribution from creator so we have multiple pages to reorder
        c2_res = await client.post(
            f"/api/invite/{invite_token}/contributions",
            headers=creator_headers,
            json={
                "author_name": "Aarav",
                "relationship_label": "Friend",
                "kind": "letter",
                "title": "Good luck ahead",
                "body": "Wishing you the absolute best for your next chapter in Bengaluru. Stay in touch always!",
            },
        )
        assert c2_res.status_code == 201

        # 8. Check auto-generated pages on public preview (no auth)
        preview = await client.get(f"/api/invite/{invite_token}")
        assert preview.status_code == 200
        pages = preview.json()["pages"]
        assert len(pages) == 4  # cover + hero_photo_note + letter_spread + roll_call
        assert pages[0]["layout_type"] == "cover"
        assert pages[1]["layout_type"] == "hero_photo_note"
        assert pages[1]["payload"]["items"][0]["memory_when_where"] == "Hostel Canteen · 2025"
        assert pages[1]["payload"]["items"][0]["song_memory"] == "Kun Faya Kun"
        assert pages[1]["payload"]["items"][0]["sticker_icon"] == "coffee"
        assert pages[2]["layout_type"] == "letter_spread"
        assert pages[3]["layout_type"] == "roll_call"
        assert len(pages[3]["payload"]["signatures"]) == 2

        # 9. Reorder pages 2 and 3 as creator
        reordered = await client.put(
            f"/api/books/{book_id}/pages/reorder",
            headers=creator_headers,
            json={"page_ids": [pages[0]["id"], pages[2]["id"], pages[1]["id"], pages[3]["id"]]},
        )
        assert reordered.status_code == 200
        new_pages = reordered.json()
        assert new_pages[1]["layout_type"] == "letter_spread"
        assert new_pages[2]["layout_type"] == "hero_photo_note"

        # 10. Upload a second photo on creator's entry and create a custom scrapbook_mosaic collage page
        p2_res = await client.post(
            f"/api/contributions/{c2_res.json()['id']}/photos",
            headers=creator_headers,
            files={"file": ("trip.jpg", make_test_jpeg((180, 90, 60)), "image/jpeg")},
            data={"caption": "Road trip"},
        )
        assert p2_res.status_code == 201
        p2 = p2_res.json()

        collage_res = await client.post(
            f"/api/books/{book_id}/pages/collage",
            headers=creator_headers,
            json={
                "title": "Trip & Canteen Highlights",
                "caption": "Our favorite snapshots together",
                "layout_type": "scrapbook_mosaic",
                "photo_ids": [p1["id"], p2["id"]],
            },
        )
        assert collage_res.status_code == 201
        collage_page = collage_res.json()
        assert collage_page["layout_type"] == "scrapbook_mosaic"
        assert len(collage_page["payload"]["items"][0]["photos"]) == 2

        # Switch layout of the collage page to collage_grid, and reject cover layout changes
        switched = await client.patch(
            f"/api/books/{book_id}/pages/{collage_page['id']}",
            headers=creator_headers,
            json={"layout_type": "collage_grid"},
        )
        assert switched.status_code == 200
        assert switched.json()["layout_type"] == "collage_grid"

        latest_book = (await client.get(f"/api/books/{book_id}", headers=creator_headers)).json()
        cover_patch = await client.patch(
            f"/api/books/{book_id}/pages/{latest_book['pages'][0]['id']}",
            headers=creator_headers,
            json={"layout_type": "collage_grid"},
        )
        assert cover_patch.status_code == 400

        # Updating book theme preserves custom collage pages
        updated_theme = await client.patch(
            f"/api/books/{book_id}",
            headers=creator_headers,
            json={"theme_id": "warm-parchment"},
        )
        assert updated_theme.status_code == 200
        assert any(p["id"] == collage_page["id"] for p in updated_theme.json()["pages"])

        # Verify christmas, new_year, and custom occasions with custom_occasion label
        for occ in ("christmas", "new_year"):
            r = await client.post(
                "/api/books",
                headers=creator_headers,
                json={"title": f"My {occ} book", "recipient_name": "Alex", "occasion": occ},
            )
            assert r.status_code == 201
            assert r.json()["occasion"] == occ

        custom_r = await client.post(
            "/api/books",
            headers=creator_headers,
            json={
                "title": "Thank You Teacher",
                "recipient_name": "Ms. Nair",
                "occasion": "custom",
                "cover_config": {"custom_occasion": "Teacher Appreciation"},
            },
        )
        assert custom_r.status_code == 201
        assert custom_r.json()["cover_config"]["custom_occasion"] == "Teacher Appreciation"

        # Verify predefined designs catalog, optional recipient_name, and mini-Canva page editing
        assert len(catalog.json()["scrapbook_designs"]) >= 8
        assert len(catalog.json()["frame_styles"]) >= 6
        assert len(catalog.json()["sticker_icons"]) >= 12

        no_recipient_r = await client.post(
            "/api/books",
            headers=creator_headers,
            json={
                "title": "Goa Trip 2026 Album",
                "occasion": "friendship",
                "cover_config": {"preset_id": "friendship-polaroid", "frame_style": "pastel"},
            },
        )
        assert no_recipient_r.status_code == 201
        assert no_recipient_r.json()["recipient_name"] == ""

        canva_edit_r = await client.patch(
            f"/api/books/{book_id}/pages/{collage_page['id']}",
            headers=creator_headers,
            json={
                "frame_style": "filmstrip",
                "paper_texture": "dots",
                "paper_tint": "#fff8e8",
                "heading_font": "handwritten",
                "text_align": "center",
                "stickers": [
                    {
                        "id": "st_1",
                        "icon": "cake",
                        "text": "Best Day!",
                        "x": 80.0,
                        "y": 18.0,
                        "rotate": -6.0,
                        "scale": 1.1,
                        "color": "#d4474b",
                    }
                ],
                "text_boxes": [
                    {
                        "id": "tb_1",
                        "text": "Forever Squad!",
                        "x": 50.0,
                        "y": 16.0,
                        "width": 44.0,
                        "font": "display",
                        "font_size": 28,
                        "color": "#2b1a10",
                        "bg_style": "sticky",
                        "align": "center",
                        "rotate": -2.0,
                    }
                ],
                "items_edits": [
                    {
                        "contribution_id": "custom-collage",
                        "title": "Edited Collage Title",
                        "photo_angles": {p1["id"]: -4.0},
                        "photo_captions": {p1["id"]: "Updated Polaroid Caption"},
                    }
                ],
            },
        )
        assert canva_edit_r.status_code == 200
        edited_p = canva_edit_r.json()
        assert edited_p["payload"]["frame_style"] == "filmstrip"
        assert edited_p["payload"]["paper_texture"] == "dots"
        assert edited_p["payload"]["stickers"][0]["text"] == "Best Day!"
        assert edited_p["payload"]["text_boxes"][0]["text"] == "Forever Squad!"
        assert edited_p["payload"]["text_boxes"][0]["bg_style"] == "sticky"

        # Verify batch page update endpoint updates multiple pages in 1 API call
        cover_id = latest_book["pages"][0]["id"]
        batch_r = await client.put(
            f"/api/books/{book_id}/pages/batch",
            headers=creator_headers,
            json={
                "pages": [
                    {
                        "page_id": cover_id,
                        "paper_texture": "dots",
                        "cover_edits": {"subtitle": "Batch Edited Subtitle"},
                    },
                    {
                        "page_id": collage_page["id"],
                        "frame_style": "torn",
                    },
                ]
            },
        )
        assert batch_r.status_code == 200
        batch_pages = {p["id"]: p for p in batch_r.json()}
        assert batch_pages[cover_id]["payload"]["cover_config"]["subtitle"] == "Batch Edited Subtitle"
        assert batch_pages[collage_page["id"]]["payload"]["frame_style"] == "torn"

        # Verify freestyle collage creation, new layout types, and delete page (with cover guard)
        freestyle_r = await client.post(
            f"/api/books/{book_id}/pages/collage",
            headers=creator_headers,
            json={
                "title": "Freestyle Goa Spread",
                "layout_type": "freestyle",
                "photo_ids": [p1["id"], p2["id"]],
                "photo_layout": {
                    p1["id"]: {"x": 28.0, "y": 44.0, "w": 36.0, "rotate": -5.0, "z": 2, "frame": "stamp"},
                    p2["id"]: {"x": 68.0, "y": 48.0, "w": 32.0, "rotate": 4.0, "z": 1, "frame": "polaroid"},
                },
            },
        )
        assert freestyle_r.status_code == 201
        freestyle_page = freestyle_r.json()
        assert freestyle_page["layout_type"] == "freestyle"
        assert freestyle_page["payload"]["photo_layout"][p1["id"]]["frame"] == "stamp"

        for layout_name in ("editorial_feature", "filmstrip_strip", "diamond_triptych"):
            sw = await client.patch(
                f"/api/books/{book_id}/pages/{freestyle_page['id']}",
                headers=creator_headers,
                json={"layout_type": layout_name},
            )
            assert sw.status_code == 200
            assert sw.json()["layout_type"] == layout_name

        # Deleting cover page must fail (400)
        del_cover = await client.delete(f"/api/books/{book_id}/pages/{cover_id}", headers=creator_headers)
        assert del_cover.status_code == 400

        # Deleting freestyle page succeeds and renumbers remaining pages cleanly
        before_count = len((await client.get(f"/api/books/{book_id}", headers=creator_headers)).json()["pages"])
        del_r = await client.delete(f"/api/books/{book_id}/pages/{freestyle_page['id']}", headers=creator_headers)
        assert del_r.status_code == 200
        remaining_pages = del_r.json()
        assert len(remaining_pages) == before_count - 1
        assert [p["page_number"] for p in remaining_pages] == list(range(1, len(remaining_pages) + 1))
        assert edited_p["payload"]["items"][0]["title"] == "Edited Collage Title"
        assert edited_p["payload"]["items"][0]["photos"][0]["caption"] == "Updated Polaroid Caption"
