export type OccasionType =
  | "birthday"
  | "farewell"
  | "anniversary"
  | "family"
  | "friendship"
  | "christmas"
  | "new_year"
  | "custom";
export type ContributionKind = "photo_memory" | "story" | "letter";
export type SkuCode =
  | "watermark_pdf"
  | "premium_theme"
  | "custom_cover"
  | "decoration_pack"
  | "printable_bundle"
  | "complete_bundle";

export interface User {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
}

export interface ThemeInfo {
  id: string;
  name: string;
  description: string;
  paper_bg: string;
  accent: string;
  ink: string;
  is_premium: boolean;
}

export interface StyleOption {
  id: string;
  name: string;
  css?: string;
  is_premium: boolean;
}

export interface OccasionInfo {
  id: OccasionType;
  label: string;
}

export interface SkuInfo {
  sku: SkuCode;
  name: string;
  description: string;
  price_inr: number;
  grants: string[];
}

export interface BookCapabilities {
  watermark_free: boolean;
  pdf_export: boolean;
  premium_themes: boolean;
  custom_cover: boolean;
  decoration_pack: boolean;
  printable_bundle: boolean;
}

export type FrameStyle =
  | "polaroid"
  | "washi"
  | "stamp"
  | "filmstrip"
  | "torn"
  | "pastel"
  | "double"
  | "clean";

export type PaperTextureStyle = "dots" | "ruled" | "linen" | "kraft" | "plain";
export type HeadingFontStyle = "display" | "handwritten" | "clean" | "serif" | "typewriter";

export interface PageSticker {
  id: string;
  icon: string;
  text: string;
  x: number;
  y: number;
  rotate: number;
  scale: number;
  color: string;
}

export interface PageTextBox {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  font: HeadingFontStyle;
  font_size: number;
  color: string;
  bg_style: "none" | "sticky" | "card" | "pill";
  align: "left" | "center" | "right";
  rotate: number;
}

export interface ScrapbookDesignPreset {
  id: string;
  occasion: OccasionType;
  name: string;
  tagline: string;
  theme_id: string;
  paper_texture: PaperTextureStyle;
  paper_tint: string;
  accent_color: string;
  tape_colors: [string, string];
  frame_style: FrameStyle;
  heading_font: HeadingFontStyle;
  suggested_stickers: string[];
  cover_subtitle: string;
}

export interface CoverConfig {
  subtitle?: string;
  dedication?: string;
  accent_color?: string;
  cover_style?: "standard" | "framed" | "ribbon";
  badge_text?: string;
  custom_occasion?: string;
  compiled_by?: string;
  milestone_date?: string;
  friend_prompt?: string;
  cover_photo_id?: string | null;
  preset_id?: string;
  paper_texture?: PaperTextureStyle | "";
  paper_tint?: string;
  frame_style?: FrameStyle | "";
  tape_colors?: string[];
}

export interface OccasionProfile {
  label: string;
  cover_badge: string;
  default_prompt: string;
  paper_texture: "dots" | "ruled" | "linen" | "kraft";
  tape_colors: [string, string];
}

export interface EditorConfig {
  font_id?: "albert" | "imbue-serif" | "typewriter";
  decoration_id?: "none" | "corner-mounts" | "tape-strip" | "double-rule";
  text_align?: "left" | "center";
}

export interface PhotoOut {
  id: string;
  url: string;
  caption: string | null;
  width: number;
  height: number;
  watermarked: boolean;
  sort_order: number;
}

export interface ContributionOut {
  id: string;
  book_id: string;
  author_id: string;
  author_name: string;
  relationship_label: string | null;
  kind: ContributionKind;
  title: string | null;
  body: string;
  memory_when_where?: string | null;
  song_memory?: string | null;
  sticker_icon?: string | null;
  sort_order: number;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  photos: PhotoOut[];
  can_edit: boolean;
}

