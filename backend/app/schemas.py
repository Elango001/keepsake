import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field

OccasionType = Literal[
    "birthday",
    "farewell",
    "anniversary",
    "family",
    "friendship",
    "christmas",
    "new_year",
    "custom",
]
ContributionKind = Literal["photo_memory", "story", "letter"]
BookStatus = Literal["collecting", "ready", "archived"]
SkuCode = Literal[
    "watermark_pdf",
    "premium_theme",
    "custom_cover",
    "decoration_pack",
    "printable_bundle",
    "complete_bundle",
]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    display_name: str
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class CoverConfig(BaseModel):
    subtitle: str = Field(default="", max_length=160)
    dedication: str = Field(default="", max_length=300)
    accent_color: str = Field(default="#0d7480", max_length=24)
    cover_style: Literal["standard", "framed", "ribbon"] = "standard"
    badge_text: str = Field(default="", max_length=48)
    custom_occasion: str = Field(default="", max_length=64)
    compiled_by: str = Field(default="", max_length=120)
    milestone_date: str = Field(default="", max_length=64)
    friend_prompt: str = Field(default="", max_length=200)
    cover_photo_id: str | None = Field(default=None, max_length=64)
    preset_id: str = Field(default="", max_length=64)
    paper_texture: str = Field(default="", max_length=32)
    paper_tint: str = Field(default="", max_length=24)
    frame_style: str = Field(default="", max_length=32)
    tape_colors: list[str] = Field(default_factory=list)


class EditorConfig(BaseModel):
    font_id: Literal["albert", "imbue-serif", "typewriter"] = "albert"
    decoration_id: Literal["none", "corner-mounts", "tape-strip", "double-rule"] = "none"
    text_align: Literal["left", "center"] = "left"


class BookCreate(BaseModel):
    title: str = Field(min_length=2, max_length=140)
    recipient_name: str = Field(default="", max_length=120)
    occasion: OccasionType = "birthday"
    description: str | None = Field(default=None, max_length=600)
    theme_id: str = Field(default="classic-linen", max_length=60)
    cover_config: CoverConfig = Field(default_factory=CoverConfig)


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=140)
    recipient_name: str | None = Field(default=None, max_length=120)
    occasion: OccasionType | None = None
    description: str | None = Field(default=None, max_length=600)
    theme_id: str | None = Field(default=None, max_length=60)
    cover_config: CoverConfig | None = None
    editor_config: EditorConfig | None = None
    is_public_preview: bool | None = None
    status: BookStatus | None = None


class PhotoOut(BaseModel):
    id: uuid.UUID
    url: str
    caption: str | None = None
    width: int
    height: int
    watermarked: bool
    sort_order: int


class ContributionOut(BaseModel):
    id: uuid.UUID
    book_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    relationship_label: str | None = None
    kind: str
    title: str | None = None
    body: str
    memory_when_where: str | None = None
    song_memory: str | None = None
    sticker_icon: str | None = None
    sort_order: int
    is_hidden: bool
    created_at: datetime
    updated_at: datetime
    photos: list[PhotoOut] = Field(default_factory=list)
    can_edit: bool = False


class ContributionCreate(BaseModel):
    author_name: str = Field(min_length=1, max_length=100)
    relationship_label: str | None = Field(default=None, max_length=80)
    kind: ContributionKind = "photo_memory"
    title: str | None = Field(default=None, max_length=140)
    body: str = Field(min_length=1, max_length=4000)
    memory_when_where: str | None = Field(default=None, max_length=120)
    song_memory: str | None = Field(default=None, max_length=140)
    sticker_icon: str | None = Field(default=None, max_length=32)


class ContributionUpdate(BaseModel):
    author_name: str | None = Field(default=None, min_length=1, max_length=100)
    relationship_label: str | None = Field(default=None, max_length=80)
    kind: ContributionKind | None = None
    title: str | None = Field(default=None, max_length=140)
    body: str | None = Field(default=None, min_length=1, max_length=4000)
    memory_when_where: str | None = Field(default=None, max_length=120)
    song_memory: str | None = Field(default=None, max_length=140)
    sticker_icon: str | None = Field(default=None, max_length=32)
    is_hidden: bool | None = None
    sort_order: int | None = None


