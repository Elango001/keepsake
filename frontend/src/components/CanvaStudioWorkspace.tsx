import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Frame,
  Images,
  LayoutTemplate,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Sticker,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import type {
  BookDetail,
  CollageLayoutType,
  FrameStyle,
  FreestylePhotoPlacement,
  HeadingFontStyle,
  PagePatchPayload,
  PageSticker,
  PageTextBox,
  PaperTextureStyle,
  ScrapbookDesignPreset,
} from "../lib/api";
import {
  COLLAGE_LAYOUT_OPTIONS,
  FRAME_OPTIONS,
  HEADING_FONTS,
  PAPER_TEXTURES,
  PAPER_TINTS,
  STICKER_OPTIONS,
  WORD_STAMP_OPTIONS,
} from "../lib/occasions";
import { BookSpreadRenderer, buildDefaultFreestyleLayout, StickerGlyph } from "./BookSpreadRenderer";

const INK_COLORS = ["#2b1a10", "#d4474b", "#0f766e", "#ab6b24", "#1d5fbf", "#9333ea"];

type RailTool = "text" | "icons" | "frames" | "paper" | "designs" | "photos";

interface Props {
  book: BookDetail;
  presets: ScrapbookDesignPreset[];
  allBookPhotos: Array<{ id: string; url: string; author: string; caption: string | null }>;
  currentPageIdx: number;
  saving: boolean;
  dirtyCount: number;
  savingDraft: boolean;
  onSaveDraft: () => Promise<void>;
  onDiscardDraft: () => Promise<void>;
  onSelectPageIdx: (idx: number) => void;
  onMovePage: (index: number, direction: -1 | 1) => Promise<void>;
  onDeletePage: (pageId: string) => Promise<void>;
  onRegeneratePages: () => Promise<void>;
  onOpenAddMemory: () => void;
  onOpenCollageBuilder: () => void;
  onApplyPreset: (preset: ScrapbookDesignPreset) => Promise<void>;
  onPatchPage: (pageId: string, patch: PagePatchPayload, notice?: string) => Promise<void>;
  onOptimisticStickers: (pageId: string, stickers: PageSticker[]) => void;
  onOptimisticTextBoxes: (pageId: string, textBoxes: PageTextBox[]) => void;
  onOptimisticPhotoLayout: (pageId: string, layout: Record<string, FreestylePhotoPlacement>) => void;
}