export interface BookPageItem {
  contribution_id: string;
  author_name: string;
  relationship_label: string | null;
  title: string | null;
  body: string;
  kind: string;
  memory_when_where?: string | null;
  song_memory?: string | null;
  sticker_icon?: string | null;
  photo_angles?: Record<string, number>;
  photo_captions?: Record<string, string>;
  photos: PhotoOut[];
}

export interface FreestylePhotoPlacement {
  x: number;
  y: number;
  w: number;
  rotate: number;
  z: number;
  frame?: FrameStyle;
}

export type CollageLayoutType =
  | "hero_photo_note"
  | "editorial_feature"
  | "filmstrip_strip"
  | "diamond_triptych"
  | "collage_two"
  | "collage_grid"
  | "scrapbook_mosaic"
  | "freestyle";

export interface BookPage {
  id: string;
  page_number: number;
  layout_type:
    | "cover"
    | CollageLayoutType
    | "letter_spread"
    | "notes_pair"
    | "roll_call";
  payload: {
    title?: string;
    recipient_name?: string;
    occasion?: string;
    description?: string;
    theme_id?: string;
    cover_config?: CoverConfig;
    cover_photo?: PhotoOut;
    editor_config?: EditorConfig;
    contributor_count?: number;
    memory_count?: number;
    photo_count?: number;
    compiled_by?: string;
    frame_style?: FrameStyle;
    paper_texture?: PaperTextureStyle;
    paper_tint?: string;
    heading_font?: HeadingFontStyle;
    text_align?: "left" | "center";
    stickers?: PageSticker[];
    text_boxes?: PageTextBox[];
    photo_layout?: Record<string, FreestylePhotoPlacement>;
    signatures?: Array<{
      author_name: string;
      relationship_label?: string | null;
      sticker_icon?: string | null;
    }>;
    items?: BookPageItem[];
  };
}

export interface BookSummary {
  id: string;
  title: string;
  recipient_name: string;
  occasion: OccasionType;
  description: string | null;
  theme_id: string;
  cover_config: CoverConfig;
  editor_config: EditorConfig;
  invite_token: string;
  is_public_preview: boolean;
  status: "collecting" | "ready" | "archived";
  watermark_enabled: boolean;
  capabilities: BookCapabilities;
  contribution_count: number;
  photo_count: number;
  page_count: number;
  created_at: string;
  updated_at: string;
}

export interface BookDetail extends BookSummary {
  contributions: ContributionOut[];
  pages: BookPage[];
}

export interface PublicBookInvite {
  id: string;
  title: string;
  recipient_name: string;
  occasion: OccasionType;
  description: string | null;
  theme_id: string;
  cover_config: CoverConfig;
  editor_config: EditorConfig;
  status: "collecting" | "ready" | "archived";
  watermark_enabled: boolean;
  contribution_count: number;
  photo_count: number;
  pages: BookPage[];
  my_contributions: ContributionOut[];
  is_owner: boolean;
}

