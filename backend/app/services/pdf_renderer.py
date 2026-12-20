import base64
import html
import math
import os
from urllib.parse import urljoin

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import Settings
from app.models import Book, Contribution, ContributionPhoto
from app.services.layout_engine import FONT_OPTIONS, THEMES_BY_ID, regenerate_book_pages
from app.services.storage import fetch_object

OCCASION_LABELS = {
    "birthday": "Birthday Memory Book",
    "farewell": "College Farewell Edition",
    "anniversary": "Anniversary Keepsake",
    "family": "Family Archive",
    "friendship": "Friendship Anthology",
    "christmas": "Christmas Memory Book",
    "new_year": "New Year Keepsake",
    "custom": "Special Keepsake Book",
}


def _occasion_label(book: Book) -> str:
    custom = (book.cover_config or {}).get("custom_occasion", "").strip()
    if book.occasion == "custom" and custom:
        return custom
    return OCCASION_LABELS.get(book.occasion, "Collaborative Memory Book")


def _esc(value: str | None) -> str:
    return html.escape(value or "", quote=True)


def _font_css(font_id: str) -> str:
    for f in FONT_OPTIONS:
        if f["id"] == font_id:
            return f["css"]
    return "'Albert Sans', sans-serif"


def _sticker_svg(icon_name: str, color: str) -> str:
    c = _esc(color or "#d4474b")
    paths = {
        "star": f'<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="{c}" stroke="{c}" stroke-width="1.8"/>',
        "sparkles": f'<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z" fill="{c}" stroke="{c}" stroke-width="1.4"/><circle cx="18.5" cy="17.5" r="1.5" fill="{c}"/><circle cx="6" cy="17" r="1.2" fill="{c}"/>',
        "camera": f'<rect x="3" y="7" width="18" height="12" rx="2.5" fill="none" stroke="{c}" stroke-width="2"/><circle cx="12" cy="13" r="3.2" fill="none" stroke="{c}" stroke-width="2"/><path d="M8.5 7l1.3-2.5h4.4L15.5 7" fill="none" stroke="{c}" stroke-width="2"/>',
        "music": f'<path d="M9 18V5l10-2v13" fill="none" stroke="{c}" stroke-width="2"/><circle cx="6.5" cy="18" r="2.5" fill="{c}"/><circle cx="16.5" cy="16" r="2.5" fill="{c}"/>',
        "cake": f'<rect x="4" y="11" width="16" height="9" rx="2" fill="none" stroke="{c}" stroke-width="2"/><path d="M4 15c2 1.2 4 1.2 6 0s4-1.2 6 0 4 1.2 4 0" fill="none" stroke="{c}" stroke-width="1.8"/><path d="M12 6c1 1.5 1 2.8 0 3.5-1-.7-1-2 0-3.5z" fill="{c}"/>',
        "sun": f'<circle cx="12" cy="12" r="4.5" fill="{c}"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19" stroke="{c}" stroke-width="2" stroke-linecap="round"/>',
        "smile": f'<circle cx="12" cy="12" r="9" fill="none" stroke="{c}" stroke-width="2"/><path d="M8.5 14.5s1.4 2 3.5 2 3.5-2 3.5-2" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="10" r="1.1" fill="{c}"/><circle cx="15" cy="10" r="1.1" fill="{c}"/>',
    }
    svg_inner = paths.get(
        icon_name,
        f'<path d="M12 20.5s-7.5-4.8-9.2-9A5.2 5.2 0 0 1 12 6.8a5.2 5.2 0 0 1 9.2 4.7c-1.7 4.2-9.2 9-9.2 9z" fill="{c}" stroke="{c}" stroke-width="1.5"/>',
    )
    return f'<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">{svg_inner}</svg>'


def _render_stickers_html(stickers: list[dict]) -> str:
    if not stickers:
        return ""
    chips = []
    for st in stickers:
        x = float(st.get("x", 82))
        y = float(st.get("y", 12))
        rot = float(st.get("rotate", 0))
        scale = float(st.get("scale", 1))
        color = st.get("color") or "#d4474b"
        text_val = _esc(st.get("text"))
        svg = _sticker_svg(str(st.get("icon", "heart")), color)
        label_span = f'<span style="font-size:11px;font-weight:700;color:#2b1a10;">{text_val}</span>' if text_val else ""
        chips.append(
            f'<div class="page-sticker-pill" style="left:{x}%;top:{y}%;transform:translate(-50%,-50%) rotate({rot}deg) scale({scale});border-color:{_esc(color)};">{svg}{label_span}</div>'
        )
    return "".join(chips)


