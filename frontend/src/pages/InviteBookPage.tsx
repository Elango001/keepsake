import { BookHeart, BookOpen, Edit3, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { BookSpreadRenderer } from "../components/BookSpreadRenderer";
import { api, type ContributionKind, type ContributionOut, type PublicBookInvite } from "../lib/api";
import { OCCASION_PROFILES, STICKER_OPTIONS } from "../lib/occasions";
import { useAuth } from "../lib/auth";

interface PendingPhoto {
  file: File;
  previewUrl: string;
  caption: string;
}

export function InviteBookPage() {
  const { inviteToken } = useParams<{ inviteToken: string }>();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [book, setBook] = useState<PublicBookInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);

  const [showForm, setShowForm] = useState(location.hash === "#contribute");
  const [editingContrib, setEditingContrib] = useState<ContributionOut | null>(null);

  const [authorName, setAuthorName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [kind, setKind] = useState<ContributionKind>("photo_memory");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [memoryWhenWhere, setMemoryWhenWhere] = useState("");
  const [songMemory, setSongMemory] = useState("");
  const [stickerIcon, setStickerIcon] = useState("heart");
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadInvite = async () => {
    if (!inviteToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getInviteView(inviteToken);
      setBook(data);
      setPageIdx((idx) => Math.min(idx, Math.max(0, data.pages.length - 1)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load memory book");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInvite();
  }, [inviteToken, user?.id]);

  useEffect(() => {
    if (user && !authorName) {
      setAuthorName(user.display_name);
    }
  }, [user, authorName]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const next = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      caption: "",
    }));
    setPendingPhotos((prev) => [...prev, ...next].slice(0, 8));
  };

  const resetForm = () => {
    setEditingContrib(null);
    setTitle("");
    setBody("");
    setRelationship("");
    setMemoryWhenWhere("");
    setSongMemory("");
    setStickerIcon("heart");
    setKind("photo_memory");
    pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPendingPhotos([]);
    setShowForm(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteToken) return;
    setSubmitting(true);
    setError(null);
    try {
      let targetContribId: string;
      if (editingContrib) {
        const updated = await api.updateContribution(editingContrib.id, {
          author_name: authorName.trim(),
          relationship_label: relationship.trim() || null,
          kind,
          title: title.trim() || null,
          body: body.trim(),
          memory_when_where: memoryWhenWhere.trim() || null,
          song_memory: songMemory.trim() || null,
          sticker_icon: stickerIcon,
        });
        targetContribId = updated.id;
      } else {
        const created = await api.createContribution(inviteToken, {
          author_name: authorName.trim(),
          relationship_label: relationship.trim() || undefined,
          kind,
          title: title.trim() || undefined,
          body: body.trim(),
          memory_when_where: memoryWhenWhere.trim() || undefined,
          song_memory: songMemory.trim() || undefined,
          sticker_icon: stickerIcon,
        });
        targetContribId = created.id;
      }

      for (const item of pendingPhotos) {
        await api.uploadPhoto(targetContribId, item.file, item.caption.trim() || undefined);
      }

      resetForm();
      setSubmittedNotice(true);
      await loadInvite();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save contribution");
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (c: ContributionOut) => {
    setEditingContrib(c);
    setAuthorName(c.author_name);
    setRelationship(c.relationship_label || "");
    setKind(c.kind);
    setTitle(c.title || "");
    setBody(c.body);
    setMemoryWhenWhere(c.memory_when_where || "");
    setSongMemory(c.song_memory || "");
    setStickerIcon(c.sticker_icon || "heart");
    setShowForm(true);
  };

  const handleDeleteOwn = async (id: string) => {
    if (!window.confirm("Delete your memory from this book?")) return;
    try {
      await api.deleteContribution(id);
      await loadInvite();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete memory");
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    try {
      await api.deletePhoto(photoId);
      await loadInvite();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove photo");
    }
  };

  const loginRedirectUrl = `/auth?next=${encodeURIComponent(`/b/${inviteToken}#contribute`)}`;

  const handleViralCreatorCta = () => {
    if (book) {
      void api.trackEvent("contributor_cta_clicked", book.id, { occasion: book.occasion });
    }
    if (user) {
      navigate("/dashboard");
    } else {
      navigate("/auth?mode=register&next=%2Fdashboard");
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)" }}>
      <header className="invite-topbar">
        <div className="invite-topbar-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Link to="/" className="pmt-brand">
              <span className="pmt-brand-icon" style={{ width: 32, height: 32 }}>
                <BookHeart size={17} />
              </span>
              Keepsake
            </Link>
            {book && (
              <span style={{ fontSize: 14, color: "rgba(255, 248, 238, 0.78)" }}>
                {book.title}
                {book.recipient_name ? ` · For ${book.recipient_name}` : ""}
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {user ? (
              <>
                <span style={{ fontSize: 13, color: "rgba(255, 248, 238, 0.85)" }}>Signed in as {user.display_name}</span>
                {book?.is_owner && (
                  <Link className="btn btn-secondary" to={`/books/${book.id}`}>
                    Creator studio
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => {
                    setEditingContrib(null);
                    setShowForm((v) => !v);
                  }}
                >
                  <Plus size={16} /> {showForm ? "Close form" : "Add a memory"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
                  Sign out
                </button>
              </>
            ) : (
              <Link className="btn btn-accent" to={loginRedirectUrl}>
                <Plus size={16} /> Sign in free to add a memory
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="invite-body">
        {loading && <p style={{ color: "var(--muted)" }}>Loading memory book...</p>}
        {error && <div className="alert-error">{error}</div>}
        {submittedNotice && (
          <div className="alert-info" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <span>
              Your memory was added and arranged into <strong>{book?.title}</strong>! Want to start a memory book for
              someone special?
            </span>
            <button type="button" className="btn btn-accent" onClick={handleViralCreatorCta}>
              <Sparkles size={15} /> Create your own book
            </button>
          </div>
        )}

        {book && (
          <>
            {!user && (
              <div className="alert-info" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <span>
                  You are viewing the public preview of <strong>{book.title}</strong>. No login is needed to read. Sign
                  in with a free account to add photos or memories.
                </span>
                <Link className="btn btn-primary" to={loginRedirectUrl}>
                  Sign in / Create free account
                </Link>
              </div>
            )}

            {user && showForm && (
              <form className="panel" onSubmit={handleSubmit}>
                <div className="panel-header">
                  <h2 className="panel-title">
                    {editingContrib ? "Edit your contribution" : `Contribute to ${book.title}`}
                  </h2>
                  <button type="button" className="btn btn-ghost" onClick={resetForm}>
                    Cancel
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                  <label className="field">
                    <span className="field-label">Your name shown in book</span>
                    <input
                      className="input"
                      required
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">
                      {book.recipient_name ? `How you know ${book.recipient_name}` : "Your role / connection (optional)"}
                    </span>
                    <input
                      className="input"
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      placeholder="e.g., College roommate, Sister, Travel crew"
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Entry type</span>
                    <select
                      className="select"
                      value={kind}
                      onChange={(e) => setKind(e.target.value as ContributionKind)}
                    >
                      <option value="photo_memory">Photo & memory</option>
                      <option value="story">Funny story / incident</option>
                      <option value="letter">Personal letter / wish</option>
                    </select>
                  </label>
                </div>

                <label className="field" style={{ marginTop: 14 }}>
                  <span className="field-label">Headline / memory title (optional)</span>
                  <input
                    className="input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., That 3 AM Maggi run before finals"
                  />
                </label>

                <label className="field" style={{ marginTop: 14 }}>
                  <span className="field-label">
                    {book.cover_config?.friend_prompt || OCCASION_PROFILES[book.occasion]?.default_prompt}
                  </span>
                  <textarea
                    className="textarea"
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write your favorite memory, funny incident, or wish..."
                  />
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginTop: 14 }}>
                  <label className="field">
                    <span className="field-label">When / Where (optional)</span>
                    <input
                      className="input"
                      value={memoryWhenWhere}
                      onChange={(e) => setMemoryWhenWhere(e.target.value)}
                      placeholder="e.g., Goa · Dec 2024"
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Song reminder (optional)</span>
                    <input
                      className="input"
                      value={songMemory}
                      onChange={(e) => setSongMemory(e.target.value)}
                      placeholder="e.g., Yellow · Coldplay"
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Sticker charm (optional)</span>
                    <select className="select" value={stickerIcon} onChange={(e) => setStickerIcon(e.target.value)}>
                      {STICKER_OPTIONS.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div style={{ marginTop: 16 }}>
                  <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
                    <Upload size={15} /> Attach photos (JPEG, PNG, WEBP)
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleFileChange}
                      style={{ display: "none" }}
                    />
                  </label>

                  {pendingPhotos.length > 0 && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12, marginTop: 14 }}>
                      {pendingPhotos.map((item, idx) => (
                        <div key={item.previewUrl} style={{ border: "1px solid var(--border)", padding: 8, background: "var(--bg)" }}>
                          <img
                            src={item.previewUrl}
                            alt="Selected preview"
                            style={{ width: "100%", height: 120, objectFit: "cover" }}
                          />
                          <input
                            className="input"
                            style={{ marginTop: 8, padding: "6px 8px", fontSize: 13 }}
                            placeholder="Caption (optional)"
                            value={item.caption}
                            onChange={(e) =>
                              setPendingPhotos((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, caption: e.target.value } : p))
                              )
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 18 }}>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitting ? "Saving & arranging book..." : editingContrib ? "Save changes" : "Submit memory"}
                  </button>
                </div>
              </form>
            )}

            {/* Online Book Reader */}
            <section>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <BookOpen size={18} />
                  <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Online book preview</h1>
                  {book.watermark_enabled && <span className="badge badge-warn">Watermarked preview</span>}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={pageIdx <= 0}
                    onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: 14, color: "var(--muted)", minWidth: 96, textAlign: "center" }}>
                    Page {pageIdx + 1} / {book.pages.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={pageIdx >= book.pages.length - 1}
                    onClick={() => setPageIdx((i) => Math.min(book.pages.length - 1, i + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>

              {book.pages[pageIdx] && (
                <BookSpreadRenderer
                  page={book.pages[pageIdx]}
                  themeId={book.theme_id}
                  occasion={book.occasion}
                  editorConfig={book.editor_config}
                  watermarkEnabled={book.watermark_enabled}
                  totalPages={book.pages.length}
                />
              )}
            </section>

            {/* Contributor's own submissions */}
            {user && book.my_contributions.length > 0 && (
              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">Your contributions ({book.my_contributions.length})</h2>
                </div>
                <div className="book-list">
                  {book.my_contributions.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: 14,
                        border: "1px solid var(--border)",
                        borderRadius: 6,
                        background: "var(--bg)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ fontWeight: 600 }}>
                          {c.title || c.kind.replace("_", " ")}
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button type="button" className="btn btn-ghost" onClick={() => startEdit(c)}>
                            <Edit3 size={14} /> Edit
                          </button>
                          <button type="button" className="btn btn-danger" onClick={() => handleDeleteOwn(c.id)}>
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </div>
                      <p style={{ margin: 0, whiteSpace: "pre-line" }}>{c.body}</p>
                      {c.photos.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                          {c.photos.map((p) => (
                            <div key={p.id} style={{ position: "relative" }}>
                              <img
                                src={p.url}
                                alt={p.caption || "Uploaded photo"}
                                style={{ width: 120, height: 90, objectFit: "cover", border: "1px solid var(--border)" }}
                              />
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ height: 26, padding: "0 8px", fontSize: 12, marginTop: 4 }}
                                onClick={() => handleDeletePhoto(p.id)}
                              >
                                Remove photo
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
            {/* Contributor-to-Creator Viral Acquisition Prompt */}
            {!book.is_owner && (
              <section
                className="panel"
                style={{
                  background: "var(--surface)",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
                    Celebrating a birthday, farewell, or milestone soon?
                  </h2>
                  <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--muted)" }}>
                    Start a collaborative Keepsake book for free and invite your friends to contribute photos and notes.
                  </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={handleViralCreatorCta}>
                  Start your own memory book
                </button>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