export interface OrderOut {
  id: string;
  book_id: string;
  sku: SkuCode;
  amount_inr: number;
  currency: string;
  provider: "mock" | "razorpay";
  provider_order_id: string;
  provider_payment_id: string | null;
  status: string;
  razorpay_key_id: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface BookEntitlements {
  book_id: string;
  active_skus: SkuCode[];
  capabilities: BookCapabilities;
  orders: OrderOut[];
}

export interface PdfJobOut {
  id: string;
  book_id: string;
  job_type: "book" | "printable_bundle";
  status: "pending" | "rendering" | "completed" | "failed";
  page_count: number | null;
  file_size_bytes: number | null;
  error_message: string | null;
  download_url: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AnalyticsMetrics {
  creator: {
    books_created: number;
    total_contributions: number;
    contributions_per_book: number;
    paid_books: number;
    paid_orders: number;
    total_revenue_inr: number;
    average_purchase_value_inr: number;
    free_to_paid_conversion_pct: number;
    pdf_downloads: number;
    printable_downloads: number;
    invites_shared: number;
  };
  funnel: Record<string, number>;
  validation_target: {
    books_created: number;
    books_goal: number;
    paying_customers: number;
    paying_customers_goal: number;
    repeat_creators: number;
  };
}

export interface PagePatchPayload {
  layout_type?: CollageLayoutType | "letter_spread" | "notes_pair";
  frame_style?: FrameStyle;
  paper_texture?: PaperTextureStyle;
  paper_tint?: string;
  heading_font?: HeadingFontStyle;
  text_align?: "left" | "center";
  stickers?: PageSticker[];
  text_boxes?: PageTextBox[];
  photo_layout?: Record<string, FreestylePhotoPlacement>;
  items_edits?: Array<{
    contribution_id: string;
    title?: string | null;
    body?: string | null;
    author_name?: string | null;
    relationship_label?: string | null;
    memory_when_where?: string | null;
    song_memory?: string | null;
    sticker_icon?: string | null;
    photo_angles?: Record<string, number>;
    photo_captions?: Record<string, string>;
  }>;
  cover_edits?: {
    title?: string | null;
    recipient_name?: string | null;
    subtitle?: string | null;
    dedication?: string | null;
    compiled_by?: string | null;
    milestone_date?: string | null;
    badge_text?: string | null;
    cover_photo_id?: string | null;
  };
}

export interface CatalogResponse {
  themes: ThemeInfo[];
  fonts: StyleOption[];
  decorations: StyleOption[];
  cover_styles: StyleOption[];
  occasions: OccasionInfo[];
  occasion_profiles?: Record<string, OccasionProfile>;
  scrapbook_designs?: ScrapbookDesignPreset[];
  frame_styles?: Array<{ id: FrameStyle; name: string; description: string }>;
  paper_textures?: Array<{ id: PaperTextureStyle; name: string }>;
  sticker_icons?: Array<{ id: string; label: string; category: string }>;
  skus: SkuInfo[];
}

const TOKEN_STORAGE_KEY = "keepsake_access_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const authToken = token !== undefined ? token : getStoredToken();
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const json = await res.json();
      if (typeof json.detail === "string") {
        detail = json.detail;
      } else if (Array.isArray(json.detail) && json.detail[0]?.msg) {
        detail = json.detail[0].msg;
      }
    } catch {
      // keep default
    }
    throw new ApiError(detail, res.status);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  getCatalog: () => request<CatalogResponse>("/api/meta/catalog"),
  getBillingCatalog: () =>
    request<{ payments_provider: "mock" | "razorpay"; currency: string; skus: SkuInfo[] }>("/api/billing/catalog"),

