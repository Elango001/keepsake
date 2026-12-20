import { BookHeart, Check, Copy, ExternalLink, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { api, type BookSummary, type OccasionInfo, type OccasionType, type ScrapbookDesignPreset, type ThemeInfo } from "../lib/api";
import { OCCASION_PROFILES, SCRAPBOOK_DESIGNS } from "../lib/occasions";
import { useAuth } from "../lib/auth";

const DEFAULT_OCCASIONS: OccasionInfo[] = [
  { id: "birthday", label: "Birthday" },
  { id: "farewell", label: "College Farewell" },
  { id: "anniversary", label: "Anniversary" },
  { id: "family", label: "Family Memory" },
  { id: "friendship", label: "Friendship" },
  { id: "christmas", label: "Christmas" },
  { id: "new_year", label: "New Year" },
  { id: "custom", label: "Custom Occasion" },
];

export function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [books, setBooks] = useState<BookSummary[]>([]);
  const [themes, setThemes] = useState<ThemeInfo[]>([]);
  const [occasions, setOccasions] = useState<OccasionInfo[]>(DEFAULT_OCCASIONS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const initialTitle = searchParams.get("title") || "";
  const initialOccasion = (searchParams.get("occasion") as OccasionType) || "birthday";
  const [showCreate, setShowCreate] = useState(Boolean(initialTitle || searchParams.get("occasion")));

  const [title, setTitle] = useState(initialTitle);
  const [recipientName, setRecipientName] = useState("");
  const [occasion, setOccasion] = useState<OccasionType>(initialOccasion);
  const [customOccasion, setCustomOccasion] = useState("");
  const [compiledBy, setCompiledBy] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");
  const [friendPrompt, setFriendPrompt] = useState("");
  const [presets, setPresets] = useState<ScrapbookDesignPreset[]>(SCRAPBOOK_DESIGNS);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    SCRAPBOOK_DESIGNS.find((d) => d.occasion === initialOccasion)?.id ?? SCRAPBOOK_DESIGNS[0].id
  );
  const [themeId, setThemeId] = useState(
    SCRAPBOOK_DESIGNS.find((d) => d.occasion === initialOccasion)?.theme_id ?? "classic-linen"
  );
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate(`/auth?next=${encodeURIComponent(location.pathname + location.search)}`);
    }
  }, [authLoading, user, navigate, location.pathname, location.search]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [booksData, catalog] = await Promise.all([api.listBooks(), api.getCatalog()]);
        if (!active) return;
        setBooks(booksData);
        setThemes(catalog.themes.filter((t) => !t.is_premium));
        if (catalog.occasions.length > 0) {
          setOccasions(catalog.occasions);
        }
        if (catalog.scrapbook_designs && catalog.scrapbook_designs.length > 0) {
          setPresets(catalog.scrapbook_designs);
        }
        if (booksData.length === 0) {
          setShowCreate(true);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load your memory books");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const activePreset = presets.find((p) => p.id === selectedPresetId) ?? presets.find((p) => p.occasion === occasion) ?? presets[0];

  const handleSelectOccasion = (nextOcc: OccasionType) => {
    setOccasion(nextOcc);
    const matching = presets.find((p) => p.occasion === nextOcc);
    if (matching) {
      setSelectedPresetId(matching.id);
      setThemeId(matching.theme_id);
    }
  };

  const handleSelectPreset = (preset: ScrapbookDesignPreset) => {
    setSelectedPresetId(preset.id);
    setOccasion(preset.occasion);
    setThemeId(preset.theme_id);
  };

  const handleCreateBook = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const created = await api.createBook({
        title: title.trim(),
        recipient_name: recipientName.trim(),
        occasion,
        theme_id: themeId,
        description: description.trim() || undefined,
        cover_config: {
          custom_occasion: occasion === "custom" ? customOccasion.trim() : "",
          compiled_by: compiledBy.trim(),
          milestone_date: milestoneDate.trim(),
          friend_prompt: friendPrompt.trim(),
          subtitle: activePreset?.cover_subtitle || "",
          preset_id: activePreset?.id || "",
          paper_texture: activePreset?.paper_texture || "",
          paper_tint: activePreset?.paper_tint || "",
          frame_style: activePreset?.frame_style || "",
          accent_color: activePreset?.accent_color || "#0d7480",
          tape_colors: activePreset?.tape_colors || [],
        },
      });
      navigate(`/books/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create book");
    } finally {
      setCreating(false);
    }
  };

  const handleCopyInvite = async (book: BookSummary) => {
    const shareUrl = `${window.location.origin}/b/${book.invite_token}`;
    await navigator.clipboard.writeText(shareUrl);
    void api.trackEvent("invite_shared", book.id, { source: "dashboard" });
    setCopiedId(book.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDeleteBook = async (bookId: string) => {
    if (!window.confirm("Delete this memory book and all its memories?")) return;
    try {
      await api.deleteBook(bookId);
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete book");
    }
  };

  if (authLoading || !user) {
    return null;
  }

  return (
    <AppShell>
      <div className="app-header">
        <div>
          <h1 className="app-h1">What memory book are we making today?</h1>
          <p className="app-sub">
            Start a book in seconds, share the link with friends, and arrange your photos into a keepsake.
          </p>
        </div>
        <button type="button" className="btn btn-accent" onClick={() => setShowCreate((v) => !v)}>
          <Plus size={16} /> {showCreate ? "Hide creator" : "Make a new book"}
        </button>
      </div>

      {error && (
        <div className="alert-error" style={{ marginBottom: 20 }}>
          {error}
        </div>
      )}

      {showCreate && (
        <form
          className="panel"
          onSubmit={handleCreateBook}
          style={{
            marginBottom: 28,
            background: "radial-gradient(at 50% 0%, #fff0ca, #fffdfa 65%)",
            borderColor: "#d9b980",
          }}
        >
          <div className="panel-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Sparkles size={18} color="#d4474b" />
              <h2 className="panel-title">Start a new memory book</h2>
            </div>
            <span className="badge badge-accent">Free to collect memories</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
            <label className="field">
              <span className="field-label">Book title</span>
              <input
                className="input"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Neha's Farewell Book"
              />
            </label>

            <label className="field">
              <span className="field-label">Recipient name (optional)</span>
              <input
                className="input"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g., Neha — or leave blank for a group/trip book"
              />
            </label>
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <span className="field-label">Pick an occasion</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {occasions.map((o) => {
                const active = occasion === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`btn ${active ? "btn-primary" : "btn-ghost"}`}
                    style={{ height: 36, padding: "0 14px", fontSize: 13 }}
                    onClick={() => handleSelectOccasion(o.id)}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <span className="field-label">Predefined scrapbook design</span>
            <div className="preset-grid">
              {[...presets]
                .sort((a, b) => (a.occasion === occasion ? -1 : b.occasion === occasion ? 1 : 0))
                .slice(0, 6)
                .map((preset) => {
                  const active = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`preset-card ${active ? "active" : ""}`}
                      onClick={() => handleSelectPreset(preset)}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ fontSize: 14 }}>{preset.name}</strong>
                        <div style={{ display: "flex", gap: 4 }}>
                          <span style={{ width: 12, height: 12, borderRadius: "50%", background: preset.tape_colors[0] }} />
                          <span style={{ width: 12, height: 12, borderRadius: "50%", background: preset.tape_colors[1] }} />
                        </div>
                      </div>
                      <span style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.35 }}>{preset.tagline}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: preset.accent_color, textTransform: "uppercase" }}>
                        {preset.frame_style} frame · {preset.paper_texture} paper
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          {occasion === "custom" && (
            <label className="field" style={{ marginTop: 14, maxWidth: 380 }}>
              <span className="field-label">Name your occasion</span>
              <input
                className="input"
                value={customOccasion}
                onChange={(e) => setCustomOccasion(e.target.value)}
                placeholder="e.g., Baby Shower, Retirement, Thank You"
              />
            </label>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginTop: 16 }}>
            <label className="field">
              <span className="field-label">Made by / From (optional)</span>
              <input
                className="input"
                value={compiledBy}
                onChange={(e) => setCompiledBy(e.target.value)}
                placeholder="e.g., Block B Friends"
              />
            </label>

            <label className="field">
              <span className="field-label">Date or year (optional)</span>
              <input
                className="input"
                value={milestoneDate}
                onChange={(e) => setMilestoneDate(e.target.value)}
                placeholder="e.g., Dec 2026 or 2016–2026"
              />
            </label>

            <label className="field">
              <span className="field-label">Question prompt for friends (optional)</span>
              <input
                className="input"
                value={friendPrompt}
                onChange={(e) => setFriendPrompt(e.target.value)}
                placeholder={OCCASION_PROFILES[occasion]?.default_prompt}
              />
            </label>
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <span className="field-label">Choose a paper style</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {(themes.length > 0
                ? themes
                : [
                    { id: "classic-linen", name: "Classic Linen", paper_bg: "#f7f9fa", accent: "#0d7480" },
                    { id: "warm-parchment", name: "Warm Parchment", paper_bg: "#f6f4ef", accent: "#2b4c59" },
                  ]
              ).map((t) => {
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "8px 14px",
                      borderRadius: 14,
                      border: active ? "2px solid #ab6b24" : "1.5px solid var(--border)",
                      background: active ? "#fff0ca" : "var(--surface-raised)",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        background: t.paper_bg,
                        border: `2px solid ${t.accent}`,
                      }}
                    />
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="field" style={{ marginTop: 16 }}>
            <span className="field-label">Note for friends when they open your link (optional)</span>
            <textarea
              className="textarea"
              style={{ minHeight: 74 }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Drop your favorite photos, funny memories, and wishes here before Friday!"
            />
          </label>

          <div style={{ marginTop: 18, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-accent" disabled={creating} style={{ height: 46, padding: "0 24px" }}>
              <BookHeart size={16} /> {creating ? "Setting up your book..." : "Create my memory book"}
            </button>
            {books.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Your memory books</h2>
          <span style={{ fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>
            {books.length} {books.length === 1 ? "book" : "books"}
          </span>
        </div>

        {loading ? (
          <p style={{ margin: 0, color: "var(--muted)" }}>Opening your bookshelf...</p>
        ) : books.length === 0 ? (
          <div className="alert-info">
            Your bookshelf is empty right now. Fill out the quick card above to start your first collaborative memory
            book!
          </div>
        ) : (
          <div className="book-list">
            {books.map((book) => (
              <div key={book.id} className="book-row">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <Link to={`/books/${book.id}`} style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 19 }}>
                      {book.title}
                    </Link>
                    <span className="badge">
                      {book.occasion === "custom" && book.cover_config?.custom_occasion
                        ? book.cover_config.custom_occasion
                        : book.occasion.replace("_", " ")}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
                    {book.recipient_name ? `For ${book.recipient_name} · ` : ""}
                    {book.contribution_count} memories · {book.photo_count} photos
                  </div>
                </div>

                <button type="button" className="btn btn-secondary" onClick={() => handleCopyInvite(book)}>
                  {copiedId === book.id ? <Check size={15} /> : <Copy size={15} />}
                  {copiedId === book.id ? "Link copied!" : "Copy invite link"}
                </button>

                <Link className="btn btn-ghost" to={`/b/${book.invite_token}`} target="_blank">
                  <ExternalLink size={15} /> Read book
                </Link>

                <div style={{ display: "flex", gap: 8 }}>
                  <Link className="btn btn-primary" to={`/books/${book.id}`}>
                    Open scrapbook
                  </Link>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => handleDeleteBook(book.id)}
                    aria-label={`Delete ${book.title}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