def _render_text_boxes_html(text_boxes: list[dict]) -> str:
    if not text_boxes:
        return ""
    font_map = {
        "display": "'Fredoka', 'Albert Sans', sans-serif",
        "handwritten": "'Caveat', 'Comic Sans MS', cursive",
        "clean": "'Albert Sans', sans-serif",
        "serif": "Georgia, 'Times New Roman', serif",
        "typewriter": "'Courier New', Courier, monospace",
    }
    blocks = []
    for tb in text_boxes:
        x = float(tb.get("x", 50))
        y = float(tb.get("y", 22))
        width = float(tb.get("width", 38))
        rot = float(tb.get("rotate", 0))
        f_css = font_map.get(str(tb.get("font", "display")), font_map["display"])
        f_size = int(tb.get("font_size", 24))
        color = _esc(tb.get("color") or "#2b1a10")
        align = _esc(tb.get("align") or "center")
        bg_style = str(tb.get("bg_style") or "none")
        bg_cls = f"tb-bg-{_esc(bg_style)}"
        txt = _esc(tb.get("text"))
        blocks.append(
            f'<div class="page-textbox {bg_cls}" style="left:{x}%;top:{y}%;width:{width}%;transform:translate(-50%,-50%) rotate({rot}deg);font-family:{f_css};font-size:{f_size}px;color:{color};text-align:{align};">{txt}</div>'
        )
    return "".join(blocks)


