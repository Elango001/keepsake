from io import BytesIO
from pathlib import Path

from fastapi import HTTPException, status
from PIL import Image, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_ORIGINAL_DIM = 2400
MAX_PREVIEW_DIM = 1400


def _load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def _resize_within(image: Image.Image, max_dim: int) -> Image.Image:
    w, h = image.size
    if max(w, h) <= max_dim:
        return image
    scale = max_dim / float(max(w, h))
    new_size = (max(1, int(w * scale)), max(1, int(h * scale)))
    return image.resize(new_size, Image.Resampling.LANCZOS)


def process_original_image(raw_bytes: bytes) -> tuple[bytes, str, int, int]:
    """Validate uploaded image bytes and store a single print-friendly JPEG copy.

    Returns:
        (original_jpeg_bytes, mime_type, width, height)
    """
    try:
        img = Image.open(BytesIO(raw_bytes))
        img.verify()
        img = Image.open(BytesIO(raw_bytes))
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported or corrupted image file. Please upload JPEG, PNG, or WEBP.",
        ) from exc

    if img.format not in ALLOWED_IMAGE_FORMATS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed: JPEG, PNG, WEBP.",
        )

    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", img.size, (247, 249, 250))
        if img.mode == "P":
            img = img.convert("RGBA")
        bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
        img = bg
    elif img.mode != "RGB":
        img = img.convert("RGB")

    original_img = _resize_within(img, MAX_ORIGINAL_DIM)
    orig_w, orig_h = original_img.size

    orig_buf = BytesIO()
    original_img.save(orig_buf, format="JPEG", quality=85, optimize=True)
    return orig_buf.getvalue(), "image/jpeg", orig_w, orig_h


def apply_watermark(original_bytes: bytes) -> bytes:
    """Apply a server-side tiled and corner-badge watermark on the fly for unpaid previews."""
    with Image.open(BytesIO(original_bytes)) as img:
        preview_img = _resize_within(img.convert("RGB"), MAX_PREVIEW_DIM).convert("RGBA")
    pw, ph = preview_img.size

    overlay = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    tile_layer = Image.new("RGBA", (pw * 2, ph * 2), (0, 0, 0, 0))
    tile_draw = ImageDraw.Draw(tile_layer)

    font_size = max(18, int(min(pw, ph) * 0.042))
    font = _load_font(font_size)
    label = "KEEPSAKE PREVIEW"

    step_x = max(240, int(font_size * 11.5))
    step_y = max(140, int(font_size * 5.5))
    for y in range(0, ph * 2, step_y):
        x_offset = (step_x // 2) if ((y // step_y) % 2 == 1) else 0
        for x in range(-step_x, pw * 2, step_x):
            px = x + x_offset
            tile_draw.text((px + 1, y + 1), label, font=font, fill=(15, 23, 30, 58))
            tile_draw.text((px, y), label, font=font, fill=(255, 255, 255, 92))

    rotated = tile_layer.rotate(28, resample=Image.Resampling.BICUBIC, expand=False)
    crop_x = (rotated.width - pw) // 2
    crop_y = (rotated.height - ph) // 2
    overlay.alpha_composite(rotated.crop((crop_x, crop_y, crop_x + pw, crop_y + ph)))

    # Corner stamp so even small crops carry unmistakable watermark branding
    badge_font = _load_font(max(13, int(min(pw, ph) * 0.026)))
    badge_text = "Keepsake · Free Preview"
    draw = ImageDraw.Draw(overlay)
    bbox = draw.textbbox((0, 0), badge_text, font=badge_font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pad_x, pad_y = 14, 8
    margin = 16
    bx1 = max(8, pw - tw - pad_x * 2 - margin)
    by1 = max(8, ph - th - pad_y * 2 - margin)
    bx2 = min(pw - 8, bx1 + tw + pad_x * 2)
    by2 = min(ph - 8, by1 + th + pad_y * 2)
    draw.rectangle([bx1, by1, bx2, by2], fill=(31, 48, 56, 175))
    draw.text((bx1 + pad_x, by1 + pad_y - 1), badge_text, font=badge_font, fill=(255, 255, 255, 235))

    watermarked = Image.alpha_composite(preview_img, overlay).convert("RGB")
    wm_buf = BytesIO()
    watermarked.save(wm_buf, format="JPEG", quality=85, optimize=True)
    return wm_buf.getvalue()
