import {
  Award,
  Bookmark,
  Cake,
  Camera,
  Coffee,
  Crown,
  Flame,
  Flower2,
  Gift,
  Heart,
  MapPin,
  Moon,
  Music,
  PartyPopper,
  Plane,
  Smile,
  Sparkles,
  Star,
  Sun,
  Zap,
} from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import type {
  BookPage,
  EditorConfig,
  FrameStyle,
  FreestylePhotoPlacement,
  HeadingFontStyle,
  OccasionType,
  PageSticker,
  PageTextBox,
} from "../lib/api";

export function buildDefaultFreestyleLayout(photoIds: string[]): Record<string, FreestylePhotoPlacement> {
  const presets: Array<{ x: number; y: number; w: number; rotate: number }> = [
    { x: 24, y: 48, w: 30, rotate: -4 },
    { x: 52, y: 42, w: 28, rotate: 3.5 },
    { x: 78, y: 54, w: 27, rotate: -2.5 },
    { x: 34, y: 72, w: 26, rotate: 3.5 },
    { x: 64, y: 72, w: 26, rotate: -3 },
    { x: 18, y: 70, w: 24, rotate: 2 },
  ];
  const map: Record<string, FreestylePhotoPlacement> = {};
  photoIds.forEach((pid, idx) => {
    const slot = presets[idx % presets.length];
    map[pid] = {
      x: slot.x + (idx >= presets.length ? 4 : 0),
      y: slot.y,
      w: slot.w,
      rotate: slot.rotate,
      z: idx + 1,
    };
  });
  return map;
}
import { OCCASION_PROFILES } from "../lib/occasions";
import { OccasionScene } from "./OccasionScene";

const THEME_STYLES: Record<string, { paper: string; ink: string; accent: string }> = {
  "classic-linen": { paper: "#fbf7ef", ink: "#2b1a10", accent: "#0d7480" },
  "slate-journal": { paper: "#eef2f4", ink: "#1f3038", accent: "#1d5fbf" },
  "warm-parchment": { paper: "#f6f0e4", ink: "#2b1a10", accent: "#ab6b24" },
  "campus-scrapbook": { paper: "#f3f6f8", ink: "#18242b", accent: "#0d7480" },
  "midnight-velvet": { paper: "#18232c", ink: "#f5f3ee", accent: "#d9a95b" },
  "botanical-press": { paper: "#edf3ed", ink: "#1c2c22", accent: "#2f6b4f" },
  "terracotta-folio": { paper: "#f9efe9", ink: "#2d1f1b", accent: "#b65133" },
  "champagne-edition": { paper: "#faf4e8", ink: "#262119", accent: "#8c6a32" },
};

const FONT_FAMILIES: Record<string, string> = {
  albert: "'Plus Jakarta Sans', sans-serif",
  clean: "'Plus Jakarta Sans', sans-serif",
  display: "'Fredoka', 'Plus Jakarta Sans', sans-serif",
  handwritten: "'Caveat', cursive, sans-serif",
  "imbue-serif": "Georgia, 'Times New Roman', serif",
  serif: "Georgia, 'Times New Roman', serif",
  typewriter: "'Courier New', Courier, monospace",
};

export function StickerGlyph({ name, color, size = 15 }: { name?: string | null; color: string; size?: number }) {
  const props = { size, color };
  switch (name) {
    case "star":
      return <Star {...props} fill={color} />;
    case "cake":
      return <Cake {...props} />;
    case "party":
      return <PartyPopper {...props} />;
    case "flame":
      return <Flame {...props} />;
    case "crown":
      return <Crown {...props} />;
    case "zap":
      return <Zap {...props} fill={color} />;
    case "sun":
      return <Sun {...props} />;
    case "flower":
      return <Flower2 {...props} />;
    case "smile":
      return <Smile {...props} />;
    case "gift":
      return <Gift {...props} />;
    case "camera":
      return <Camera {...props} />;
    case "coffee":
      return <Coffee {...props} />;
    case "music":
      return <Music {...props} />;
    case "plane":
      return <Plane {...props} />;
    case "map-pin":
      return <MapPin {...props} />;
    case "moon":
      return <Moon {...props} />;
    case "award":
      return <Award {...props} />;
    case "bookmark":
      return <Bookmark {...props} />;
    case "sparkles":
      return <Sparkles {...props} />;
    default:
      return <Heart {...props} fill={color} />;
  }
}