class BookPageOut(BaseModel):
    id: uuid.UUID | str
    page_number: int
    layout_type: str
    payload: dict[str, Any]


class BookCapabilities(BaseModel):
    watermark_free: bool = False
    pdf_export: bool = False
    premium_themes: bool = False
    custom_cover: bool = False
    decoration_pack: bool = False
    printable_bundle: bool = False


class BookSummaryOut(BaseModel):
    id: uuid.UUID
    title: str
    recipient_name: str
    occasion: str
    description: str | None
    theme_id: str
    cover_config: dict[str, Any]
    editor_config: dict[str, Any]
    invite_token: str
    is_public_preview: bool
    status: str
    watermark_enabled: bool
    capabilities: BookCapabilities
    contribution_count: int
    photo_count: int
    page_count: int
    created_at: datetime
    updated_at: datetime


class BookDetailOut(BookSummaryOut):
    contributions: list[ContributionOut]
    pages: list[BookPageOut]


class PublicBookInviteOut(BaseModel):
    id: uuid.UUID
    title: str
    recipient_name: str
    occasion: str
    description: str | None
    theme_id: str
    cover_config: dict[str, Any]
    editor_config: dict[str, Any]
    status: str
    watermark_enabled: bool
    contribution_count: int
    photo_count: int
    pages: list[BookPageOut]
    my_contributions: list[ContributionOut] = Field(default_factory=list)
    is_owner: bool = False


class PageReorderRequest(BaseModel):
    page_ids: list[uuid.UUID]


FrameStyle = Literal[
    "polaroid",
    "washi",
    "stamp",
    "filmstrip",
    "torn",
    "pastel",
    "double",
    "clean",
]

PaperTextureStyle = Literal["dots", "ruled", "linen", "kraft", "plain"]

HeadingFontStyle = Literal["display", "handwritten", "clean", "serif", "typewriter"]


class PageSticker(BaseModel):
    id: str = Field(max_length=64)
    icon: str = Field(max_length=40)
    text: str = Field(default="", max_length=40)
    x: float = Field(ge=0.0, le=96.0, default=82.0)
    y: float = Field(ge=0.0, le=92.0, default=12.0)
    rotate: float = Field(ge=-45.0, le=45.0, default=0.0)
    scale: float = Field(ge=0.6, le=2.0, default=1.0)
    color: str = Field(default="#d4474b", max_length=24)


class PageTextBox(BaseModel):
    id: str = Field(max_length=64)
    text: str = Field(min_length=1, max_length=1000)
    x: float = Field(ge=2.0, le=96.0, default=50.0)
    y: float = Field(ge=2.0, le=94.0, default=22.0)
    width: float = Field(ge=14.0, le=90.0, default=38.0)
    font: HeadingFontStyle = "display"
    font_size: int = Field(ge=12, le=56, default=24)
    color: str = Field(default="#2b1a10", max_length=24)
    bg_style: Literal["none", "sticky", "card", "pill"] = "none"
    align: Literal["left", "center", "right"] = "center"
    rotate: float = Field(ge=-45.0, le=45.0, default=0.0)


class PageItemEdit(BaseModel):
    contribution_id: str = Field(max_length=64)
    title: str | None = Field(default=None, max_length=140)
    body: str | None = Field(default=None, max_length=4000)
    author_name: str | None = Field(default=None, max_length=100)
    relationship_label: str | None = Field(default=None, max_length=80)
    memory_when_where: str | None = Field(default=None, max_length=120)
    song_memory: str | None = Field(default=None, max_length=140)
    sticker_icon: str | None = Field(default=None, max_length=32)
    photo_angles: dict[str, float] | None = None
    photo_captions: dict[str, str] | None = None