  register: (payload: { email: string; password: string; display_name: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: (token?: string | null) => request<User>("/api/auth/me", {}, token),

  listBooks: () => request<BookSummary[]>("/api/books"),
  createBook: (payload: {
    title: string;
    recipient_name?: string;
    occasion: OccasionType;
    description?: string;
    theme_id: string;
    cover_config?: CoverConfig;
  }) => request<BookDetail>("/api/books", { method: "POST", body: JSON.stringify(payload) }),
  getBook: (bookId: string) => request<BookDetail>(`/api/books/${bookId}`),
  updateBook: (bookId: string, payload: Record<string, unknown>) =>
    request<BookDetail>(`/api/books/${bookId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteBook: (bookId: string) => request<void>(`/api/books/${bookId}`, { method: "DELETE" }),
  regenerateInvite: (bookId: string) =>
    request<BookSummary>(`/api/books/${bookId}/regenerate-invite`, { method: "POST" }),
  generatePages: (bookId: string) =>
    request<BookPage[]>(`/api/books/${bookId}/generate-pages`, { method: "POST" }),
  reorderPages: (bookId: string, pageIds: string[]) =>
    request<BookPage[]>(`/api/books/${bookId}/pages/reorder`, {
      method: "PUT",
      body: JSON.stringify({ page_ids: pageIds }),
    }),
  createCollagePage: (
    bookId: string,
    payload: {
      title?: string;
      caption?: string;
      layout_type: Exclude<CollageLayoutType, "hero_photo_note">;
      photo_ids: string[];
      frame_style?: FrameStyle;
      photo_layout?: Record<string, FreestylePhotoPlacement>;
    }
  ) =>
    request<BookPage>(`/api/books/${bookId}/pages/collage`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deletePage: (bookId: string, pageId: string) =>
    request<BookPage[]>(`/api/books/${bookId}/pages/${pageId}`, {
      method: "DELETE",
    }),
  updatePage: (bookId: string, pageId: string, payload: PagePatchPayload) =>
    request<BookPage>(`/api/books/${bookId}/pages/${pageId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  batchUpdatePages: (
    bookId: string,
    pages: Array<{ page_id: string } & PagePatchPayload>,
    options?: { keepalive?: boolean }
  ) =>
    request<BookPage[]>(`/api/books/${bookId}/pages/batch`, {
      method: "PUT",
      body: JSON.stringify({ pages }),
      keepalive: options?.keepalive,
    }),
  updatePageLayout: (
    bookId: string,
    pageId: string,
    layoutType: "hero_photo_note" | "collage_two" | "collage_grid" | "scrapbook_mosaic" | "letter_spread" | "notes_pair"
  ) =>
    request<BookPage>(`/api/books/${bookId}/pages/${pageId}`, {
      method: "PATCH",
      body: JSON.stringify({ layout_type: layoutType }),
    }),

  getInviteView: (inviteToken: string) => request<PublicBookInvite>(`/api/invite/${inviteToken}`),
  createContribution: (
    inviteToken: string,
    payload: {
      author_name: string;
      relationship_label?: string;
      kind: ContributionKind;
      title?: string;
      body: string;
      memory_when_where?: string;
      song_memory?: string;
      sticker_icon?: string;
    }
  ) =>
    request<ContributionOut>(`/api/invite/${inviteToken}/contributions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadPhoto: (contributionId: string, file: File, caption?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (caption) {
      form.append("caption", caption);
    }
    return request<PhotoOut>(`/api/contributions/${contributionId}/photos`, {
      method: "POST",
      body: form,
    });
  },
  updateContribution: (contributionId: string, payload: Record<string, unknown>) =>
    request<ContributionOut>(`/api/contributions/${contributionId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteContribution: (contributionId: string) =>
    request<void>(`/api/contributions/${contributionId}`, { method: "DELETE" }),
  deletePhoto: (photoId: string) => request<void>(`/api/photos/${photoId}`, { method: "DELETE" }),

  getBookEntitlements: (bookId: string) => request<BookEntitlements>(`/api/books/${bookId}/entitlements`),
  createOrder: (bookId: string, sku: SkuCode) =>
    request<OrderOut>(`/api/books/${bookId}/orders`, {
      method: "POST",
      body: JSON.stringify({ sku }),
    }),
  verifyPayment: (payload: { provider_order_id: string; provider_payment_id: string; provider_signature?: string }) =>
    request<OrderOut>("/api/payments/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  requestPdfExport: (bookId: string) => request<PdfJobOut>(`/api/books/${bookId}/pdf`, { method: "POST" }),
  listPdfExports: (bookId: string) => request<PdfJobOut[]>(`/api/books/${bookId}/pdf`),
  requestPrintableExport: (bookId: string) =>
    request<PdfJobOut>(`/api/books/${bookId}/printables`, { method: "POST" }),
  listPrintableExports: (bookId: string) => request<PdfJobOut[]>(`/api/books/${bookId}/printables`),
  trackEvent: (
    eventName: "invite_shared" | "contributor_cta_clicked" | "sample_book_opened",
    bookId?: string,
    properties: Record<string, unknown> = {}
  ) =>
    request<{ status: string }>("/api/analytics/events", {
      method: "POST",
      body: JSON.stringify({ event_name: eventName, book_id: bookId ?? null, properties }),
    }).catch(() => undefined),
  getAnalyticsMetrics: () => request<AnalyticsMetrics>("/api/analytics/metrics"),
  downloadPdfBlob: async (downloadUrl: string, filename: string) => {
    const token = getStoredToken();
    const res = await fetch(downloadUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(`PDF download failed (${res.status})`, res.status);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