interface Props {
  page: BookPage;
  themeId: string;
  occasion?: OccasionType;
  editorConfig?: EditorConfig;
  coverConfig?: BookPage["payload"]["cover_config"];
  watermarkEnabled: boolean;
  totalPages: number;
  editableStickers?: boolean;
  selectedStickerId?: string | null;
  onSelectSticker?: (id: string | null) => void;
  onStickersChange?: (stickers: PageSticker[], commit: boolean) => void;
  selectedTextBoxId?: string | null;
  onSelectTextBox?: (id: string | null) => void;
  onTextBoxesChange?: (textBoxes: PageTextBox[], commit: boolean) => void;
  selectedPhotoId?: string | null;
  onSelectPhoto?: (id: string | null) => void;
  onPhotoLayoutChange?: (layout: Record<string, FreestylePhotoPlacement>, commit: boolean) => void;
}

export function BookSpreadRenderer({
  page,
  themeId,
  occasion,
  editorConfig,
  coverConfig,
  watermarkEnabled,
  totalPages,
  editableStickers = false,
  selectedStickerId = null,
  onSelectSticker,
  onStickersChange,
  selectedTextBoxId = null,
  onSelectTextBox,
  onTextBoxesChange,
  selectedPhotoId = null,
  onSelectPhoto,
  onPhotoLayoutChange,
}: Props) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const freestyleRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingBoxId, setDraggingBoxId] = useState<string | null>(null);
  const [draggingPhotoId, setDraggingPhotoId] = useState<string | null>(null);
  const [resizingPhoto, setResizingPhoto] = useState<{ id: string; startX: number; startW: number } | null>(null);
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [draftBoxText, setDraftBoxText] = useState("");

  const palette = THEME_STYLES[themeId] ?? THEME_STYLES["classic-linen"];
  const items = page.payload.items ?? [];
  const cfg = editorConfig ?? page.payload.editor_config ?? {};
  const bookCoverCfg = coverConfig ?? page.payload.cover_config ?? {};
  const headingStyle: HeadingFontStyle | undefined = page.payload.heading_font;
  const bodyFont = FONT_FAMILIES[cfg.font_id ?? "albert"] ?? FONT_FAMILIES.albert;
  const headingFont = headingStyle ? (FONT_FAMILIES[headingStyle] ?? bodyFont) : bodyFont;
  const decClass = cfg.decoration_id && cfg.decoration_id !== "none" ? `dec-${cfg.decoration_id}` : "";
  const textAlign = (page.payload.text_align ?? cfg.text_align) === "center" ? "center" : "left";
  const coverStyle = bookCoverCfg?.cover_style ?? "standard";
  const badgeText = bookCoverCfg?.badge_text ?? "";

  const resolvedOccasion = (page.payload.occasion as OccasionType) || occasion || "birthday";
  const occProfile = OCCASION_PROFILES[resolvedOccasion] ?? OCCASION_PROFILES.birthday;

  const activeTexture = page.payload.paper_texture || bookCoverCfg?.paper_texture || occProfile.paper_texture;
  const textureClass = `paper-tex-${activeTexture}`;
  const paperBg = page.payload.paper_tint || bookCoverCfg?.paper_tint || palette.paper;
  const accentColor = bookCoverCfg?.accent_color || palette.accent;
  const [tapeA, tapeB] =
    bookCoverCfg?.tape_colors && bookCoverCfg.tape_colors.length >= 2
      ? bookCoverCfg.tape_colors
      : occProfile.tape_colors;

  const activeFrame: FrameStyle =
    page.payload.frame_style || (bookCoverCfg?.frame_style as FrameStyle) || "polaroid";
  const showTapeStrip = activeFrame !== "clean" && activeFrame !== "filmstrip";
  const stickers = page.payload.stickers ?? [];
  const textBoxes = page.payload.text_boxes ?? [];
  const recipientName = (page.payload.recipient_name ?? "").trim();

  const updateStickerPosFromEvent = (e: PointerEvent<HTMLDivElement>, stickerId: string, commit: boolean) => {
    if (!stageRef.current || !onStickersChange) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.min(94, Math.max(6, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(90, Math.max(6, ((e.clientY - rect.top) / rect.height) * 100));
    const next = stickers.map((s) => (s.id === stickerId ? { ...s, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) } : s));
    onStickersChange(next, commit);
  };

  const updateTextBoxPosFromEvent = (e: PointerEvent<HTMLDivElement>, boxId: string, commit: boolean) => {
    if (!stageRef.current || !onTextBoxesChange) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(90, Math.max(8, ((e.clientY - rect.top) / rect.height) * 100));
    const next = textBoxes.map((tb) => (tb.id === boxId ? { ...tb, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) } : tb));
    onTextBoxesChange(next, commit);
  };

  const commitInlineTextEdit = (boxId: string) => {
    setEditingBoxId(null);
    if (!onTextBoxesChange) return;
    const trimmed = draftBoxText.trim() || "Text";
    const next = textBoxes.map((tb) => (tb.id === boxId ? { ...tb, text: trimmed } : tb));
    onTextBoxesChange(next, true);
  };

  const renderMemoryMeta = (item: (typeof items)[number]) => {
    if (!item.memory_when_where && !item.song_memory && !item.sticker_icon) return null;
    return (
      <div className="memory-meta-chips" style={{ justifyContent: textAlign === "center" ? "center" : "flex-start" }}>
        {item.sticker_icon && (
          <span className="memory-stamp">
            <StickerGlyph name={item.sticker_icon} color={accentColor} />
          </span>
        )}
        {item.memory_when_where && (
          <span className="memory-stamp">
            <MapPin size={12} color={accentColor} /> {item.memory_when_where}
          </span>
        )}
        {item.song_memory && (
          <span className="memory-stamp">
            <Music size={12} color={accentColor} /> {item.song_memory}
          </span>
        )}
      </div>
    );
  };

  const getPlateTransform = (item: (typeof items)[number], photoId: string, defaultDeg: number) => {
    const customDeg = item.photo_angles?.[photoId];
    if (typeof customDeg === "number") {
      return `rotate(${customDeg}deg)`;
    }
    return `rotate(${defaultDeg}deg)`;
  };

  return (
    <div
      ref={stageRef}
      className={`book-stage ${textureClass}`}
      style={{
        backgroundColor: paperBg,
        color: palette.ink,
        fontFamily: bodyFont,
      }}
      onClick={() => {
        if (editableStickers) {
          onSelectSticker?.(null);
          onSelectTextBox?.(null);
          onSelectPhoto?.(null);
        }
      }}
    >
      {/* Floating Canvas Stickers & Stamps */}
      {stickers.map((st) => (
        <div
          key={st.id}
          className={`page-sticker-item ${editableStickers ? "editable" : ""} ${selectedStickerId === st.id ? "selected" : ""}`}
          style={{
            left: `${st.x}%`,
            top: `${st.y}%`,
            transform: `translate(-50%, -50%) rotate(${st.rotate}deg) scale(${st.scale})`,
            borderColor: st.color || accentColor,
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (editableStickers) {
              onSelectTextBox?.(null);
              onSelectSticker?.(st.id);
            }
          }}
          onPointerDown={(e) => {
            if (!editableStickers) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDraggingId(st.id);
            onSelectTextBox?.(null);
            onSelectSticker?.(st.id);
          }}
          onPointerMove={(e) => {
            if (!editableStickers || draggingId !== st.id) return;
            updateStickerPosFromEvent(e, st.id, false);
          }}
          onPointerUp={(e) => {
            if (!editableStickers || draggingId !== st.id) return;
            setDraggingId(null);
            updateStickerPosFromEvent(e, st.id, true);
          }}
        >
          <StickerGlyph name={st.icon} color={st.color || accentColor} size={17} />
          {st.text && (
            <span style={{ fontSize: 12, fontWeight: 700, color: "#2b1a10", fontFamily: "var(--font-display)" }}>
              {st.text}
            </span>
          )}
        </div>
      ))}

      {/* Draggable Canva-Style Text Boxes */}
      {textBoxes.map((tb) => {
        const isSelected = selectedTextBoxId === tb.id;
        const isEditing = editingBoxId === tb.id;
        const boxFont = FONT_FAMILIES[tb.font] ?? FONT_FAMILIES.display;
        return (
          <div
            key={tb.id}
            className={`canvas-textbox tb-bg-${tb.bg_style} ${editableStickers ? "editable" : ""} ${isSelected ? "selected" : ""}`}
            style={{
              left: `${tb.x}%`,
              top: `${tb.y}%`,
              width: `${tb.width}%`,
              transform: `translate(-50%, -50%) rotate(${tb.rotate}deg)`,
              fontFamily: boxFont,
              fontSize: `${tb.font_size}px`,
              color: tb.color,
              textAlign: tb.align,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (editableStickers) {
                onSelectSticker?.(null);
                onSelectTextBox?.(tb.id);
              }
            }}
            onDoubleClick={(e) => {
              if (!editableStickers) return;
              e.stopPropagation();
              onSelectSticker?.(null);
              onSelectTextBox?.(tb.id);
              setDraftBoxText(tb.text);
              setEditingBoxId(tb.id);
            }}
            onPointerDown={(e) => {
              if (!editableStickers || isEditing) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingBoxId(tb.id);
              onSelectSticker?.(null);
              onSelectTextBox?.(tb.id);
            }}
            onPointerMove={(e) => {
              if (!editableStickers || draggingBoxId !== tb.id || isEditing) return;
              updateTextBoxPosFromEvent(e, tb.id, false);
            }}
            onPointerUp={(e) => {
              if (!editableStickers || draggingBoxId !== tb.id || isEditing) return;
              setDraggingBoxId(null);
              updateTextBoxPosFromEvent(e, tb.id, true);
            }}
          >
            {isEditing ? (
              <textarea
                autoFocus
                className="canvas-textbox-input"
                value={draftBoxText}
                style={{ fontFamily: boxFont, fontSize: `${tb.font_size}px`, color: tb.color, textAlign: tb.align }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setDraftBoxText(e.target.value)}
                onBlur={() => commitInlineTextEdit(tb.id)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" || ((e.metaKey || e.ctrlKey) && e.key === "Enter")) {
                    commitInlineTextEdit(tb.id);
                  }
                }}
              />
            ) : (
              <span>{tb.text}</span>
            )}
            {editableStickers && isSelected && !isEditing && (
              <span className="textbox-drag-hint">Double-click to type · Drag to move</span>
            )}
          </div>
        );
      })}

      {page.layout_type === "cover" && (
        <div
          className={`book-cover-page ${coverStyle === "framed" ? "cover-framed" : ""}`}
          style={{
            borderTop: `${coverStyle === "ribbon" ? 10 : 6}px solid ${accentColor}`,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }}>
              {resolvedOccasion === "custom" && bookCoverCfg?.custom_occasion
                ? bookCoverCfg.custom_occasion
                : occProfile.cover_badge}
            </span>
            {(recipientName || bookCoverCfg?.milestone_date) && (
              <span style={{ fontSize: 13, opacity: 0.82, fontWeight: 600 }}>
                {recipientName ? `For ${recipientName}` : ""}
                {recipientName && bookCoverCfg?.milestone_date ? " · " : ""}
                {bookCoverCfg?.milestone_date || ""}
              </span>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              {coverStyle === "ribbon" && badgeText && (
                <span className="cover-badge-ribbon" style={{ background: accentColor }}>
                  {badgeText}
                </span>
              )}
              <h2 className="book-cover-title" style={{ fontFamily: headingStyle ? headingFont : undefined }}>
                {page.payload.title}
              </h2>
              {bookCoverCfg?.subtitle && (
                <p style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 600, fontFamily: headingFont }}>
                  {bookCoverCfg.subtitle}
                </p>
              )}
              {(bookCoverCfg?.dedication || page.payload.description) && (
                <p style={{ margin: "14px 0 0", maxWidth: "52ch", opacity: 0.84 }}>
                  {bookCoverCfg?.dedication || page.payload.description}
                </p>
              )}
              {bookCoverCfg?.compiled_by && (
                <p style={{ margin: "12px 0 0", fontSize: 14, fontWeight: 700, color: accentColor }}>
                  Compiled with love by {bookCoverCfg.compiled_by}
                </p>
              )}
            </div>

            {page.payload.cover_photo ? (
              <div className={`photo-plate frame-${activeFrame}`} style={{ width: 205, transform: "rotate(2deg)" }}>
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: tapeA }} />}
                <img src={page.payload.cover_photo.url} alt={page.payload.cover_photo.caption || "Cover memory"} />
                {page.payload.cover_photo.caption && (
                  <div className="photo-caption">{page.payload.cover_photo.caption}</div>
                )}
              </div>
            ) : (
              <OccasionScene occasion={resolvedOccasion} compact />
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 12,
              paddingTop: 14,
              borderTop: "1px solid rgba(127, 140, 148, 0.28)",
              fontSize: 14,
            }}
          >
            <span>
              {page.payload.contributor_count ?? 0} contributors · {page.payload.memory_count ?? 0} memories ·{" "}
              {page.payload.photo_count ?? 0} photos
            </span>
            <span style={{ color: accentColor, fontWeight: 700 }}>
              {watermarkEnabled ? "Free Online Preview" : "Watermark-Free Edition"}
            </span>
          </div>
        </div>
      )}

      {page.layout_type === "hero_photo_note" && items[0] && (
        <div className="hero-memory-split">
          <div>
            {items[0].photos[0] && (
              <div
                className={`photo-plate frame-${activeFrame} ${decClass}`}
                style={{ transform: getPlateTransform(items[0], items[0].photos[0].id, -1.2) }}
              >
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: tapeA }} />}
                <img src={items[0].photos[0].url} alt={items[0].photos[0].caption || items[0].title || "Memory"} />
                {items[0].photos[0].caption && (
                  <div className="photo-caption">{items[0].photos[0].caption}</div>
                )}
              </div>
            )}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 12px", fontSize: headingStyle === "handwritten" ? 28 : 22, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "collage_two" && items[0] && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="collage-grid-2">
            {items[0].photos.map((photo, idx) => (
              <div
                key={photo.id}
                className={`photo-plate frame-${activeFrame} ${decClass}`}
                style={{ transform: getPlateTransform(items[0], photo.id, idx % 2 === 0 ? -1 : 1) }}
              >
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />}
                <img src={photo.url} alt={photo.caption || "Memory photo"} />
                {photo.caption && <div className="photo-caption">{photo.caption}</div>}
              </div>
            ))}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 26 : 20, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "collage_grid" && items[0] && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="collage-grid-4">
            {items[0].photos.map((photo, idx) => (
              <div
                key={photo.id}
                className={`photo-plate frame-${activeFrame} collage-slot-${idx} ${decClass}`}
                style={items[0].photo_angles?.[photo.id] !== undefined ? { transform: `rotate(${items[0].photo_angles[photo.id]}deg)` } : undefined}
              >
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />}
                <img src={photo.url} alt={photo.caption || "Collage photo"} />
                {photo.caption && <div className="photo-caption">{photo.caption}</div>}
              </div>
            ))}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 26 : 20, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "editorial_feature" && items[0] && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="collage-editorial">
            {items[0].photos.map((photo, idx) => (
              <div
                key={photo.id}
                className={`photo-plate frame-${activeFrame} collage-slot-${idx} ${decClass}`}
                style={items[0].photo_angles?.[photo.id] !== undefined ? { transform: `rotate(${items[0].photo_angles[photo.id]}deg)` } : undefined}
              >
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />}
                <img src={photo.url} alt={photo.caption || "Feature photo"} />
                {photo.caption && <div className="photo-caption">{photo.caption}</div>}
              </div>
            ))}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 28 : 22, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "filmstrip_strip" && items[0] && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="collage-filmstrip-combo">
            {items[0].photos.map((photo) => (
              <div key={photo.id} className={`photo-plate ${decClass}`}>
                <img src={photo.url} alt={photo.caption || "Filmstrip frame"} />
                {photo.caption && <div className="photo-caption">{photo.caption}</div>}
              </div>
            ))}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 26 : 20, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "diamond_triptych" && items[0] && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="collage-triptych">
            {items[0].photos.map((photo, idx) => (
              <div
                key={photo.id}
                className={`photo-plate frame-${activeFrame} ${decClass}`}
                style={{
                  zIndex: idx === 1 ? 3 : idx + 1,
                  transform:
                    items[0].photo_angles?.[photo.id] !== undefined
                      ? `rotate(${items[0].photo_angles[photo.id]}deg)`
                      : `rotate(${[-5, 1.5, 5, -3][idx % 4]}deg) translateY(${idx % 2 === 0 ? 12 : -8}px)`,
                }}
              >
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />}
                <img src={photo.url} alt={photo.caption || "Scrapbook trio"} />
                {photo.caption && <div className="photo-caption">{photo.caption}</div>}
              </div>
            ))}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 26 : 20, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "freestyle" && items[0] && (() => {
        const defaults = buildDefaultFreestyleLayout(items[0].photos.map((p) => p.id));
        const activeLayout: Record<string, FreestylePhotoPlacement> = {};
        for (const p of items[0].photos) {
          activeLayout[p.id] = page.payload.photo_layout?.[p.id] ?? defaults[p.id];
        }

        const updatePhotoPos = (e: PointerEvent<HTMLDivElement>, photoId: string, commit: boolean) => {
          if (!freestyleRef.current || !onPhotoLayoutChange) return;
          const rect = freestyleRef.current.getBoundingClientRect();
          const x = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
          const y = Math.min(90, Math.max(10, ((e.clientY - rect.top) / rect.height) * 100));
          onPhotoLayoutChange(
            {
              ...activeLayout,
              [photoId]: { ...activeLayout[photoId], x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) },
            },
            commit
          );
        };

        const updatePhotoSize = (e: PointerEvent<HTMLDivElement>, photoId: string, commit: boolean) => {
          if (!freestyleRef.current || !resizingPhoto || !onPhotoLayoutChange) return;
          const rect = freestyleRef.current.getBoundingClientRect();
          const deltaPct = ((e.clientX - resizingPhoto.startX) / rect.width) * 100 * 1.6;
          const nextW = Math.min(72, Math.max(14, resizingPhoto.startW + deltaPct));
          onPhotoLayoutChange(
            {
              ...activeLayout,
              [photoId]: { ...activeLayout[photoId], w: Number(nextW.toFixed(1)) },
            },
            commit
          );
        };

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div ref={freestyleRef} className="freestyle-canvas">
              {items[0].photos.map((photo, idx) => {
                const pl = activeLayout[photo.id];
                const isSelected = selectedPhotoId === photo.id;
                const photoFrame = pl.frame || activeFrame;
                const showPhotoTape = photoFrame !== "clean" && photoFrame !== "filmstrip";
                return (
                  <div
                    key={photo.id}
                    className={`photo-plate frame-${photoFrame} freestyle-photo ${editableStickers ? "editable" : ""} ${isSelected ? "selected" : ""} ${decClass}`}
                    style={{
                      left: `${pl.x}%`,
                      top: `${pl.y}%`,
                      width: `${pl.w}%`,
                      zIndex: pl.z,
                      transform: `translate(-50%, -50%) rotate(${pl.rotate}deg)`,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (editableStickers) {
                        onSelectSticker?.(null);
                        onSelectTextBox?.(null);
                        onSelectPhoto?.(photo.id);
                      }
                    }}
                    onPointerDown={(e) => {
                      if (!editableStickers) return;
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDraggingPhotoId(photo.id);
                      onSelectSticker?.(null);
                      onSelectTextBox?.(null);
                      onSelectPhoto?.(photo.id);
                    }}
                    onPointerMove={(e) => {
                      if (!editableStickers || draggingPhotoId !== photo.id) return;
                      updatePhotoPos(e, photo.id, false);
                    }}
                    onPointerUp={(e) => {
                      if (!editableStickers || draggingPhotoId !== photo.id) return;
                      setDraggingPhotoId(null);
                      updatePhotoPos(e, photo.id, true);
                    }}
                  >
                    {showPhotoTape && <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />}
                    <img src={photo.url} alt={photo.caption || "Freestyle photo"} draggable={false} />
                    {photo.caption && <div className="photo-caption">{photo.caption}</div>}
                    {editableStickers && isSelected && (
                      <div
                        className="freestyle-resize-handle"
                        title="Drag to resize photo"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setResizingPhoto({ id: photo.id, startX: e.clientX, startW: pl.w });
                        }}
                        onPointerMove={(e) => {
                          if (!resizingPhoto || resizingPhoto.id !== photo.id) return;
                          e.stopPropagation();
                          updatePhotoSize(e, photo.id, false);
                        }}
                        onPointerUp={(e) => {
                          if (!resizingPhoto || resizingPhoto.id !== photo.id) return;
                          e.stopPropagation();
                          updatePhotoSize(e, photo.id, true);
                          setResizingPhoto(null);
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ textAlign }}>
              {renderMemoryMeta(items[0])}
              {items[0].title && (
                <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 26 : 20, fontFamily: headingFont }}>
                  {items[0].title}
                </h3>
              )}
              {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
              <div className="memory-author-line">
                — {items[0].author_name}
                {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
              </div>
            </div>
          </div>
        );
      })()}

      {page.layout_type === "scrapbook_mosaic" && items[0] && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="collage-mosaic">
            {items[0].photos.map((photo, idx) => (
              <div
                key={photo.id}
                className={`photo-plate frame-${activeFrame} ${items[0].photo_angles?.[photo.id] === undefined ? `mosaic-tilt-${idx % 4}` : ""} ${decClass}`}
                style={items[0].photo_angles?.[photo.id] !== undefined ? { transform: `rotate(${items[0].photo_angles[photo.id]}deg)` } : undefined}
              >
                {showTapeStrip && <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />}
                <img src={photo.url} alt={photo.caption || "Scrapbook photo"} />
                {photo.caption && <div className="photo-caption">{photo.caption}</div>}
              </div>
            ))}
          </div>
          <div style={{ textAlign }}>
            {renderMemoryMeta(items[0])}
            {items[0].title && (
              <h3 style={{ margin: "0 0 8px", fontSize: headingStyle === "handwritten" ? 26 : 20, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            {items[0].body && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{items[0].body}</p>}
            <div className="memory-author-line">
              — {items[0].author_name}
              {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
            </div>
          </div>
        </div>
      )}

      {page.layout_type === "letter_spread" && items[0] && (
        <div className={`note-card paper-tex-ruled ${decClass}`} style={{ minHeight: 340, padding: 32, textAlign, position: "relative" }}>
          <span className="scrapbook-tape" style={{ background: tapeA }} />
          <div>
            {renderMemoryMeta(items[0])}
            <div style={{ fontSize: 13, color: accentColor, fontWeight: 700, marginBottom: 8 }}>
              {items[0].kind === "letter" ? "Personal Letter" : "Written Memory"}
            </div>
            {items[0].title && (
              <h3 style={{ margin: "0 0 14px", fontSize: headingStyle === "handwritten" ? 30 : 24, fontFamily: headingFont }}>
                {items[0].title}
              </h3>
            )}
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.65, whiteSpace: "pre-line" }}>{items[0].body}</p>
          </div>
          <div className="memory-author-line">
            — {items[0].author_name}
            {items[0].relationship_label ? ` (${items[0].relationship_label})` : ""}
          </div>
        </div>
      )}

      {page.layout_type === "notes_pair" && (
        <div className="notes-pair-grid">
          {items.map((item, idx) => (
            <div key={item.contribution_id} className={`note-card ${decClass}`} style={{ textAlign, position: "relative" }}>
              <span className="scrapbook-tape" style={{ background: idx % 2 === 0 ? tapeA : tapeB }} />
              <div>
                {renderMemoryMeta(item)}
                {item.title && (
                  <h3 style={{ margin: "0 0 10px", fontSize: headingStyle === "handwritten" ? 24 : 19, fontFamily: headingFont }}>
                    {item.title}
                  </h3>
                )}
                <p style={{ margin: 0, whiteSpace: "pre-line" }}>{item.body}</p>
              </div>
              <div className="memory-author-line">
                — {item.author_name}
                {item.relationship_label ? ` (${item.relationship_label})` : ""}
              </div>
            </div>
          ))}
        </div>
      )}

      {page.layout_type === "roll_call" && (
        <div style={{ padding: "8px 4px" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: accentColor, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Contributors Roll Call
          </div>
          <h3 style={{ margin: "6px 0 4px", fontFamily: headingFont, fontSize: 28 }}>
            {recipientName ? `Signed with love for ${recipientName}` : "Signed with love"}
          </h3>
          {page.payload.compiled_by && (
            <p style={{ margin: 0, fontSize: 14, opacity: 0.8 }}>
              Put together by {page.payload.compiled_by}
            </p>
          )}
          <div className="roll-call-grid">
            {(page.payload.signatures ?? []).map((sig, idx) => (
              <div key={`${sig.author_name}-${idx}`} className="roll-call-tag">
                <StickerGlyph name={sig.sticker_icon} color={accentColor} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{sig.author_name}</div>
                  {sig.relationship_label && (
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{sig.relationship_label}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 13,
          opacity: 0.72,
          paddingTop: 10,
          borderTop: "1px solid rgba(127, 140, 148, 0.22)",
        }}
      >
        <span>
          Page {page.page_number} of {totalPages}
        </span>
        <span>{watermarkEnabled ? "Keepsake Preview · Server-watermarked photos" : "Keepsake Edition"}</span>
      </div>
    </div>
  );
}