export function CanvaStudioWorkspace({
  book,
  presets,
  allBookPhotos,
  currentPageIdx,
  saving,
  dirtyCount,
  savingDraft,
  onSaveDraft,
  onDiscardDraft,
  onSelectPageIdx,
  onMovePage,
  onDeletePage,
  onRegeneratePages,
  onOpenAddMemory,
  onOpenCollageBuilder,
  onApplyPreset,
  onPatchPage,
  onOptimisticStickers,
  onOptimisticTextBoxes,
  onOptimisticPhotoLayout,
}: Props) {
  const [activeTool, setActiveTool] = useState<RailTool>("text");
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [zoom, setZoom] = useState(1);

  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(null);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);

  // Sticker placement defaults
  const [stickerColor, setStickerColor] = useState("#d4474b");
  const [stampText, setStampText] = useState("");

  const page = book.pages[currentPageIdx];
  const item0 = page?.payload.items?.[0];

  // Page story / cover edit fields inside Text drawer
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editWhenWhere, setEditWhenWhere] = useState("");
  const [editSong, setEditSong] = useState("");
  const [photoAngles, setPhotoAngles] = useState<Record<string, number>>({});
  const [photoCaptions, setPhotoCaptions] = useState<Record<string, string>>({});

  const [covTitle, setCovTitle] = useState("");
  const [covRecipient, setCovRecipient] = useState("");
  const [covSubtitle, setCovSubtitle] = useState("");
  const [covDedication, setCovDedication] = useState("");
  const [covCompiledBy, setCovCompiledBy] = useState("");
  const [covDate, setCovDate] = useState("");
  const [covPhotoId, setCovPhotoId] = useState("");

  useEffect(() => {
    setSelectedStickerId(null);
    setSelectedTextBoxId(null);
    setSelectedPhotoId(null);
    if (!page) return;
    const it = page.payload.items?.[0];
    setEditTitle(it?.title ?? "");
    setEditBody(it?.body ?? "");
    setEditAuthor(it?.author_name ?? "");
    setEditWhenWhere(it?.memory_when_where ?? "");
    setEditSong(it?.song_memory ?? "");
    setPhotoAngles(it?.photo_angles ?? {});
    const capMap: Record<string, string> = {};
    for (const p of it?.photos ?? []) {
      capMap[p.id] = p.caption ?? "";
    }
    setPhotoCaptions(capMap);

    setCovTitle(page.payload.title ?? "");
    setCovRecipient(page.payload.recipient_name ?? "");
    setCovSubtitle(page.payload.cover_config?.subtitle ?? "");
    setCovDedication(page.payload.cover_config?.dedication ?? page.payload.description ?? "");
    setCovCompiledBy(page.payload.cover_config?.compiled_by ?? "");
    setCovDate(page.payload.cover_config?.milestone_date ?? "");
    setCovPhotoId(page.payload.cover_config?.cover_photo_id ?? "");
  }, [page?.id, page?.layout_type]);

  if (!page) return null;

  const stickers = page.payload.stickers ?? [];
  const textBoxes = page.payload.text_boxes ?? [];
  const selectedSticker = stickers.find((s) => s.id === selectedStickerId) ?? null;
  const selectedTextBox = textBoxes.find((tb) => tb.id === selectedTextBoxId) ?? null;

  const isPhotoSpread = [
    "hero_photo_note",
    "editorial_feature",
    "filmstrip_strip",
    "diamond_triptych",
    "collage_two",
    "collage_grid",
    "scrapbook_mosaic",
    "freestyle",
  ].includes(page.layout_type);
  const currentPhotos = item0?.photos ?? [];
  const defaultPhotoLayout = buildDefaultFreestyleLayout(currentPhotos.map((p) => p.id));
  const activePhotoLayout: Record<string, FreestylePhotoPlacement> = {};
  for (const p of currentPhotos) {
    activePhotoLayout[p.id] = page.payload.photo_layout?.[p.id] ?? defaultPhotoLayout[p.id];
  }
  const selectedPhotoPlacement =
    page.layout_type === "freestyle" && selectedPhotoId ? activePhotoLayout[selectedPhotoId] ?? null : null;

  const updateSelectedPhoto = (updater: (pl: FreestylePhotoPlacement) => FreestylePhotoPlacement) => {
    if (!selectedPhotoId || !selectedPhotoPlacement) return;
    const next = {
      ...activePhotoLayout,
      [selectedPhotoId]: updater(selectedPhotoPlacement),
    };
    void onPatchPage(page.id, { photo_layout: next });
  };

  const handleScatterFreestyle = () => {
    const scattered = buildDefaultFreestyleLayout(currentPhotos.map((p) => p.id));
    void onPatchPage(page.id, { layout_type: "freestyle", photo_layout: scattered }, "Photos scattered — drag & resize freely!");
  };
  const currentFrame: FrameStyle =
    page.payload.frame_style ?? (book.cover_config?.frame_style as FrameStyle) ?? "polaroid";
  const currentTexture: PaperTextureStyle = page.payload.paper_texture ?? "dots";
  const currentFont: HeadingFontStyle = page.payload.heading_font ?? "display";

  const handleRailClick = (tool: RailTool) => {
    if (activeTool === tool && drawerOpen) {
      setDrawerOpen(false);
    } else {
      setActiveTool(tool);
      setDrawerOpen(true);
    }
  };

  // Text Box helpers
  const addTextBox = async (preset: Partial<PageTextBox> & { text: string }) => {
    const offset = (textBoxes.length % 5) * 6;
    const created: PageTextBox = {
      id: `tb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: preset.text,
      x: Math.min(78, 48 + (textBoxes.length % 3) * 5),
      y: Math.min(82, 22 + offset),
      width: preset.width ?? 42,
      font: preset.font ?? "display",
      font_size: preset.font_size ?? 24,
      color: preset.color ?? "#2b1a10",
      bg_style: preset.bg_style ?? "none",
      align: preset.align ?? "center",
      rotate: preset.rotate ?? 0,
    };
    const next = [...textBoxes, created];
    setSelectedStickerId(null);
    setSelectedTextBoxId(created.id);
    onOptimisticTextBoxes(page.id, next);
    await onPatchPage(page.id, { text_boxes: next }, "Text box added — double-click to type or drag to move!");
  };

  const updateSelectedTextBox = async (updater: (tb: PageTextBox) => PageTextBox, commit = true) => {
    if (!selectedTextBox) return;
    const next = textBoxes.map((tb) => (tb.id === selectedTextBox.id ? updater(tb) : tb));
    onOptimisticTextBoxes(page.id, next);
    if (commit) {
      await onPatchPage(page.id, { text_boxes: next });
    }
  };

  const duplicateSelectedTextBox = async () => {
    if (!selectedTextBox) return;
    const clone: PageTextBox = {
      ...selectedTextBox,
      id: `tb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x: Math.min(88, selectedTextBox.x + 5),
      y: Math.min(88, selectedTextBox.y + 6),
    };
    const next = [...textBoxes, clone];
    setSelectedTextBoxId(clone.id);
    await onPatchPage(page.id, { text_boxes: next });
  };

  const removeSelectedTextBox = async () => {
    if (!selectedTextBox) return;
    const next = textBoxes.filter((tb) => tb.id !== selectedTextBox.id);
    setSelectedTextBoxId(null);
    await onPatchPage(page.id, { text_boxes: next });
  };

  // Sticker helpers
  const handleAddSticker = async (icon: string) => {
    const offset = (stickers.length % 5) * 6;
    const created: PageSticker = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      icon,
      text: stampText,
      x: Math.min(86, 76 - offset),
      y: Math.min(80, 18 + offset),
      rotate: stickers.length % 2 === 0 ? -6 : 6,
      scale: 1,
      color: stickerColor,
    };
    const next = [...stickers, created];
    setSelectedTextBoxId(null);
    setSelectedStickerId(created.id);
    await onPatchPage(page.id, { stickers: next }, "Sticker added — drag it anywhere on the page!");
  };

  const updateSelectedSticker = async (updater: (s: PageSticker) => PageSticker) => {
    if (!selectedSticker) return;
    const next = stickers.map((s) => (s.id === selectedSticker.id ? updater(s) : s));
    await onPatchPage(page.id, { stickers: next });
  };

  const removeSelectedSticker = async () => {
    if (!selectedSticker) return;
    const next = stickers.filter((s) => s.id !== selectedSticker.id);
    setSelectedStickerId(null);
    await onPatchPage(page.id, { stickers: next });
  };

  const handleSaveBuiltInContent = async () => {
    if (page.layout_type === "cover") {
      await onPatchPage(
        page.id,
        {
          cover_edits: {
            title: covTitle.trim() || page.payload.title || "Memory Book",
            recipient_name: covRecipient.trim(),
            subtitle: covSubtitle,
            dedication: covDedication,
            compiled_by: covCompiledBy,
            milestone_date: covDate,
            cover_photo_id: covPhotoId,
          },
        },
        "Cover text saved!"
      );
      return;
    }
    if (item0) {
      await onPatchPage(
        page.id,
        {
          items_edits: [
            {
              contribution_id: item0.contribution_id,
              title: editTitle,
              body: editBody,
              author_name: editAuthor,
              memory_when_where: editWhenWhere,
              song_memory: editSong,
              photo_angles: photoAngles,
              photo_captions: photoCaptions,
            },
          ],
        },
        "Page story & photo edits saved!"
      );
    }
  };

  return (
    <div className={`canva-workbench ${drawerOpen ? "" : "drawer-closed"}`}>
      {/* 1. LEFT VERTICAL TOOL RAIL (Canva-style) */}
      <aside className="canva-rail" aria-label="Editor tools">
        {(
          [
            ["text", "Text", Type],
            ["icons", "Elements", Sticker],
            ["frames", "Frames", Frame],
            ["paper", "Paper", Palette],
            ["designs", "Designs", LayoutTemplate],
            ["photos", "Photos", Images],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className={`canva-rail-btn ${drawerOpen && activeTool === id ? "active" : ""}`}
            onClick={() => handleRailClick(id)}
          >
            <Icon size={19} />
            <span>{label}</span>
          </button>
        ))}
      </aside>

      {/* 2. EXPANDABLE TOOL DRAWER */}
      {drawerOpen && (
        <aside className="canva-drawer" aria-label="Tool drawer">
          <div className="canva-drawer-head">
            <strong style={{ fontFamily: "var(--font-display)", fontSize: 15, textTransform: "capitalize" }}>
              {activeTool === "icons"
                ? "Icons & Stamps"
                : activeTool === "designs"
                  ? "Predefined Designs"
                  : activeTool}
            </strong>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ height: 28, padding: "0 8px" }}
              onClick={() => setDrawerOpen(false)}
              title="Collapse tool panel"
            >
              <ChevronLeft size={15} />
            </button>
          </div>

          {activeTool === "text" && (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Click to add a text box
                </span>

                <button
                  type="button"
                  className="canva-text-preset-btn"
                  onClick={() =>
                    void addTextBox({
                      text: "Happy Memories!",
                      font: "display",
                      font_size: 32,
                      color: "#2b1a10",
                      bg_style: "none",
                      width: 52,
                    })
                  }
                >
                  <span style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700 }}>
                    Add a heading
                  </span>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>Bold display title on canvas</span>
                </button>

                <button
                  type="button"
                  className="canva-text-preset-btn"
                  onClick={() =>
                    void addTextBox({
                      text: "Unforgettable chapter together",
                      font: "clean",
                      font_size: 20,
                      color: "#4a2a14",
                      bg_style: "none",
                      width: 48,
                    })
                  }
                >
                  <span style={{ fontSize: 15, fontWeight: 700 }}>Add a subheading</span>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>Clean modern subtitle</span>
                </button>

                <button
                  type="button"
                  className="canva-text-preset-btn"
                  onClick={() =>
                    void addTextBox({
                      text: "Never forget this day! ✨",
                      font: "handwritten",
                      font_size: 26,
                      color: "#2b1a10",
                      bg_style: "sticky",
                      rotate: -3,
                      width: 36,
                    })
                  }
                >
                  <span style={{ fontFamily: "'Caveat', cursive", fontSize: 21, fontWeight: 700 }}>
                    Add a sticky note
                  </span>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>Handwritten note card</span>
                </button>

                <button
                  type="button"
                  className="canva-text-preset-btn"
                  onClick={() =>
                    void addTextBox({
                      text: "Drop a quick caption or quote here...",
                      font: "serif",
                      font_size: 16,
                      color: "#2b1a10",
                      bg_style: "card",
                      align: "left",
                      width: 44,
                    })
                  }
                >
                  <span style={{ fontFamily: "Georgia, serif", fontSize: 14, fontWeight: 600 }}>
                    Add body text / quote card
                  </span>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>Crisp white note card</span>
                </button>

                <button
                  type="button"
                  className="canva-text-preset-btn"
                  onClick={() =>
                    void addTextBox({
                      text: "SUMMER 2026",
                      font: "display",
                      font_size: 14,
                      color: "#991b1b",
                      bg_style: "pill",
                      width: 26,
                    })
                  }
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#991b1b" }}>+ Add date / badge pill</span>
                </button>
              </div>

              {page.layout_type !== "roll_call" && (
                <div
                  style={{
                    marginTop: 6,
                    paddingTop: 12,
                    borderTop: "1.5px solid var(--rule)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                    Edit page story & captions
                  </span>
                  {page.layout_type === "cover" ? (
                    <>
                      <label className="field">
                        <span className="field-label">Title</span>
                        <input className="input" value={covTitle} onChange={(e) => setCovTitle(e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="field-label">Recipient (optional)</span>
                        <input
                          className="input"
                          value={covRecipient}
                          onChange={(e) => setCovRecipient(e.target.value)}
                          placeholder="Leave blank if none"
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">Subtitle</span>
                        <input className="input" value={covSubtitle} onChange={(e) => setCovSubtitle(e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="field-label">Dedication</span>
                        <textarea
                          className="textarea"
                          style={{ minHeight: 58 }}
                          value={covDedication}
                          onChange={(e) => setCovDedication(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">Compiled by</span>
                        <input className="input" value={covCompiledBy} onChange={(e) => setCovCompiledBy(e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="field-label">Date / Year</span>
                        <input className="input" value={covDate} onChange={(e) => setCovDate(e.target.value)} />
                      </label>
                      {allBookPhotos.length > 0 && (
                        <label className="field">
                          <span className="field-label">Cover Polaroid</span>
                          <select className="select" value={covPhotoId} onChange={(e) => setCovPhotoId(e.target.value)}>
                            <option value="">Animated occasion artwork</option>
                            {allBookPhotos.map((p, i) => (
                              <option key={p.id} value={p.id}>
                                Photo #{i + 1} · {p.author}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </>
                  ) : item0 ? (
                    <>
                      <label className="field">
                        <span className="field-label">Headline</span>
                        <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="field-label">Story text</span>
                        <textarea
                          className="textarea"
                          style={{ minHeight: 68 }}
                          value={editBody}
                          onChange={(e) => setEditBody(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">Author name</span>
                        <input className="input" value={editAuthor} onChange={(e) => setEditAuthor(e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="field-label">When / Where stamp</span>
                        <input className="input" value={editWhenWhere} onChange={(e) => setEditWhenWhere(e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="field-label">Song stamp</span>
                        <input className="input" value={editSong} onChange={(e) => setEditSong(e.target.value)} />
                      </label>
                      {item0.photos.map((photo, idx) => (
                        <div key={photo.id} style={{ padding: 8, borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg)" }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)" }}>Photo #{idx + 1}</span>
                          <input
                            className="input"
                            style={{ marginTop: 4, height: 32, fontSize: 12 }}
                            placeholder="Photo caption"
                            value={photoCaptions[photo.id] ?? ""}
                            onChange={(e) => setPhotoCaptions((p) => ({ ...p, [photo.id]: e.target.value }))}
                          />
                          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, marginTop: 6 }}>
                            Tilt: {photoAngles[photo.id] ?? 0}°
                            <input
                              type="range"
                              min={-8}
                              max={8}
                              value={photoAngles[photo.id] ?? 0}
                              onChange={(e) => setPhotoAngles((p) => ({ ...p, [photo.id]: Number(e.target.value) }))}
                            />
                          </label>
                        </div>
                      ))}
                    </>
                  ) : null}

                  <button type="button" className="btn btn-primary" style={{ height: 36 }} onClick={() => void handleSaveBuiltInContent()}>
                    Save page text
                  </button>
                </div>
              )}
            </>
          )}

          {activeTool === "icons" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label className="field">
                <span className="field-label">Stamp word label (optional)</span>
                <select className="select" value={stampText} onChange={(e) => setStampText(e.target.value)}>
                  {WORD_STAMP_OPTIONS.map((w) => (
                    <option key={w || "icon-only"} value={w}>
                      {w || "Icon only"}
                    </option>
                  ))}
                </select>
              </label>

              <div className="mini-canva-row">
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)" }}>Ink:</span>
                {INK_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setStickerColor(col)}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      background: col,
                      border: stickerColor === col ? "2px solid #2b1a10" : "1px solid var(--border)",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {STICKER_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className="mini-canva-pill"
                    style={{ justifyContent: "flex-start" }}
                    onClick={() => void handleAddSticker(st.id)}
                  >
                    <StickerGlyph name={st.id} color={stickerColor} size={14} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{st.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTool === "frames" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {isPhotoSpread && (
                <>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                    Collage Design
                  </span>
                  <button
                    type="button"
                    className={`preset-card ${page.layout_type === "hero_photo_note" ? "active" : ""}`}
                    style={{ padding: "8px 10px" }}
                    onClick={() => void onPatchPage(page.id, { layout_type: "hero_photo_note" })}
                  >
                    <strong style={{ fontSize: 13 }}>Single Spotlight</strong>
                    <span style={{ fontSize: 11, color: "var(--muted)" }}>One big feature photo beside the story</span>
                  </button>
                  {COLLAGE_LAYOUT_OPTIONS.map((cl) => (
                    <button
                      key={cl.id}
                      type="button"
                      className={`preset-card ${page.layout_type === cl.id ? "active" : ""}`}
                      style={{ padding: "8px 10px" }}
                      onClick={() => {
                        if (cl.id === "freestyle") {
                          handleScatterFreestyle();
                        } else {
                          void onPatchPage(page.id, { layout_type: cl.id as CollageLayoutType });
                        }
                      }}
                    >
                      <strong style={{ fontSize: 13 }}>{cl.name}</strong>
                      <span style={{ fontSize: 11, color: "var(--muted)" }}>{cl.description}</span>
                    </button>
                  ))}
                </>
              )}

              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginTop: 4 }}>
                Photo Frame Style
              </span>
              {FRAME_OPTIONS.map((fr) => (
                <button
                  key={fr.id}
                  type="button"
                  className={`preset-card ${currentFrame === fr.id ? "active" : ""}`}
                  style={{ padding: "8px 10px" }}
                  onClick={() => void onPatchPage(page.id, { frame_style: fr.id }, `Frame switched to ${fr.name}`)}
                >
                  <strong style={{ fontSize: 13 }}>{fr.name}</strong>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>{fr.description}</span>
                </button>
              ))}
            </div>
          )}

          {activeTool === "paper" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Paper Texture
                </span>
                {PAPER_TEXTURES.map((tex) => (
                  <button
                    key={tex.id}
                    type="button"
                    className={`mini-canva-pill ${currentTexture === tex.id ? "active" : ""}`}
                    style={{ justifyContent: "flex-start" }}
                    onClick={() => void onPatchPage(page.id, { paper_texture: tex.id })}
                  >
                    {tex.name}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Background Tint
                </span>
                {PAPER_TINTS.map((tint) => (
                  <button
                    key={tint.label}
                    type="button"
                    className={`mini-canva-pill ${(page.payload.paper_tint || "") === tint.id ? "active" : ""}`}
                    style={{ justifyContent: "flex-start" }}
                    onClick={() => void onPatchPage(page.id, { paper_tint: tint.id })}
                  >
                    <span style={{ width: 14, height: 14, borderRadius: "50%", background: tint.color, border: "1px solid rgba(0,0,0,0.2)" }} />
                    {tint.label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase" }}>
                  Page Headline Font
                </span>
                {HEADING_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`mini-canva-pill ${currentFont === f.id ? "active" : ""}`}
                    style={{ justifyContent: "flex-start" }}
                    onClick={() => void onPatchPage(page.id, { heading_font: f.id })}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTool === "designs" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {presets.map((preset) => {
                const active = book.cover_config?.preset_id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-card ${active ? "active" : ""}`}
                    style={{ padding: "10px 12px" }}
                    onClick={() => void onApplyPreset(preset)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{preset.name}</strong>
                      <span style={{ fontSize: 10, fontWeight: 700, color: preset.accent_color, textTransform: "uppercase" }}>
                        {preset.occasion.replace("_", " ")}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: "var(--muted)" }}>{preset.tagline}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTool === "photos" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button type="button" className="btn btn-accent" style={{ height: 38 }} onClick={onOpenAddMemory}>
                <Plus size={15} /> Upload photos & memory
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ height: 36 }}
                disabled={allBookPhotos.length === 0}
                onClick={onOpenCollageBuilder}
              >
                <Images size={15} /> Make collage page
              </button>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
                {allBookPhotos.map((p) => (
                  <div key={p.id} style={{ borderRadius: 10, overflow: "hidden", border: "1.5px solid var(--border)" }}>
                    <img src={p.url} alt={p.caption || "Photo"} style={{ width: "100%", height: 76, objectFit: "cover", display: "block" }} />
                  </div>
                ))}
              </div>
              {allBookPhotos.length === 0 && (
                <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                  No photos uploaded yet. Click above to add your first snapshots!
                </p>
              )}
            </div>
          )}
        </aside>
      )}

      {/* 3. CENTER CANVA MAIN DESK + CONTEXT BAR + BIG ARTBOARD + BOTTOM FILMSTRIP */}
      <div className="canva-main-area">
        {/* TOP CONTEXTUAL TOOLBAR */}
        <div className="canva-context-bar">
          {selectedTextBox ? (
            <div className="mini-canva-row" style={{ width: "100%", justifyContent: "space-between" }}>
              <div className="mini-canva-row">
                <input
                  className="input"
                  style={{ height: 32, width: 170, fontSize: 13 }}
                  value={selectedTextBox.text}
                  onChange={(e) => {
                    const next = textBoxes.map((tb) =>
                      tb.id === selectedTextBox.id ? { ...tb, text: e.target.value } : tb
                    );
                    void onPatchPage(page.id, { text_boxes: next });
                  }}
                />
                <select
                  className="select"
                  style={{ height: 32, width: 130, padding: "0 8px", fontSize: 12 }}
                  value={selectedTextBox.font}
                  onChange={(e) =>
                    void updateSelectedTextBox((tb) => ({ ...tb, font: e.target.value as HeadingFontStyle }))
                  }
                >
                  {HEADING_FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name.split(" (")[0]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, font_size: Math.max(12, tb.font_size - 2) }))}
                >
                  A-
                </button>
                <span style={{ fontSize: 12, fontWeight: 700 }}>{selectedTextBox.font_size}px</span>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, font_size: Math.min(54, tb.font_size + 2) }))}
                >
                  A+
                </button>

                <select
                  className="select"
                  style={{ height: 32, width: 105, padding: "0 8px", fontSize: 12 }}
                  value={selectedTextBox.bg_style}
                  onChange={(e) =>
                    void updateSelectedTextBox((tb) => ({
                      ...tb,
                      bg_style: e.target.value as PageTextBox["bg_style"],
                    }))
                  }
                >
                  <option value="none">Plain text</option>
                  <option value="sticky">Sticky note</option>
                  <option value="card">White card</option>
                  <option value="pill">Badge pill</option>
                </select>

                <button
                  type="button"
                  className={`mini-canva-pill ${selectedTextBox.align === "left" ? "active" : ""}`}
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, align: "left" }))}
                >
                  <AlignLeft size={13} />
                </button>
                <button
                  type="button"
                  className={`mini-canva-pill ${selectedTextBox.align === "center" ? "active" : ""}`}
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, align: "center" }))}
                >
                  <AlignCenter size={13} />
                </button>
                <button
                  type="button"
                  className={`mini-canva-pill ${selectedTextBox.align === "right" ? "active" : ""}`}
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, align: "right" }))}
                >
                  <AlignRight size={13} />
                </button>

                {INK_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={`Text color ${col}`}
                    onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, color: col }))}
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: col,
                      border: selectedTextBox.color === col ? "2px solid #0f766e" : "1px solid var(--border)",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </div>

              <div className="mini-canva-row">
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, rotate: Math.max(-45, tb.rotate - 5) }))}
                  title="Tilt left"
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => void updateSelectedTextBox((tb) => ({ ...tb, rotate: Math.min(45, tb.rotate + 5) }))}
                  title="Tilt right"
                >
                  <RotateCw size={13} />
                </button>
                <button type="button" className="mini-canva-pill" onClick={() => void duplicateSelectedTextBox()} title="Duplicate">
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ height: 30, padding: "0 10px", fontSize: 12 }}
                  onClick={() => void removeSelectedTextBox()}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ) : selectedSticker ? (
            <div className="mini-canva-row" style={{ width: "100%", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <StickerGlyph name={selectedSticker.icon} color={selectedSticker.color} size={15} />
                Sticker selected — drag anywhere on the canvas
              </span>
              <div className="mini-canva-row">
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => void updateSelectedSticker((s) => ({ ...s, rotate: Math.max(-45, s.rotate - 10) }))}
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => void updateSelectedSticker((s) => ({ ...s, rotate: Math.min(45, s.rotate + 10) }))}
                >
                  <RotateCw size={13} />
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() =>
                    void updateSelectedSticker((s) => ({ ...s, scale: Math.max(0.7, Number((s.scale - 0.15).toFixed(2))) }))
                  }
                >
                  <ZoomOut size={13} />
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() =>
                    void updateSelectedSticker((s) => ({ ...s, scale: Math.min(1.8, Number((s.scale + 0.15).toFixed(2))) }))
                  }
                >
                  <ZoomIn size={13} />
                </button>
                {INK_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => void updateSelectedSticker((s) => ({ ...s, color: col }))}
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: col,
                      border: selectedSticker.color === col ? "2px solid #2b1a10" : "1px solid var(--border)",
                      cursor: "pointer",
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ height: 30, padding: "0 10px", fontSize: 12 }}
                  onClick={() => void removeSelectedSticker()}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          ) : selectedPhotoPlacement && selectedPhotoId ? (
            <div className="mini-canva-row" style={{ width: "100%", justifyContent: "space-between" }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                Freestyle photo — drag to move · drag corner dot to resize
              </span>
              <div className="mini-canva-row">
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => updateSelectedPhoto((pl) => ({ ...pl, w: Math.max(14, Number((pl.w - 4).toFixed(1))) }))}
                >
                  W-
                </button>
                <span style={{ fontSize: 12, fontWeight: 700 }}>{Math.round(selectedPhotoPlacement.w)}%</span>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => updateSelectedPhoto((pl) => ({ ...pl, w: Math.min(72, Number((pl.w + 4).toFixed(1))) }))}
                >
                  W+
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => updateSelectedPhoto((pl) => ({ ...pl, rotate: Math.max(-45, pl.rotate - 8) }))}
                  title="Tilt left"
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => updateSelectedPhoto((pl) => ({ ...pl, rotate: Math.min(45, pl.rotate + 8) }))}
                  title="Tilt right"
                >
                  <RotateCw size={13} />
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => {
                    const maxZ = Math.max(...Object.values(activePhotoLayout).map((p) => p.z), 1);
                    updateSelectedPhoto((pl) => ({ ...pl, z: Math.min(50, maxZ + 1) }));
                  }}
                >
                  Front
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => updateSelectedPhoto((pl) => ({ ...pl, z: Math.max(1, pl.z - 1) }))}
                >
                  Back
                </button>
                <select
                  className="select"
                  style={{ height: 32, width: 122, padding: "0 8px", fontSize: 12 }}
                  value={selectedPhotoPlacement.frame || currentFrame}
                  onChange={(e) => updateSelectedPhoto((pl) => ({ ...pl, frame: e.target.value as FrameStyle }))}
                >
                  {FRAME_OPTIONS.map((fr) => (
                    <option key={fr.id} value={fr.id}>
                      {fr.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <>
              <div className="mini-canva-row">
                <strong style={{ fontSize: 13 }}>
                  {page.layout_type === "cover"
                    ? "Cover Page"
                    : page.layout_type === "roll_call"
                      ? "Signatures Roll Call"
                      : `Page ${page.page_number} of ${book.pages.length}`}
                </strong>
                {isPhotoSpread && (
                  <div className="mini-canva-row" style={{ marginLeft: 8 }}>
                    <select
                      className="select"
                      style={{ height: 32, width: 175, padding: "0 8px", fontSize: 12, fontWeight: 700 }}
                      value={page.layout_type}
                      onChange={(e) => {
                        const val = e.target.value as CollageLayoutType;
                        if (val === "freestyle") {
                          handleScatterFreestyle();
                        } else {
                          void onPatchPage(page.id, { layout_type: val });
                        }
                      }}
                    >
                      <option value="hero_photo_note">Single Spotlight</option>
                      {COLLAGE_LAYOUT_OPTIONS.map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.name}
                        </option>
                      ))}
                    </select>
                    {page.layout_type === "freestyle" && (
                      <button type="button" className="mini-canva-pill" onClick={handleScatterFreestyle}>
                        Scatter nicely
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mini-canva-row">
                {page.layout_type !== "cover" && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ height: 32, padding: "0 10px", fontSize: 12 }}
                    onClick={() => void onDeletePage(page.id)}
                    title="Delete this page"
                  >
                    <Trash2 size={13} /> Delete page
                  </button>
                )}
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => {
                    setActiveTool("text");
                    setDrawerOpen(true);
                  }}
                >
                  <Type size={13} /> Add text box
                </button>
                <button
                  type="button"
                  className="mini-canva-pill"
                  onClick={() => setZoom((z) => (z === 1 ? 1.1 : z === 1.1 ? 0.85 : 1))}
                  title="Cycle canvas zoom"
                >
                  Zoom {Math.round(zoom * 100)}%
                </button>
              </div>
            </>
          )}
        </div>

        {/* BIG CANVAS DESK */}
        <div className="canva-desk">
          <div className="canva-artboard" style={{ transform: `scale(${zoom})` }}>
            <BookSpreadRenderer
              page={page}
              themeId={book.theme_id}
              occasion={book.occasion}
              editorConfig={book.editor_config}
              coverConfig={book.cover_config}
              watermarkEnabled={book.watermark_enabled}
              totalPages={book.pages.length}
              editableStickers
              selectedStickerId={selectedStickerId}
              onSelectSticker={setSelectedStickerId}
              onStickersChange={(next, commit) => {
                onOptimisticStickers(page.id, next);
                if (commit) void onPatchPage(page.id, { stickers: next });
              }}
              selectedTextBoxId={selectedTextBoxId}
              onSelectTextBox={setSelectedTextBoxId}
              onTextBoxesChange={(next, commit) => {
                onOptimisticTextBoxes(page.id, next);
                if (commit) void onPatchPage(page.id, { text_boxes: next });
              }}
              selectedPhotoId={selectedPhotoId}
              onSelectPhoto={setSelectedPhotoId}
              onPhotoLayoutChange={(next, commit) => {
                onOptimisticPhotoLayout(page.id, next);
                if (commit) void onPatchPage(page.id, { photo_layout: next });
              }}
            />
          </div>
        </div>

        {/* BOTTOM PAGE FILMSTRIP */}
        <div className="canva-filmstrip">
          {book.pages.map((pg, idx) => (
            <div
              key={pg.id}
              className={`canva-page-thumb ${idx === currentPageIdx ? "active" : ""}`}
              onClick={() => onSelectPageIdx(idx)}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  {pg.layout_type === "cover"
                    ? "Cover"
                    : pg.layout_type === "roll_call"
                      ? "Roll Call"
                      : `Page ${pg.page_number}`}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)", maxWidth: 100, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {pg.layout_type === "cover"
                    ? pg.payload.title
                    : pg.layout_type === "roll_call"
                      ? `${pg.payload.signatures?.length ?? 0} signed`
                      : pg.payload.items?.map((i) => i.author_name).join(", ") || "Spread"}
                </div>
              </div>
              {idx > 0 && (
                <div style={{ display: "flex", gap: 4, borderTop: "1px solid rgba(43,26,16,0.08)", paddingTop: 4 }} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ height: 22, padding: "0 5px" }}
                    disabled={idx <= 1}
                    onClick={() => void onMovePage(idx, -1)}
                    aria-label="Move page earlier"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ height: 22, padding: "0 5px" }}
                    disabled={idx >= book.pages.length - 1}
                    onClick={() => void onMovePage(idx, 1)}
                    aria-label="Move page later"
                  >
                    <ChevronRight size={12} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ height: 22, padding: "0 5px", marginLeft: "auto", color: "#b91c1c" }}
                    onClick={() => void onDeletePage(pg.id)}
                    aria-label={`Delete page ${pg.page_number}`}
                    title="Delete page"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              )}
            </div>
          ))}

          <button
            type="button"
            className="btn btn-secondary"
            style={{ height: 38, flexShrink: 0, fontSize: 12 }}
            disabled={allBookPhotos.length === 0}
            onClick={onOpenCollageBuilder}
          >
            <Images size={14} /> + Make collage
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ height: 38, flexShrink: 0, fontSize: 12 }}
            disabled={saving}
            onClick={() => void onRegeneratePages()}
          >
            <RefreshCw size={14} /> Auto-arrange
          </button>

          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            {dirtyCount > 0 ? (
              <>
                <span className="badge badge-warn">
                  {dirtyCount} {dirtyCount === 1 ? "page" : "pages"} unsaved locally
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ height: 34, fontSize: 12, padding: "0 10px" }}
                  disabled={savingDraft}
                  onClick={() => void onDiscardDraft()}
                >
                  <Undo2 size={13} /> Discard
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ height: 36, fontSize: 13, padding: "0 14px" }}
                  disabled={savingDraft}
                  onClick={() => void onSaveDraft()}
                >
                  <Save size={14} /> {savingDraft ? "Saving..." : "Save changes"}
                </button>
              </>
            ) : (
              <span className="badge badge-accent">
                <Check size={12} /> Saved
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