async def _build_book_print_html(book: Book, photos_by_id: dict[str, ContributionPhoto], settings: Settings) -> tuple[str, int]:
    """Assemble self-contained print-ready HTML/CSS using private original (unwatermarked) photo bytes."""
    theme = THEMES_BY_ID.get(book.theme_id, THEMES_BY_ID["classic-linen"])
    editor_cfg = book.editor_config or {}
    cover_cfg = book.cover_config or {}
    font_family = _font_css(editor_cfg.get("font_id", "albert"))
    decoration_id = editor_cfg.get("decoration_id", "none")
    cover_style = cover_cfg.get("cover_style", "standard")
    book_text_align = editor_cfg.get("text_align", "left")
    default_frame = cover_cfg.get("frame_style") or "polaroid"
    default_texture = cover_cfg.get("paper_texture") or "plain"
    default_tint = cover_cfg.get("paper_tint") or ""

    # Pre-encode original photos referenced by pages & cover_photo
    data_uris: dict[str, str] = {}
    cover_pid = (cover_cfg or {}).get("cover_photo_id")
    if cover_pid and str(cover_pid) in photos_by_id:
        c_photo = photos_by_id[str(cover_pid)]
        raw = await fetch_object(c_photo.original_key, "original", settings)
        b64 = base64.b64encode(raw).decode("ascii")
        data_uris[str(cover_pid)] = f"data:{c_photo.mime_type or 'image/jpeg'};base64,{b64}"

    for page in book.pages:
        for item in (page.payload or {}).get("items", []):
            for pid in item.get("photo_ids", []):
                pid_str = str(pid)
                if pid_str in data_uris:
                    continue
                photo = photos_by_id.get(pid_str)
                if photo is None:
                    continue
                raw = await fetch_object(photo.original_key, "original", settings)
                b64 = base64.b64encode(raw).decode("ascii")
                mime = photo.mime_type or "image/jpeg"
                data_uris[pid_str] = f"data:{mime};base64,{b64}"

    page_sections: list[str] = []
    total_pages = len(book.pages)
    recipient_clean = (book.recipient_name or "").strip()

    for page in book.pages:
        payload = page.payload or {}
        page_frame = payload.get("frame_style") or default_frame
        page_tex = payload.get("paper_texture") or default_texture
        page_tint = payload.get("paper_tint") or default_tint
        text_align = payload.get("text_align") or book_text_align
        stickers_html = _render_stickers_html(payload.get("stickers") or [])
        text_boxes_html = _render_text_boxes_html(payload.get("text_boxes") or [])
        bg_style = f'background-color: {_esc(page_tint)};' if page_tint else ""
        tex_class = f"tex-{_esc(page_tex)}"

        if page.layout_type == "cover":
            subtitle = _esc(cover_cfg.get("subtitle"))
            dedication = _esc(cover_cfg.get("dedication") or payload.get("description") or "")
            badge_text = _esc(cover_cfg.get("badge_text"))
            milestone_date = _esc(cover_cfg.get("milestone_date"))
            compiled_by = _esc(cover_cfg.get("compiled_by"))
            cover_class = f"cover-box cover-{_esc(cover_style)}"
            cover_photo_html = ""
            if cover_pid and str(cover_pid) in data_uris:
                cover_photo_html = f'<div class="photo-plate frame-{_esc(page_frame)}" style="width: 190px; transform: rotate(2deg);"><img src="{data_uris[str(cover_pid)]}" alt="Cover" /></div>'
            for_meta = ""
            if recipient_clean and milestone_date:
                for_meta = f"For {_esc(recipient_clean)} · {milestone_date}"
            elif recipient_clean:
                for_meta = f"For {_esc(recipient_clean)}"
            elif milestone_date:
                for_meta = milestone_date
            page_sections.append(
                f"""
                <section class="print-page {tex_class}" style="{bg_style}">
                  {stickers_html}
                  {text_boxes_html}
                  <div class="{cover_class}">
                    <div class="cover-top">
                      <span class="uppercase-label">{_esc(_occasion_label(book))}</span>
                      <span>{for_meta}</span>
                    </div>
                    <div class="cover-center" style="display:flex; justify-content:space-between; align-items:center; gap:20px;">
                      <div style="flex:1;">
                        {f'<div class="cover-badge">{badge_text}</div>' if badge_text and cover_style == 'ribbon' else ''}
                        <h1 class="cover-title">{_esc(book.title)}</h1>
                        {f'<p class="cover-subtitle">{subtitle}</p>' if subtitle else ''}
                        {f'<p class="cover-dedication">{dedication}</p>' if dedication else ''}
                        {f'<p style="margin-top:10px; font-weight:700; color:{theme["accent"]};">Compiled with love by {compiled_by}</p>' if compiled_by else ''}
                      </div>
                      {cover_photo_html}
                    </div>
                    <div class="cover-footer">
                      <span>{payload.get("contributor_count", 0)} contributors · {payload.get("memory_count", 0)} memories · {payload.get("photo_count", 0)} photos</span>
                      <span>Keepsake Print Edition</span>
                    </div>
                  </div>
                </section>
                """
            )
            continue

        if page.layout_type == "roll_call":
            sigs = payload.get("signatures", [])
            sig_tags_list = []
            for s in sigs:
                rel_val = s.get("relationship_label")
                rel_span = f"<span>{_esc(rel_val)}</span>" if rel_val else ""
                sig_tags_list.append(
                    f'<div class="roll-tag"><strong>{_esc(s.get("author_name"))}</strong>{rel_span}</div>'
                )
            sig_tags = "".join(sig_tags_list)
            roll_rec = (payload.get("recipient_name") or "").strip()
            roll_heading = f"Signed with love for {_esc(roll_rec)}" if roll_rec else "Signed with love"
            inner_html = f"""
            <div>
              <div class="note-kind">Contributors Roll Call</div>
              <h2 class="entry-title" style="font-size:28px;">{roll_heading}</h2>
              <div class="roll-grid">{sig_tags}</div>
            </div>
            """
            page_sections.append(
                f"""
                <section class="print-page {tex_class}" style="{bg_style}">
                  {stickers_html}
                  {text_boxes_html}
                  <div class="page-inner">{inner_html}</div>
                  <div class="page-footer">
                    <span>Page {page.page_number} of {total_pages}</span>
                    <span>{_esc(book.title)} · Keepsake Edition</span>
                  </div>
                </section>
                """
            )
            continue

        items = payload.get("items", [])
        inner_html = ""

        if page.layout_type == "hero_photo_note" and items:
            it = items[0]
            pids = it.get("photo_ids", [])
            cap_overrides = it.get("photo_captions") or {}
            angles = it.get("photo_angles") or {}
            img_html = ""
            if pids and str(pids[0]) in data_uris:
                pid0 = str(pids[0])
                p_obj = photos_by_id.get(pid0)
                cap = _esc(cap_overrides.get(pid0, p_obj.caption if p_obj else ""))
                ang = angles.get(pid0)
                ang_style = f'style="transform: rotate({float(ang)}deg);"' if ang is not None else ""
                img_html = f"""
                <div class="photo-plate frame-{_esc(page_frame)} dec-{_esc(decoration_id)}" {ang_style}>
                  <img src="{data_uris[pid0]}" alt="{cap}" />
                  {f'<div class="caption">{cap}</div>' if cap else ''}
                </div>
                """
            inner_html = f"""
            <div class="hero-split">
              <div>{img_html}</div>
              <div style="text-align: {_esc(text_align)};">
                {f'<h2 class="entry-title">{_esc(it.get("title"))}</h2>' if it.get("title") else ''}
                <p class="entry-body">{_esc(it.get("body"))}</p>
                <div class="author-line">— {_esc(it.get("author_name"))}{f' ({_esc(it.get("relationship_label"))})' if it.get("relationship_label") else ''}</div>
              </div>
            </div>
            """

        elif page.layout_type in ("collage_two", "collage_grid", "scrapbook_mosaic", "editorial_feature", "filmstrip_strip", "diamond_triptych", "freestyle") and items:
            it = items[0]
            cap_overrides = it.get("photo_captions") or {}
            angles = it.get("photo_angles") or {}
            photo_layout_map = payload.get("photo_layout") or {}
            photo_ids_list = [str(pid) for pid in it.get("photo_ids", [])]

            if page.layout_type == "freestyle":
                fs_plates = []
                for idx_p, pid_s in enumerate(photo_ids_list):
                    uri = data_uris.get(pid_s)
                    if not uri:
                        continue
                    p_obj = photos_by_id.get(pid_s)
                    cap = _esc(cap_overrides.get(pid_s, p_obj.caption if p_obj else ""))
                    pl = photo_layout_map.get(pid_s) or {}
                    fx = float(pl.get("x", 24 + (idx_p % 3) * 26))
                    fy = float(pl.get("y", 38 if idx_p < 3 else 66))
                    fw = float(pl.get("w", 28))
                    frot = float(pl.get("rotate", [-4, 3, -2, 4][idx_p % 4]))
                    fz = int(pl.get("z", idx_p + 1))
                    fframe = _esc(pl.get("frame") or page_frame)
                    fs_plates.append(
                        f"""
                        <div class="photo-plate frame-{fframe} dec-{_esc(decoration_id)} fs-plate" style="left:{fx}%;top:{fy}%;width:{fw}%;z-index:{fz};transform:translate(-50%,-50%) rotate({frot}deg);">
                          <img src="{uri}" alt="{cap}" />
                          {f'<div class="caption">{cap}</div>' if cap else ''}
                        </div>
                        """
                    )
                inner_html = f"""
                <div class="freestyle-stage">{''.join(fs_plates)}</div>
                <div style="text-align: {_esc(text_align)}; margin-top: 8px;">
                  {f'<h2 class="entry-title">{_esc(it.get("title"))}</h2>' if it.get("title") else ''}
                  {f'<p class="entry-body">{_esc(it.get("body"))}</p>' if it.get("body") else ''}
                  <div class="author-line">— {_esc(it.get("author_name"))}{f' ({_esc(it.get("relationship_label"))})' if it.get("relationship_label") else ''}</div>
                </div>
                """
            else:
                if page.layout_type == "collage_two":
                    grid_class = "grid-2"
                elif page.layout_type == "scrapbook_mosaic":
                    grid_class = "grid-mosaic"
                elif page.layout_type == "editorial_feature":
                    grid_class = "grid-editorial"
                elif page.layout_type == "filmstrip_strip":
                    grid_class = "grid-filmstrip-combo"
                elif page.layout_type == "diamond_triptych":
                    grid_class = "grid-triptych"
                else:
                    grid_class = "grid-4"
                plates = []
                for idx_p, pid_s in enumerate(photo_ids_list):
                    uri = data_uris.get(pid_s)
                    if not uri:
                        continue
                    p_obj = photos_by_id.get(pid_s)
                    cap = _esc(cap_overrides.get(pid_s, p_obj.caption if p_obj else ""))
                    ang = angles.get(pid_s)
                    ang_style = f'style="transform: rotate({float(ang)}deg);"' if ang is not None else ""
                    tilt_class = f"tilt-{idx_p % 4}" if page.layout_type in ("scrapbook_mosaic", "diamond_triptych") and ang is None else ""
                    slot_class = f"slot-{idx_p}"
                    plates.append(
                        f"""
                        <div class="photo-plate frame-{_esc(page_frame)} dec-{_esc(decoration_id)} {tilt_class} {slot_class}" {ang_style}>
                          <img src="{uri}" alt="{cap}" />
                          {f'<div class="caption">{cap}</div>' if cap else ''}
                        </div>
                        """
                    )
                inner_html = f"""
                <div class="stack">
                  <div class="{grid_class}">{''.join(plates)}</div>
                  <div style="text-align: {_esc(text_align)};">
                    {f'<h2 class="entry-title">{_esc(it.get("title"))}</h2>' if it.get("title") else ''}
                    {f'<p class="entry-body">{_esc(it.get("body"))}</p>' if it.get("body") else ''}
                    <div class="author-line">— {_esc(it.get("author_name"))}{f' ({_esc(it.get("relationship_label"))})' if it.get("relationship_label") else ''}</div>
                  </div>
                </div>
                """

        elif page.layout_type == "letter_spread" and items:
            it = items[0]
            inner_html = f"""
            <div class="note-card dec-{_esc(decoration_id)}" style="text-align: {_esc(text_align)};">
              <div>
                <div class="note-kind">{'Personal Letter' if it.get('kind') == 'letter' else 'Written Memory'}</div>
                {f'<h2 class="entry-title">{_esc(it.get("title"))}</h2>' if it.get("title") else ''}
                <p class="entry-body large">{_esc(it.get("body"))}</p>
              </div>
              <div class="author-line">— {_esc(it.get("author_name"))}{f' ({_esc(it.get("relationship_label"))})' if it.get("relationship_label") else ''}</div>
            </div>
            """

        elif page.layout_type == "notes_pair" and items:
            cards = []
            for it in items:
                cards.append(
                    f"""
                    <div class="note-card dec-{_esc(decoration_id)}" style="text-align: {_esc(text_align)};">
                      <div>
                        {f'<h2 class="entry-title">{_esc(it.get("title"))}</h2>' if it.get("title") else ''}
                        <p class="entry-body">{_esc(it.get("body"))}</p>
                      </div>
                      <div class="author-line">— {_esc(it.get("author_name"))}{f' ({_esc(it.get("relationship_label"))})' if it.get("relationship_label") else ''}</div>
                    </div>
                    """
                )
            inner_html = f'<div class="notes-pair">{"".join(cards)}</div>'

        page_sections.append(
            f"""
            <section class="print-page {tex_class}" style="{bg_style}">
              {stickers_html}
              {text_boxes_html}
              <div class="page-inner">{inner_html}</div>
              <div class="page-footer">
                <span>Page {page.page_number} of {total_pages}</span>
                <span>{_esc(book.title)} · Keepsake Edition</span>
              </div>
            </section>
            """
        )

    doc = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page {{
    size: A4 landscape;
    margin: 0;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 0;
    font-family: {font_family};
    color: {theme["ink"]};
    background: {theme["paper_bg"]};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}
  .print-page {{
    position: relative;
    width: 297mm;
    height: 210mm;
    padding: 16mm 18mm 12mm;
    background-color: {theme["paper_bg"]};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    page-break-after: always;
    overflow: hidden;
  }}
  .tex-dots {{ background-image: radial-gradient(rgba(43,26,16,0.08) 1px, transparent 1px); background-size: 16px 16px; }}
  .tex-ruled {{ background-image: repeating-linear-gradient(to bottom, transparent, transparent 27px, rgba(15,118,110,0.08) 28px); }}
  .tex-linen {{ background-image: linear-gradient(90deg, rgba(43,26,16,0.03) 1px, transparent 1px), linear-gradient(rgba(43,26,16,0.03) 1px, transparent 1px); background-size: 20px 20px; }}
  .tex-kraft {{ background-image: radial-gradient(rgba(139,90,43,0.10) 1.2px, transparent 1.2px); background-size: 14px 14px; }}
  .page-sticker-pill {{
    position: absolute;
    z-index: 5;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 999px;
    background: rgba(255,255,255,0.92);
    border: 1.5px solid {theme["accent"]};
    box-shadow: 0 3px 10px rgba(0,0,0,0.1);
  }}
  .page-textbox {{
    position: absolute;
    z-index: 6;
    line-height: 1.25;
    white-space: pre-wrap;
    word-break: break-word;
    padding: 6px 10px;
  }}
  .tb-bg-sticky {{ background: #fff0a8; border: 1px solid #e4cc68; border-radius: 6px; box-shadow: 0 6px 16px rgba(0,0,0,0.1); padding: 12px 14px; }}
  .tb-bg-card {{ background: rgba(255,255,255,0.94); border: 1.5px solid rgba(43,26,16,0.2); border-radius: 10px; box-shadow: 0 5px 14px rgba(0,0,0,0.08); padding: 10px 14px; }}
  .tb-bg-pill {{ background: #fde2e2; border: 1.5px solid #d4474b; border-radius: 999px; padding: 6px 16px; }}
  .frame-polaroid {{ padding: 8px 8px 18px; border-radius: 4px; background: #fff; box-shadow: 0 8px 20px rgba(0,0,0,0.1); }}
  .frame-washi {{ padding: 6px; border-radius: 6px; background: #fff; }}
  .frame-stamp {{ padding: 10px; background: #fffdf7; border: 3px dotted rgba(43,26,16,0.42); box-shadow: 0 6px 14px rgba(0,0,0,0.08); }}
  .frame-filmstrip {{ padding: 14px 8px; background: #1c1917; color: #fff; border-top: 6px dashed #fff; border-bottom: 6px dashed #fff; border-radius: 4px; }}
  .frame-torn {{ padding: 8px; background: #f6efe2; clip-path: polygon(0% 2%, 14% 0%, 30% 2%, 52% 0%, 74% 2%, 90% 0%, 100% 3%, 99% 97%, 82% 100%, 60% 98%, 35% 100%, 12% 98%, 0% 100%); }}
  .frame-pastel {{ padding: 10px; background: #fff0f3; border: 2px solid #f4c563; border-radius: 14px; }}
  .frame-double {{ padding: 8px; background: #fff; border: 3px double {theme["accent"]}; border-radius: 4px; }}
  .frame-clean {{ padding: 0; border: none; border-radius: 12px; overflow: hidden; background: transparent; }}
  .print-page:last-child {{ page-break-after: auto; }}
  .page-inner {{
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }}
  .cover-box {{
    height: 100%;
    padding: 14mm;
    border: 1px solid rgba(31, 48, 56, 0.22);
    border-top: 6px solid {theme["accent"]};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .cover-framed {{
    border: 3px double {theme["accent"]};
    outline: 1px solid rgba(31, 48, 56, 0.16);
    outline-offset: -8px;
  }}
  .cover-ribbon {{
    border-top: 10px solid {theme["accent"]};
  }}
  .cover-badge {{
    display: inline-block;
    padding: 4px 12px;
    background: {theme["accent"]};
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    margin-bottom: 12px;
  }}
  .cover-top, .cover-footer {{
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    opacity: 0.85;
  }}
  .cover-footer {{
    padding-top: 10px;
    border-top: 1px solid rgba(31, 48, 56, 0.18);
  }}
  .uppercase-label {{
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }}
  .cover-title {{
    margin: 0;
    font-size: 46px;
    line-height: 1.02;
    letter-spacing: -0.01em;
  }}
  .cover-subtitle {{ margin: 10px 0 0; font-size: 20px; font-weight: 500; }}
  .cover-dedication {{ margin: 14px 0 0; font-size: 15px; line-height: 1.55; max-width: 60ch; opacity: 0.85; }}

  .hero-split {{
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 24px;
    align-items: center;
  }}
  .stack {{ display: flex; flex-direction: column; gap: 16px; }}
  .grid-2 {{ display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: center; }}
  .grid-4 {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }}
  .grid-4 .slot-0 {{ grid-column: span 2; grid-row: span 1; }}
  .grid-editorial {{ display: grid; grid-template-columns: 1.45fr 1fr; gap: 14px; align-items: stretch; }}
  .grid-editorial .slot-0 {{ grid-row: span 2; }}
  .grid-editorial .slot-0 img {{ height: 100%; max-height: 112mm; object-fit: cover; }}
  .grid-editorial .photo-plate img {{ max-height: 54mm; }}
  .grid-filmstrip-combo {{ display: flex; gap: 14px; justify-content: center; align-items: center; padding: 12px 18px; background: #1d1917; border-top: 7px dashed rgba(255,255,255,0.88); border-bottom: 7px dashed rgba(255,255,255,0.88); border-radius: 6px; }}
  .grid-filmstrip-combo .photo-plate {{ flex: 1; background: #2b2522; border-color: rgba(255,255,255,0.18); color: #fff; padding: 6px; }}
  .grid-triptych {{ display: flex; justify-content: center; align-items: center; gap: 0; padding: 12px 6px; }}
  .grid-triptych .photo-plate {{ margin-left: -14px; width: 32%; }}
  .grid-triptych .photo-plate:first-child {{ margin-left: 0; }}
  .freestyle-stage {{ position: relative; width: 100%; height: 128mm; }}
  .fs-plate {{ position: absolute; box-shadow: 0 12px 24px rgba(0,0,0,0.16); }}
  .fs-plate img {{ max-height: 92mm; }}
  .grid-mosaic {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 6px 4px; }}
  .tilt-0 {{ transform: rotate(-1.8deg); }}
  .tilt-1 {{ transform: rotate(1.4deg) translateY(4px); }}
  .tilt-2 {{ transform: rotate(-1.2deg); }}
  .tilt-3 {{ transform: rotate(1.8deg) translateY(3px); }}
  .photo-plate {{
    position: relative;
    background: #ffffff;
    color: #1f3038;
    padding: 8px;
    border: 1px solid rgba(31, 48, 56, 0.16);
  }}
  .photo-plate img {{
    width: 100%;
    max-height: 112mm;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    display: block;
  }}
  .grid-4 .photo-plate img {{ max-height: 75mm; }}
  .caption {{ margin-top: 6px; font-size: 12px; opacity: 0.8; }}
  .dec-corner-mounts {{ border: 2px solid {theme["accent"]}; }}
  .dec-tape-strip::before {{
    content: "";
    position: absolute;
    top: -6px;
    left: 38%;
    width: 24%;
    height: 12px;
    background: {theme["accent"]};
    opacity: 0.72;
  }}
  .dec-double-rule {{ outline: 2px solid {theme["accent"]}; outline-offset: 4px; }}

  .entry-title {{ margin: 0 0 10px; font-size: 22px; }}
  .entry-body {{ margin: 0; font-size: 14px; line-height: 1.6; white-space: pre-line; }}
  .entry-body.large {{ font-size: 16px; line-height: 1.68; }}
  .author-line {{
    margin-top: 14px;
    padding-top: 10px;
    border-top: 1px solid rgba(31, 48, 56, 0.18);
    font-size: 13px;
    font-weight: 600;
  }}
  .notes-pair {{ display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }}
  .note-card {{
    position: relative;
    padding: 22px;
    background: rgba(255, 255, 255, 0.75);
    color: #1f3038;
    border: 1px solid rgba(31, 48, 56, 0.14);
    min-height: 115mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .note-kind {{
    font-size: 12px;
    font-weight: 700;
    color: {theme["accent"]};
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 8px;
  }}
  .roll-grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 16px; }}
  .roll-tag {{
    padding: 10px 12px;
    background: rgba(255,255,255,0.84);
    color: #2b1a10;
    border: 1px dashed rgba(31,48,56,0.28);
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 13px;
  }}
  .roll-tag span {{ font-size: 11px; opacity: 0.72; }}
  .page-footer {{
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    opacity: 0.7;
    padding-top: 8px;
    border-top: 1px solid rgba(31, 48, 56, 0.14);
  }}
</style>
</head>
<body>
  {''.join(page_sections)}
</body>
</html>
"""
    return doc, total_pages


async def _build_printable_bundle_html(
    book: Book,
    contributions: list[Contribution],
    photos_by_id: dict[str, ContributionPhoto],
    settings: Settings,
) -> tuple[str, int]:
    """Assemble A4 portrait printable tribute poster + cut-ready keepsake memory cards."""
    theme = THEMES_BY_ID.get(book.theme_id, THEMES_BY_ID["classic-linen"])
    editor_cfg = book.editor_config or {}
    cover_cfg = book.cover_config or {}
    font_family = _font_css(editor_cfg.get("font_id", "albert"))

    data_uris: dict[str, str] = {}
    for contrib in contributions:
        for photo in contrib.photos:
            pid_str = str(photo.id)
            if pid_str in data_uris:
                continue
            raw = await fetch_object(photo.original_key, "original", settings)
            b64 = base64.b64encode(raw).decode("ascii")
            data_uris[pid_str] = f"data:{photo.mime_type or 'image/jpeg'};base64,{b64}"

    poster_photos = list(data_uris.values())[:6]
    poster_tiles = "".join(
        f'<div class="poster-tile"><img src="{uri}" alt="Memory photo" /></div>'
        for uri in poster_photos
    )
    authors = sorted({c.author_name for c in contributions})
    author_chips = "".join(f'<span class="author-chip">{_esc(a)}</span>' for a in authors)
    dedication = _esc(cover_cfg.get("dedication") or book.description or "A printable keepsake of shared memories.")

    poster_sheet = f"""
    <section class="sheet">
      <div class="poster-frame">
        <div class="poster-head">
          <div class="eyebrow-tag">{_esc(_occasion_label(book))}</div>
          <h1 class="poster-title">{_esc(book.title)}</h1>
          {f'<div class="poster-sub">Dedicated to {_esc(book.recipient_name)}</div>' if book.recipient_name.strip() else ''}
          <p class="poster-dedication">{dedication}</p>
        </div>
        {f'<div class="poster-grid">{poster_tiles}</div>' if poster_tiles else ''}
        <div class="poster-roster">
          <div class="roster-label">With memories from {len(authors)} contributor(s)</div>
          <div class="chips">{author_chips}</div>
        </div>
      </div>
    </section>
    """

    # Build 2-up cut-ready keepsake cards per A4 portrait sheet
    card_blocks: list[str] = []
    for c in contributions:
        first_photo_uri = data_uris.get(str(c.photos[0].id)) if c.photos else None
        card_blocks.append(
            f"""
            <article class="cut-card">
              <div class="cut-card-top">
                {f'<img class="cut-photo" src="{first_photo_uri}" alt="Memory" />' if first_photo_uri else ''}
                <div class="cut-copy">
                  {f'<h2 class="cut-title">{_esc(c.title)}</h2>' if c.title else ''}
                  <p class="cut-body">{_esc(c.body[:420])}</p>
                </div>
              </div>
              <div class="cut-footer">
                <span>— {_esc(c.author_name)}{f' ({_esc(c.relationship_label)})' if c.relationship_label else ''}</span>
                <span>{_esc(book.title)}</span>
              </div>
            </article>
            """
        )

    card_sheets: list[str] = []
    for i in range(0, len(card_blocks), 2):
        pair_html = "".join(card_blocks[i : i + 2])
        card_sheets.append(
            f"""
            <section class="sheet">
              <div class="sheet-note">Printable Keepsake Cards · Cut along the dotted guides</div>
              <div class="cards-stack">{pair_html}</div>
            </section>
            """
        )

    total_sheets = 1 + len(card_sheets)
    doc = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page {{ size: A4 portrait; margin: 0; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 0;
    font-family: {font_family};
    color: {theme["ink"]};
    background: {theme["paper_bg"]};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}
  .sheet {{
    width: 210mm;
    height: 297mm;
    padding: 14mm;
    background: {theme["paper_bg"]};
    display: flex;
    flex-direction: column;
    page-break-after: always;
    overflow: hidden;
  }}
  .sheet:last-child {{ page-break-after: auto; }}
  .poster-frame {{
    flex: 1;
    border: 3px double {theme["accent"]};
    padding: 14mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 16px;
  }}
  .eyebrow-tag {{
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: {theme["accent"]};
  }}
  .poster-title {{ margin: 8px 0 6px; font-size: 40px; line-height: 1.04; }}
  .poster-sub {{ font-size: 18px; font-weight: 600; }}
  .poster-dedication {{ margin: 10px 0 0; font-size: 14px; line-height: 1.55; opacity: 0.85; }}
  .poster-grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }}
  .poster-tile {{
    background: #ffffff;
    padding: 5px;
    border: 1px solid rgba(31, 48, 56, 0.16);
  }}
  .poster-tile img {{ width: 100%; aspect-ratio: 1 / 1; object-fit: cover; display: block; }}
  .roster-label {{ font-size: 12px; font-weight: 600; margin-bottom: 8px; opacity: 0.8; }}
  .chips {{ display: flex; flex-wrap: wrap; gap: 6px; }}
  .author-chip {{
    padding: 4px 10px;
    border: 1px solid rgba(31, 48, 56, 0.22);
    font-size: 12px;
  }}
  .sheet-note {{ font-size: 11px; opacity: 0.7; margin-bottom: 10px; text-align: center; }}
  .cards-stack {{
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12mm;
  }}
  .cut-card {{
    height: 122mm;
    border: 2px dashed {theme["accent"]};
    background: rgba(255, 255, 255, 0.86);
    color: #1f3038;
    padding: 10mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .cut-card-top {{
    display: flex;
    gap: 14px;
    align-items: flex-start;
  }}
  .cut-photo {{
    width: 62mm;
    height: 62mm;
    object-fit: cover;
    border: 1px solid rgba(31, 48, 56, 0.18);
    flex-shrink: 0;
  }}
  .cut-title {{ margin: 0 0 8px; font-size: 18px; }}
  .cut-body {{ margin: 0; font-size: 13px; line-height: 1.55; white-space: pre-line; }}
  .cut-footer {{
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 600;
    padding-top: 8px;
    border-top: 1px solid rgba(31, 48, 56, 0.16);
  }}
</style>
</head>
<body>
  {poster_sheet}
  {''.join(card_sheets)}
</body>
</html>
"""
    return doc, total_sheets


async def _render_html_via_pdf_service(html_doc: str, landscape: bool, settings: Settings) -> bytes:
    """Delegate HTML-to-PDF rendering to the internal `pdf` service bound via PDF_SERVICE_URL."""
    base_url = (os.environ.get("PDF_SERVICE_URL") or settings.pdf_service_url or "").strip()
    if not base_url:
        raise RuntimeError(
            "PDF_SERVICE_URL is not configured. Use `vercel dev` or point PDF_SERVICE_URL to the internal pdf_service."
        )

    render_url = urljoin(base_url.rstrip("/") + "/", "render")
    headers: dict[str, str] = {"Content-Type": "application/json"}
    service_secret = (os.environ.get("PDF_SERVICE_SECRET") or settings.pdf_service_secret or "").strip()
    if service_secret:
        headers["X-Internal-Secret"] = service_secret

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            render_url,
            json={"html": html_doc, "landscape": landscape, "format": "A4"},
            headers=headers,
        )
        if resp.status_code != 200:
            raise RuntimeError(f"PDF service returned {resp.status_code}: {resp.text[:300]}")
        return resp.content


async def compute_export_page_count(db: AsyncSession, book: Book, job_type: str) -> int:
    """Compute the exact page/sheet count for a PDF export without rendering or storing it."""
    if job_type == "printable_bundle":
        count_res = await db.execute(
            select(func.count(Contribution.id)).where(
                Contribution.book_id == book.id,
                Contribution.is_hidden.is_(False),
            )
        )
        visible_count = int(count_res.scalar_one() or 0)
        return 1 + math.ceil(visible_count / 2)

    pages = await db.execute(
        select(Book).options(selectinload(Book.pages)).where(Book.id == book.id)
    )
    loaded_book = pages.scalar_one()
    if not loaded_book.pages:
        generated = await regenerate_book_pages(db, loaded_book)
        return len(generated)
    return len(loaded_book.pages)


async def render_pdf_bytes_for_job(
    db: AsyncSession,
    book: Book,
    job_type: str,
    settings: Settings,
) -> tuple[bytes, int]:
    """Build print HTML and render PDF bytes on-the-fly via the internal PDF service (no storage write)."""
    book_res = await db.execute(
        select(Book).options(selectinload(Book.pages)).where(Book.id == book.id)
    )
    loaded_book = book_res.scalar_one()
    if not loaded_book.pages:
        await regenerate_book_pages(db, loaded_book)
        await db.refresh(loaded_book, attribute_names=["pages"])

    photo_res = await db.execute(select(ContributionPhoto).where(ContributionPhoto.book_id == loaded_book.id))
    photos_by_id = {str(p.id): p for p in photo_res.scalars().all()}

    if job_type == "printable_bundle":
        contrib_res = await db.execute(
            select(Contribution)
            .options(selectinload(Contribution.photos))
            .where(Contribution.book_id == loaded_book.id, Contribution.is_hidden.is_(False))
            .order_by(Contribution.sort_order.asc(), Contribution.created_at.asc())
        )
        contributions = list(contrib_res.scalars().all())
        html_doc, page_count = await _build_printable_bundle_html(loaded_book, contributions, photos_by_id, settings)
        landscape = False
    else:
        html_doc, page_count = await _build_book_print_html(loaded_book, photos_by_id, settings)
        landscape = True

    pdf_bytes = await _render_html_via_pdf_service(html_doc, landscape, settings)
    return pdf_bytes, page_count