class CoverPageEdit(BaseModel):
    title: str | None = Field(default=None, max_length=140)
    recipient_name: str | None = Field(default=None, max_length=120)
    subtitle: str | None = Field(default=None, max_length=160)
    dedication: str | None = Field(default=None, max_length=300)
    compiled_by: str | None = Field(default=None, max_length=120)
    milestone_date: str | None = Field(default=None, max_length=64)
    badge_text: str | None = Field(default=None, max_length=48)
    cover_photo_id: str | None = Field(default=None, max_length=64)


class FreestylePhotoPlacement(BaseModel):
    x: float = Field(ge=2.0, le=98.0, default=50.0)
    y: float = Field(ge=2.0, le=98.0, default=45.0)
    w: float = Field(ge=12.0, le=90.0, default=30.0)
    rotate: float = Field(ge=-45.0, le=45.0, default=0.0)
    z: int = Field(ge=1, le=50, default=1)
    frame: FrameStyle | None = None


CollageLayoutType = Literal[
    "collage_two",
    "collage_grid",
    "scrapbook_mosaic",
    "editorial_feature",
    "filmstrip_strip",
    "diamond_triptych",
    "freestyle",
]


class CreateCollagePageRequest(BaseModel):
    title: str | None = Field(default=None, max_length=140)
    caption: str = Field(default="", max_length=1000)
    layout_type: CollageLayoutType = "editorial_feature"
    photo_ids: list[uuid.UUID] = Field(min_length=1, max_length=8)
    frame_style: FrameStyle | None = None
    photo_layout: dict[str, FreestylePhotoPlacement] | None = None


class UpdatePageLayoutRequest(BaseModel):
    layout_type: Literal[
        "cover",
        "hero_photo_note",
        "collage_two",
        "collage_grid",
        "scrapbook_mosaic",
        "editorial_feature",
        "filmstrip_strip",
        "diamond_triptych",
        "freestyle",
        "letter_spread",
        "notes_pair",
    ] | None = None
    frame_style: FrameStyle | None = None
    paper_texture: PaperTextureStyle | None = None
    paper_tint: str | None = Field(default=None, max_length=24)
    heading_font: HeadingFontStyle | None = None
    text_align: Literal["left", "center"] | None = None
    stickers: list[PageSticker] | None = Field(default=None, max_length=16)
    text_boxes: list[PageTextBox] | None = Field(default=None, max_length=20)
    photo_layout: dict[str, FreestylePhotoPlacement] | None = None
    items_edits: list[PageItemEdit] | None = None
    cover_edits: CoverPageEdit | None = None


class BatchPagePatchItem(UpdatePageLayoutRequest):
    page_id: uuid.UUID


class BatchPageUpdateRequest(BaseModel):
    pages: list[BatchPagePatchItem] = Field(min_length=1, max_length=60)


class CreateOrderRequest(BaseModel):
    sku: SkuCode


class OrderOut(BaseModel):
    id: uuid.UUID
    book_id: uuid.UUID
    sku: str
    amount_inr: int
    currency: str
    provider: str
    provider_order_id: str
    provider_payment_id: str | None = None
    status: str
    razorpay_key_id: str | None = None
    created_at: datetime
    paid_at: datetime | None = None


class VerifyPaymentRequest(BaseModel):
    provider_order_id: str
    provider_payment_id: str
    provider_signature: str = ""


class BookEntitlementsOut(BaseModel):
    book_id: uuid.UUID
    active_skus: list[str]
    capabilities: BookCapabilities
    orders: list[OrderOut]


class PdfJobOut(BaseModel):
    id: uuid.UUID
    book_id: uuid.UUID
    job_type: str = "book"
    status: str
    page_count: int | None = None
    file_size_bytes: int | None = None
    error_message: str | None = None
    download_url: str | None = None
    created_at: datetime
    completed_at: datetime | None = None


class TrackEventRequest(BaseModel):
    event_name: Literal[
        "invite_shared",
        "contributor_cta_clicked",
        "sample_book_opened",
    ]
    book_id: uuid.UUID | None = None
    properties: dict[str, Any] = Field(default_factory=dict)
