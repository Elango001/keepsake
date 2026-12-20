import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { buildDefaultFreestyleLayout } from "../components/BookSpreadRenderer";
import { CanvaStudioWorkspace } from "../components/CanvaStudioWorkspace";
import {
  api,
  type BookDetail,
  type BookEntitlements,
  type CollageLayoutType,
  type ContributionKind,
  type FrameStyle,
  type FreestylePhotoPlacement,
  type OccasionInfo,
  type OccasionType,
  type OrderOut,
  type PagePatchPayload,
  type PageSticker,
  type PageTextBox,
  type PdfJobOut,
  type ScrapbookDesignPreset,
  type SkuCode,
  type SkuInfo,
  type StyleOption,
  type ThemeInfo,
} from "../lib/api";
import { COLLAGE_LAYOUT_OPTIONS, FRAME_OPTIONS, OCCASION_PROFILES, SCRAPBOOK_DESIGNS, STICKER_OPTIONS } from "../lib/occasions";
import {
  applyDraftToBook,
  applyPatchToPage,
  clearBookDraft,
  mergePagePatches,
  saveBookDraft,
  type DirtyPagePatches,
} from "../lib/pageDrafts";
import { useAuth } from "../lib/auth";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BookStudioPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [book, setBook] = useState<BookDetail | null>(null);
  const [themes, setThemes] = useState<ThemeInfo[]>([]);
  const [fonts, setFonts] = useState<StyleOption[]>([]);
  const [decorations, setDecorations] = useState<StyleOption[]>([]);
  const [coverStyles, setCoverStyles] = useState<StyleOption[]>([]);
  const [occasions, setOccasions] = useState<OccasionInfo[]>([]);
  const [presets, setPresets] = useState<ScrapbookDesignPreset[]>(SCRAPBOOK_DESIGNS);
  const [skus, setSkus] = useState<SkuInfo[]>([]);
  const [entitlements, setEntitlements] = useState<BookEntitlements | null>(null);
  const [pdfJobs, setPdfJobs] = useState<PdfJobOut[]>([]);
  const [printableJobs, setPrintableJobs] = useState<PdfJobOut[]>([]);

  const [tab, setTab] = useState<"scrapbook" | "memories" | "style_export">("scrapbook");
  const [currentPageIdx, setCurrentPageIdx] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [dirtyPatches, setDirtyPatches] = useState<DirtyPagePatches>({});
  const dirtyRef = useRef<DirtyPagePatches>({});
  const bookIdRef = useRef<string | undefined>(bookId);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    bookIdRef.current = bookId;
  }, [bookId]);

  useEffect(() => {
    dirtyRef.current = dirtyPatches;
  }, [dirtyPatches]);

  // Checkout state
  const [pendingMockOrder, setPendingMockOrder] = useState<OrderOut | null>(null);
  const [processingSku, setProcessingSku] = useState<SkuCode | null>(null);
  const [requestingPdf, setRequestingPdf] = useState(false);
  const [requestingPrintable, setRequestingPrintable] = useState(false);

  // Studio direct upload & collage builder state
  const [showAddMemory, setShowAddMemory] = useState(false);
  const [memKind, setMemKind] = useState<ContributionKind>("photo_memory");
  const [memTitle, setMemTitle] = useState("");
  const [memBody, setMemBody] = useState("");
  const [memWhenWhere, setMemWhenWhere] = useState("");
  const [memSong, setMemSong] = useState("");
  const [memSticker, setMemSticker] = useState("heart");
  const [memPhotos, setMemPhotos] = useState<Array<{ file: File; previewUrl: string; caption: string }>>([]);
  const [submittingMemory, setSubmittingMemory] = useState(false);

  const [showCollageBuilder, setShowCollageBuilder] = useState(false);
  const [collageTitle, setCollageTitle] = useState("");
  const [collageCaption, setCollageCaption] = useState("");
  const [collageLayout, setCollageLayout] = useState<Exclude<CollageLayoutType, "hero_photo_note">>(
    "editorial_feature"
  );
  const [collageFrame, setCollageFrame] = useState<FrameStyle>("polaroid");
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [creatingCollage, setCreatingCollage] = useState(false);

  // Look & customization fields
  const [title, setTitle] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [occasion, setOccasion] = useState<OccasionType>("birthday");
  const [customOccasion, setCustomOccasion] = useState("");
  const [themeId, setThemeId] = useState("classic-linen");
  const [subtitle, setSubtitle] = useState("");
  const [dedication, setDedication] = useState("");
  const [compiledBy, setCompiledBy] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");
  const [friendPrompt, setFriendPrompt] = useState("");
  const [coverPhotoId, setCoverPhotoId] = useState<string>("");
  const [coverStyle, setCoverStyle] = useState<"standard" | "framed" | "ribbon">("standard");
  const [badgeText, setBadgeText] = useState("");
  const [fontId, setFontId] = useState<"albert" | "imbue-serif" | "typewriter">("albert");
  const [decorationId, setDecorationId] = useState<"none" | "corner-mounts" | "tape-strip" | "double-rule">("none");
  const [textAlign, setTextAlign] = useState<"left" | "center">("left");
  const [isPublicPreview, setIsPublicPreview] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate(`/auth?next=${encodeURIComponent(`/books/${bookId}`)}`);
    }
  }, [authLoading, user, navigate, bookId]);

  const loadBook = useCallback(async () => {
    if (!bookId) return;
    setLoading(true);
    try {
      const [rawDetail, catalog, ent] = await Promise.all([
        api.getBook(bookId),
        api.getCatalog(),
        api.getBookEntitlements(bookId),
      ]);
      const { book: detail, dirtyPatches: restoredPatches, restored } = applyDraftToBook(rawDetail);
      setBook(detail);
      dirtyRef.current = restoredPatches;
      setDirtyPatches(restoredPatches);
      if (restored) {
        setStatusNotice("Restored unsaved local changes — click Save changes to publish to your book.");
      }
      setThemes(catalog.themes);
      setFonts(catalog.fonts);
      setDecorations(catalog.decorations);
      setCoverStyles(catalog.cover_styles);
      setOccasions(catalog.occasions);
      if (catalog.scrapbook_designs && catalog.scrapbook_designs.length > 0) {
        setPresets(catalog.scrapbook_designs);
      }
      setSkus(catalog.skus);
      setEntitlements(ent);

      setTitle(detail.title);
      setRecipientName(detail.recipient_name);
      setOccasion(detail.occasion);
      setCustomOccasion(detail.cover_config?.custom_occasion || "");
      setThemeId(detail.theme_id);
      setSubtitle(detail.cover_config?.subtitle || "");
      setDedication(detail.cover_config?.dedication || detail.description || "");
      setCompiledBy(detail.cover_config?.compiled_by || "");
      setMilestoneDate(detail.cover_config?.milestone_date || "");
      setFriendPrompt(detail.cover_config?.friend_prompt || "");
      setCoverPhotoId(detail.cover_config?.cover_photo_id || "");
      setCoverStyle(detail.cover_config?.cover_style || "standard");
      setBadgeText(detail.cover_config?.badge_text || "");
      setFontId(detail.editor_config?.font_id || "albert");
      setDecorationId(detail.editor_config?.decoration_id || "none");
      setTextAlign(detail.editor_config?.text_align || "left");
      setIsPublicPreview(detail.is_public_preview);
      setCurrentPageIdx((idx) => Math.min(idx, Math.max(0, detail.pages.length - 1)));

      if (ent.capabilities.pdf_export) {
        setPdfJobs(await api.listPdfExports(bookId));
      } else {
        setPdfJobs([]);
      }
      if (ent.capabilities.printable_bundle) {
        setPrintableJobs(await api.listPrintableExports(bookId));
      } else {
        setPrintableJobs([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scrapbook");
    } finally {
      setLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    if (user) {
      void loadBook();
    }
  }, [user, loadBook]);

  useEffect(() => {
    if (!bookId) return;
    const activeBookPdf =
      entitlements?.capabilities.pdf_export && pdfJobs.some((j) => j.status === "pending" || j.status === "rendering");
    const activePrintable =
      entitlements?.capabilities.printable_bundle &&
      printableJobs.some((j) => j.status === "pending" || j.status === "rendering");
    if (!activeBookPdf && !activePrintable) return;

    const timer = setInterval(async () => {
      try {
        if (activeBookPdf) setPdfJobs(await api.listPdfExports(bookId));
        if (activePrintable) setPrintableJobs(await api.listPrintableExports(bookId));
      } catch {
        // ignore transient poll errors
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [bookId, entitlements?.capabilities.pdf_export, entitlements?.capabilities.printable_bundle, pdfJobs, printableJobs]);

  const flushPendingDraft = useCallback(async (options?: { keepalive?: boolean; silent?: boolean }): Promise<boolean> => {
    const targetBookId = bookIdRef.current;
    const currentDirty = dirtyRef.current;
    const entries = Object.entries(currentDirty);
    if (!targetBookId || entries.length === 0) return true;

    const batchItems = entries.map(([page_id, patch]) => ({ page_id, ...patch }));
    if (!options?.keepalive) setSavingDraft(true);
    try {
      const updatedPages = await api.batchUpdatePages(targetBookId, batchItems, { keepalive: options?.keepalive });
      dirtyRef.current = {};
      clearBookDraft(targetBookId);
      if (!options?.keepalive) {
        setDirtyPatches({});
        setBook((prev) => (prev ? { ...prev, pages: updatedPages } : prev));
        if (!options?.silent) {
          setStatusNotice("All scrapbook changes saved!");
        }
      }
      return true;
    } catch (err) {
      if (!options?.keepalive) {
        setError(err instanceof Error ? err.message : "Failed to save scrapbook changes");
      }
      return false;
    } finally {
      if (!options?.keepalive) setSavingDraft(false);
    }
  }, []);

  const handleDiscardDraft = async () => {
    if (!book) return;
    dirtyRef.current = {};
    setDirtyPatches({});
    clearBookDraft(book.id);
    setStatusNotice("Discarded unsaved local edits.");
    await loadBook();
  };

  useEffect(() => {
    const flushOnLeave = () => {
      if (Object.keys(dirtyRef.current).length > 0) {
        void flushPendingDraft({ keepalive: true, silent: true });
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flushOnLeave();
    };
    window.addEventListener("pagehide", flushOnLeave);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flushOnLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
      flushOnLeave();
    };
  }, [flushPendingDraft]);

  const inviteUrl = book ? `${window.location.origin}/b/${book.invite_token}` : "";

  const handleCopyInvite = async () => {
    if (!inviteUrl || !book) return;
    await navigator.clipboard.writeText(inviteUrl);
    void api.trackEvent("invite_shared", book.id, { source: "studio" });
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleOpenGuestPreview = async () => {
    if (!book) return;
    await flushPendingDraft({ silent: true });
    window.open(`/b/${book.invite_token}`, "_blank", "noopener,noreferrer");
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!book) return;
    await flushPendingDraft({ silent: true });
    setSaving(true);
    setError(null);
    setStatusNotice(null);
    try {
      const updated = await api.updateBook(book.id, {
        title,
        recipient_name: recipientName.trim(),
        occasion,
        theme_id: themeId,
        is_public_preview: isPublicPreview,
        cover_config: {
          ...book.cover_config,
          subtitle,
          dedication,
          cover_style: coverStyle,
          badge_text: badgeText,
          custom_occasion: occasion === "custom" ? customOccasion.trim() : "",
          compiled_by: compiledBy.trim(),
          milestone_date: milestoneDate.trim(),
          friend_prompt: friendPrompt.trim(),
          cover_photo_id: coverPhotoId || null,
        },
        editor_config: {
          font_id: fontId,
          decoration_id: decorationId,
          text_align: textAlign,
        },
      });
      setBook(updated);
      setStatusNotice("Your scrapbook look has been saved!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save scrapbook look");
    } finally {
      setSaving(false);
    }
  };

  const handleRegeneratePages = async () => {
    if (!book) return;
    if (Object.keys(dirtyRef.current).length > 0) {
      if (!window.confirm("Re-arranging pages resets custom page placements and unsaved draft edits. Continue?")) {
        return;
      }
      dirtyRef.current = {};
      setDirtyPatches({});
      clearBookDraft(book.id);
    }
    setSaving(true);
    try {
      const pages = await api.generatePages(book.id);
      setBook((prev) => (prev ? { ...prev, pages, page_count: pages.length } : prev));
      setCurrentPageIdx(0);
      setStatusNotice("Scrapbook pages refreshed!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh pages");
    } finally {
      setSaving(false);
    }
  };

  const handleMovePage = async (index: number, direction: -1 | 1) => {
    if (!book) return;
    const target = index + direction;
    if (index === 0 || target < 1 || target >= book.pages.length) return;
    await flushPendingDraft({ silent: true });
    const copy = [...book.pages];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    try {
      const reordered = await api.reorderPages(
        book.id,
        copy.map((p) => p.id)
      );
      setBook((prev) => (prev ? { ...prev, pages: reordered } : prev));
      setCurrentPageIdx(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reorder pages");
    }
  };

  const handleToggleHideContribution = async (contribId: string, currentlyHidden: boolean) => {
    try {
      await api.updateContribution(contribId, { is_hidden: !currentlyHidden });
      await loadBook();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update memory");
    }
  };

  const handleDeleteContribution = async (contribId: string) => {
    if (!window.confirm("Remove this memory permanently?")) return;
    try {
      await api.deleteContribution(contribId);
      await loadBook();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove memory");
    }
  };

  const handleStartPurchase = async (sku: SkuCode) => {
    if (!book) return;
    setError(null);
    setStatusNotice(null);
    setProcessingSku(sku);
    try {
      const order = await api.createOrder(book.id, sku);
      if (order.provider === "mock") {
        setPendingMockOrder(order);
        return;
      }
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay || !order.razorpay_key_id) {
        throw new Error("Could not load Razorpay checkout.");
      }
      const rzp = new window.Razorpay({
        key: order.razorpay_key_id,
        amount: order.amount_inr * 100,
        currency: order.currency,
        name: "Keepsake",
        description: `${book.title} — ${sku.replaceAll("_", " ")}`,
        order_id: order.provider_order_id,
        prefill: { name: user?.display_name, email: user?.email },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await api.verifyPayment({
              provider_order_id: response.razorpay_order_id,
              provider_payment_id: response.razorpay_payment_id,
              provider_signature: response.razorpay_signature,
            });
            setStatusNotice("Upgrade unlocked! You can now download your watermark-free PDF.");
            await loadBook();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Payment verification failed");
          }
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setProcessingSku(null);
    }
  };

  const handleConfirmMockOrder = async () => {
    if (!pendingMockOrder) return;
    setProcessingSku(pendingMockOrder.sku);
    setError(null);
    try {
      await api.verifyPayment({
        provider_order_id: pendingMockOrder.provider_order_id,
        provider_payment_id: `pay_mock_${Date.now()}`,
        provider_signature: "mock",
      });
      setPendingMockOrder(null);
      setStatusNotice("Upgrade unlocked! Watermark-free photos and exports are ready.");
      await loadBook();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment confirmation failed");
    } finally {
      setProcessingSku(null);
    }
  };

  const handleRequestPdf = async () => {
    if (!book) return;
    setRequestingPdf(true);
    setError(null);
    try {
      await flushPendingDraft({ silent: true });
      const job = await api.requestPdfExport(book.id);
      setPdfJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start PDF export");
    } finally {
      setRequestingPdf(false);
    }
  };

  const handleRequestPrintable = async () => {
    if (!book) return;
    setRequestingPrintable(true);
    setError(null);
    try {
      await flushPendingDraft({ silent: true });
      const job = await api.requestPrintableExport(book.id);
      setPrintableJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start printable bundle");
    } finally {
      setRequestingPrintable(false);
    }
  };

  const handleDownloadPdf = async (job: PdfJobOut) => {
    if (!job.download_url || !book) return;
    setError(null);
    try {
      const slug = book.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "keepsake";
      const suffix = job.job_type === "printable_bundle" ? "-printables" : "";
      await api.downloadPdfBlob(job.download_url, `${slug}${suffix}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to download PDF");
    }
  };

  const handleStudioFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const next = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      caption: "",
    }));
    setMemPhotos((prev) => [...prev, ...next].slice(0, 8));
  };

  const handleCreateStudioMemory = async (e: FormEvent) => {
    e.preventDefault();
    if (!book || !user) return;
    setSubmittingMemory(true);
    setError(null);
    try {
      const created = await api.createContribution(book.invite_token, {
        author_name: user.display_name,
        relationship_label: "Creator",
        kind: memKind,
        title: memTitle.trim() || undefined,
        body: memBody.trim() || (memPhotos.length > 0 ? "Shared scrapbook photos." : ""),
        memory_when_where: memWhenWhere.trim() || undefined,
        song_memory: memSong.trim() || undefined,
        sticker_icon: memSticker,
      });
      for (const item of memPhotos) {
        await api.uploadPhoto(created.id, item.file, item.caption.trim() || undefined);
      }
      memPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setMemPhotos([]);
      setMemTitle("");
      setMemBody("");
      setMemWhenWhere("");
      setMemSong("");
      setMemSticker("heart");
      setShowAddMemory(false);
      setStatusNotice("Photos & memory added to your scrapbook!");
      await loadBook();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add photos and memory");
    } finally {
      setSubmittingMemory(false);
    }
  };

  const toggleCollagePhoto = (photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : prev.length < 8 ? [...prev, photoId] : prev
    );
  };

  const handleCreateCollagePage = async (e: FormEvent) => {
    e.preventDefault();
    if (!book || selectedPhotoIds.length === 0) return;
    setCreatingCollage(true);
    setError(null);
    try {
      await flushPendingDraft({ silent: true });
      const createdPage = await api.createCollagePage(book.id, {
        title: collageTitle.trim() || undefined,
        caption: collageCaption.trim(),
        layout_type: collageLayout,
        photo_ids: selectedPhotoIds,
        frame_style: collageFrame,
        photo_layout: collageLayout === "freestyle" ? buildDefaultFreestyleLayout(selectedPhotoIds) : undefined,
      });
      setBook((prev) => (prev ? { ...prev, pages: [...prev.pages, createdPage], page_count: prev.pages.length + 1 } : prev));
      setCurrentPageIdx(book.pages.length);
      setShowCollageBuilder(false);
      setCollageTitle("");
      setCollageCaption("");
      setSelectedPhotoIds([]);
      setTab("scrapbook");
      setStatusNotice("New photo collage page added!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create collage page");
    } finally {
      setCreatingCollage(false);
    }
  };

  /** Stage any canvas edit locally + in localStorage with ZERO immediate API call. */
  const handlePatchPage = async (pageId: string, patch: PagePatchPayload, notice?: string) => {
    if (!book) return;
    setError(null);
    const photoMap = new Map(book.contributions.flatMap((c) => c.photos.map((p) => [p.id, p] as const)));

    setBook((prev) => {
      if (!prev) return prev;
      let nextTitle = prev.title;
      let nextRecipient = prev.recipient_name;
      let nextCoverCfg = prev.cover_config;
      const nextPages = prev.pages.map((p) => {
        if (p.id !== pageId) return p;
        const updated = applyPatchToPage(p, patch, photoMap);
        if (patch.cover_edits && updated.layout_type === "cover") {
          nextTitle = updated.payload.title || prev.title;
          nextRecipient = updated.payload.recipient_name ?? prev.recipient_name;
          nextCoverCfg = updated.payload.cover_config ?? prev.cover_config;
        }
        return updated;
      });
      return {
        ...prev,
        title: nextTitle,
        recipient_name: nextRecipient,
        cover_config: nextCoverCfg,
        pages: nextPages,
      };
    });

    if (patch.cover_edits) {
      const ce = patch.cover_edits;
      if (ce.title !== undefined && ce.title !== null && ce.title.trim()) setTitle(ce.title.trim());
      if (ce.recipient_name !== undefined && ce.recipient_name !== null) setRecipientName(ce.recipient_name.trim());
      if (ce.subtitle !== undefined && ce.subtitle !== null) setSubtitle(ce.subtitle);
      if (ce.dedication !== undefined && ce.dedication !== null) setDedication(ce.dedication);
      if (ce.compiled_by !== undefined && ce.compiled_by !== null) setCompiledBy(ce.compiled_by);
      if (ce.milestone_date !== undefined && ce.milestone_date !== null) setMilestoneDate(ce.milestone_date);
      if (ce.cover_photo_id !== undefined) setCoverPhotoId(ce.cover_photo_id ?? "");
    }

    const nextDirty: DirtyPagePatches = {
      ...dirtyRef.current,
      [pageId]: mergePagePatches(dirtyRef.current[pageId], patch),
    };
    dirtyRef.current = nextDirty;
    setDirtyPatches(nextDirty);
    saveBookDraft(book.id, nextDirty);

    if (notice) setStatusNotice(notice);
  };

  const handleOptimisticStickers = (pageId: string, stickers: PageSticker[]) => {
    setBook((prev) =>
      prev
        ? {
            ...prev,
            pages: prev.pages.map((p) => (p.id === pageId ? { ...p, payload: { ...p.payload, stickers } } : p)),
          }
        : prev
    );
  };

  const handleOptimisticTextBoxes = (pageId: string, textBoxes: PageTextBox[]) => {
    setBook((prev) =>
      prev
        ? {
            ...prev,
            pages: prev.pages.map((p) =>
              p.id === pageId ? { ...p, payload: { ...p.payload, text_boxes: textBoxes } } : p
            ),
          }
        : prev
    );
  };

  const handleOptimisticPhotoLayout = (pageId: string, photoLayout: Record<string, FreestylePhotoPlacement>) => {
    setBook((prev) =>
      prev
        ? {
            ...prev,
            pages: prev.pages.map((p) =>
              p.id === pageId ? { ...p, payload: { ...p.payload, photo_layout: photoLayout } } : p
            ),
          }
        : prev
    );
  };

  const handleDeletePage = async (pageId: string) => {
    if (!book) return;
    const target = book.pages.find((p) => p.id === pageId);
    if (!target || target.layout_type === "cover") return;
    if (
      !window.confirm(
        "Delete this page from your scrapbook? Your uploaded photos and memories stay safe so you can re-use them in collages or Auto-arrange."
      )
    ) {
      return;
    }
    setError(null);
    try {
      const nextDirty = { ...dirtyRef.current };
      delete nextDirty[pageId];
      dirtyRef.current = nextDirty;
      setDirtyPatches(nextDirty);
      saveBookDraft(book.id, nextDirty);

      const remaining = await api.deletePage(book.id, pageId);
      setBook((prev) => (prev ? { ...prev, pages: remaining, page_count: remaining.length } : prev));
      setCurrentPageIdx((idx) => Math.max(0, Math.min(idx, remaining.length - 1)));
      setStatusNotice("Page removed from your scrapbook.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete page");
    }
  };

  const handleApplyBookPreset = async (preset: ScrapbookDesignPreset) => {
    if (!book) return;
    await flushPendingDraft({ silent: true });
    setSaving(true);
    setError(null);
    try {
      const targetTheme =
        preset.theme_id && !themes.find((t) => t.id === preset.theme_id)?.is_premium
          ? preset.theme_id
          : themeId;
      const updated = await api.updateBook(book.id, {
        occasion: preset.occasion,
        theme_id: targetTheme,
        cover_config: {
          ...book.cover_config,
          preset_id: preset.id,
          paper_texture: preset.paper_texture,
          paper_tint: preset.paper_tint,
          frame_style: preset.frame_style,
          accent_color: preset.accent_color,
          tape_colors: preset.tape_colors,
        },
      });
      setBook(updated);
      setOccasion(updated.occasion);
      setThemeId(updated.theme_id);
      setStatusNotice(`Applied "${preset.name}" scrapbook design!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply design");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || !user) return null;

  const caps = book?.capabilities;
  const activeSkus = new Set(entitlements?.active_skus || []);
  const allBookPhotos = book ? book.contributions.flatMap((c) => c.photos.map((p) => ({ ...p, author: c.author_name }))) : [];
  const dirtyCount = Object.keys(dirtyPatches).length;

  return (
    <AppShell wide={tab === "scrapbook"}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 12,
        }}
      >
        <Link
          to="/dashboard"
          style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 600, color: "var(--muted)" }}
        >
          <ArrowLeft size={15} /> Back to my memory books
        </Link>

        {book && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div className="tabs-bar" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`tab-btn ${tab === "scrapbook" ? "active" : ""}`}
                onClick={() => setTab("scrapbook")}
              >
                Canvas Editor ({book.pages.length} pages)
              </button>
              <button
                type="button"
                className={`tab-btn ${tab === "memories" ? "active" : ""}`}
                onClick={() => setTab("memories")}
              >
                Friends' Memories ({book.contributions.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${tab === "style_export" ? "active" : ""}`}
                onClick={() => setTab("style_export")}
              >
                Look & Download PDF
              </button>
            </div>
          </div>
        )}
      </div>

      {loading && <p style={{ color: "var(--muted)" }}>Opening your scrapbook...</p>}
      {error && (
        <div className="alert-error" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}
      {statusNotice && (
        <div className="alert-info" style={{ marginBottom: 12 }}>
          {statusNotice}
        </div>
      )}

      {book && (
        <>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 14,
              paddingBottom: 12,
              borderBottom: "1.5px solid var(--rule)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 className="app-h1" style={{ fontSize: 24 }}>{book.title}</h1>
              <span className="badge">
                {book.occasion === "custom" && book.cover_config?.custom_occasion
                  ? book.cover_config.custom_occasion
                  : book.occasion.replace("_", " ")}
              </span>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>
                {book.recipient_name ? `For ${book.recipient_name} · ` : ""}
                {book.contribution_count} memories · {book.photo_count} photos
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              {dirtyCount > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ height: 38 }}
                  disabled={savingDraft}
                  onClick={() => void flushPendingDraft()}
                >
                  <Save size={15} /> {savingDraft ? "Saving..." : `Save changes (${dirtyCount})`}
                </button>
              )}
              <button type="button" className="btn btn-accent" style={{ height: 38 }} onClick={() => setShowAddMemory(true)}>
                <Plus size={15} /> Add photos & memory
              </button>
              <button type="button" className="btn btn-secondary" style={{ height: 38 }} onClick={handleCopyInvite}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Link copied!" : "Copy invite link"}
              </button>
              <button type="button" className="btn btn-ghost" style={{ height: 38 }} onClick={() => void handleOpenGuestPreview()}>
                <ExternalLink size={14} /> View as guest
              </button>
            </div>
          </div>

          {/* TAB 1: FULL-WIDTH CANVA WEB WORKSPACE */}
          {tab === "scrapbook" && (
            <CanvaStudioWorkspace
              book={book}
              presets={presets}
              allBookPhotos={allBookPhotos}
              currentPageIdx={currentPageIdx}
              saving={saving}
              dirtyCount={dirtyCount}
              savingDraft={savingDraft}
              onSaveDraft={async () => {
                await flushPendingDraft();
              }}
              onDiscardDraft={handleDiscardDraft}
              onSelectPageIdx={setCurrentPageIdx}
              onMovePage={handleMovePage}
              onDeletePage={handleDeletePage}
              onRegeneratePages={handleRegeneratePages}
              onOpenAddMemory={() => setShowAddMemory(true)}
              onOpenCollageBuilder={() => setShowCollageBuilder(true)}
              onApplyPreset={handleApplyBookPreset}
              onPatchPage={handlePatchPage}
              onOptimisticStickers={handleOptimisticStickers}
              onOptimisticTextBoxes={handleOptimisticTextBoxes}
              onOptimisticPhotoLayout={handleOptimisticPhotoLayout}
            />
          )}

          {/* TAB 2: MEMORIES */}
          {tab === "memories" && (
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Collected photos & notes</h2>
                <button type="button" className="btn btn-accent" onClick={() => setShowAddMemory(true)}>
                  <Plus size={15} /> Add photos & memory
                </button>
              </div>
              {book.contributions.length === 0 ? (
                <div className="alert-info">
                  No memories yet! Click <strong>Add photos & memory</strong> or share your invite link with friends.
                </div>
              ) : (
                <div className="book-list">
                  {book.contributions.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: 16,
                        border: "1.5px solid var(--border)",
                        borderRadius: 16,
                        background: c.is_hidden ? "var(--surface)" : "var(--bg)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong>{c.author_name}</strong>
                          {c.relationship_label && <span className="badge">{c.relationship_label}</span>}
                          {c.is_hidden && <span className="badge badge-warn">Hidden from book</span>}
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ height: 34 }}
                            onClick={() => handleToggleHideContribution(c.id, c.is_hidden)}
                          >
                            {c.is_hidden ? <Eye size={14} /> : <EyeOff size={14} />}
                            {c.is_hidden ? "Show" : "Hide"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ height: 34 }}
                            onClick={() => handleDeleteContribution(c.id)}
                          >
                            <Trash2 size={14} /> Remove
                          </button>
                        </div>
                      </div>
                      {c.title && <div style={{ fontWeight: 700 }}>{c.title}</div>}
                      <p style={{ margin: 0, whiteSpace: "pre-line" }}>{c.body}</p>
                      {c.photos.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                          {c.photos.map((p) => (
                            <img
                              key={p.id}
                              src={p.url}
                              alt={p.caption || "Uploaded memory"}
                              style={{ width: 120, height: 90, objectFit: "cover", borderRadius: 10, border: "1.5px solid var(--border)" }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: LOOK & DOWNLOAD PDF */}
          {tab === "style_export" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              {/* Simple Look Editor */}
              <form className="panel" onSubmit={handleSaveSettings}>
                <div className="panel-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Sparkles size={18} color="#d4474b" />
                    <h2 className="panel-title">Book look & cover note</h2>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                    <label className="field">
                      <span className="field-label">Book title</span>
                      <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} />
                    </label>

                    <label className="field">
                      <span className="field-label">Recipient name (optional)</span>
                      <input
                        className="input"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Leave blank if none"
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">Occasion</span>
                      <select
                        className="select"
                        value={occasion}
                        onChange={(e) => setOccasion(e.target.value as OccasionType)}
                      >
                        {occasions.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {occasion === "custom" && (
                    <label className="field" style={{ maxWidth: 380 }}>
                      <span className="field-label">Custom occasion name</span>
                      <input
                        className="input"
                        value={customOccasion}
                        onChange={(e) => setCustomOccasion(e.target.value)}
                        placeholder="e.g., Baby Shower, Retirement"
                      />
                    </label>
                  )}

                  <div className="field">
                    <span className="field-label">Predefined scrapbook designs (one-click apply)</span>
                    <div className="preset-grid">
                      {presets.map((preset) => {
                        const active = book.cover_config?.preset_id === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            className={`preset-card ${active ? "active" : ""}`}
                            onClick={() => void handleApplyBookPreset(preset)}
                          >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                              <strong style={{ fontSize: 13 }}>{preset.name}</strong>
                              <span style={{ fontSize: 11, color: preset.accent_color, fontWeight: 700 }}>
                                {preset.occasion.replace("_", " ")}
                              </span>
                            </div>
                            <span style={{ fontSize: 11, color: "var(--muted)" }}>{preset.tagline}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="field">
                    <span className="field-label">Paper color theme</span>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      {themes.map((t) => {
                        const locked = t.is_premium && !caps?.premium_themes;
                        const active = themeId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={locked}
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
                              cursor: locked ? "not-allowed" : "pointer",
                              opacity: locked ? 0.55 : 1,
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
                            {t.name} {locked ? "(₹49)" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                    <label className="field">
                      <span className="field-label">Font style</span>
                      <select
                        className="select"
                        value={fontId}
                        onChange={(e) => setFontId(e.target.value as "albert" | "imbue-serif" | "typewriter")}
                      >
                        {fonts.map((f) => (
                          <option key={f.id} value={f.id} disabled={f.is_premium && !caps?.premium_themes}>
                            {f.name} {f.is_premium && !caps?.premium_themes ? "(Locked)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      <span className="field-label">Photo borders</span>
                      <select
                        className="select"
                        value={decorationId}
                        onChange={(e) =>
                          setDecorationId(e.target.value as "none" | "corner-mounts" | "tape-strip" | "double-rule")
                        }
                      >
                        {decorations.map((d) => (
                          <option key={d.id} value={d.id} disabled={d.is_premium && !caps?.decoration_pack}>
                            {d.name} {d.is_premium && !caps?.decoration_pack ? "(Locked ₹29)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      <span className="field-label">Cover border</span>
                      <select
                        className="select"
                        value={coverStyle}
                        onChange={(e) => setCoverStyle(e.target.value as "standard" | "framed" | "ribbon")}
                      >
                        {coverStyles.map((cs) => (
                          <option key={cs.id} value={cs.id} disabled={cs.is_premium && !caps?.custom_cover}>
                            {cs.name} {cs.is_premium && !caps?.custom_cover ? "(Locked ₹39)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                    <label className="field">
                      <span className="field-label">Cover subtitle (optional)</span>
                      <input
                        className="input"
                        value={subtitle}
                        onChange={(e) => setSubtitle(e.target.value)}
                        placeholder="e.g., Batch of 2026"
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">Compiled by / From (optional)</span>
                      <input
                        className="input"
                        value={compiledBy}
                        onChange={(e) => setCompiledBy(e.target.value)}
                        placeholder="e.g., Everyone in Block B"
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">Date or year (optional)</span>
                      <input
                        className="input"
                        value={milestoneDate}
                        onChange={(e) => setMilestoneDate(e.target.value)}
                        placeholder="e.g., Dec 2026"
                      />
                    </label>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                    <label className="field">
                      <span className="field-label">Cover dedication</span>
                      <input
                        className="input"
                        value={dedication}
                        onChange={(e) => setDedication(e.target.value)}
                        placeholder="A warm note on page 1"
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">Prompt shown to friends (optional)</span>
                      <input
                        className="input"
                        value={friendPrompt}
                        onChange={(e) => setFriendPrompt(e.target.value)}
                        placeholder={OCCASION_PROFILES[occasion]?.default_prompt}
                      />
                    </label>

                    {allBookPhotos.length > 0 && (
                      <label className="field">
                        <span className="field-label">Cover photo polaroid (optional)</span>
                        <select className="select" value={coverPhotoId} onChange={(e) => setCoverPhotoId(e.target.value)}>
                          <option value="">Use animated occasion artwork</option>
                          {allBookPhotos.map((p, i) => (
                            <option key={p.id} value={p.id}>
                              Photo #{i + 1} by {p.author}{p.caption ? ` (${p.caption})` : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={isPublicPreview}
                        onChange={(e) => setIsPublicPreview(e.target.checked)}
                      />
                      Anyone with the link can read this book without logging in
                    </label>

                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      {saving ? "Saving..." : "Save book look"}
                    </button>
                  </div>
                </div>
              </form>

              {/* PDF & Printable Downloads */}
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Download keepsake PDF</h2>
                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--muted)" }}>
                      Get watermark-free photos and a print-ready PDF copy of your finished book.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {caps?.pdf_export ? (
                      <button type="button" className="btn btn-accent" onClick={handleRequestPdf} disabled={requestingPdf}>
                        <FileText size={15} /> {requestingPdf ? "Preparing PDF..." : "Create Book PDF"}
                      </button>
                    ) : (
                      <span className="badge badge-warn">
                        <Lock size={13} /> Upgrade to download PDF
                      </span>
                    )}
                    {caps?.printable_bundle && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={handleRequestPrintable}
                        disabled={requestingPrintable}
                      >
                        <FileText size={15} /> {requestingPrintable ? "Preparing..." : "Create Printable Cards"}
                      </button>
                    )}
                  </div>
                </div>

                {[...pdfJobs, ...printableJobs].length > 0 && (
                  <div className="book-list" style={{ marginBottom: 18 }}>
                    {[...pdfJobs, ...printableJobs].map((job) => (
                      <div key={job.id} className="book-row">
                        <div>
                          <strong>{job.job_type === "printable_bundle" ? "Printable Poster & Cards" : "Full Book PDF"}</strong>
                          <div style={{ fontSize: 13, color: "var(--muted)" }}>
                            Status: {job.status}
                            {job.page_count ? ` · ${job.page_count} pages` : ""}
                            {job.file_size_bytes ? ` · ${(job.file_size_bytes / 1024).toFixed(0)} KB` : ""}
                          </div>
                        </div>
                        <div />
                        <div />
                        <div>
                          {job.status === "completed" && job.download_url ? (
                            <button type="button" className="btn btn-primary" onClick={() => handleDownloadPdf(job)}>
                              <Download size={15} /> Download
                            </button>
                          ) : (
                            <span style={{ fontSize: 13, color: "var(--muted)" }}>
                              {job.status === "failed" ? job.error_message || "Failed" : "Creating PDF..."}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="sku-grid">
                  {skus.map((item) => {
                    const owned = activeSkus.has(item.sku) || activeSkus.has("complete_bundle");
                    return (
                      <div key={item.sku} className="sku-card">
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                            <strong style={{ fontSize: 15 }}>{item.name}</strong>
                            <span style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>
                              ₹{item.price_inr}
                            </span>
                          </div>
                          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--muted)" }}>{item.description}</p>
                        </div>

                        {owned ? (
                          <span className="badge badge-accent">Unlocked</span>
                        ) : (
                          <button
                            type="button"
                            className={item.sku === "complete_bundle" || item.sku === "watermark_pdf" ? "btn btn-accent" : "btn btn-secondary"}
                            disabled={processingSku === item.sku}
                            onClick={() => handleStartPurchase(item.sku)}
                          >
                            {processingSku === item.sku ? "Opening checkout..." : `Unlock for ₹${item.price_inr}`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add Photos & Memory Modal */}
      {showAddMemory && book && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add photos and memory">
          <form className="modal-card" style={{ maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }} onSubmit={handleCreateStudioMemory}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 20, fontFamily: "var(--font-display)" }}>Add photos & memory</h2>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ height: 32, padding: "0 10px" }}
                onClick={() => setShowAddMemory(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label className="field">
                <span className="field-label">Kind of memory</span>
                <select className="select" value={memKind} onChange={(e) => setMemKind(e.target.value as ContributionKind)}>
                  <option value="photo_memory">Photo & memory</option>
                  <option value="story">Funny story / incident</option>
                  <option value="letter">Personal letter</option>
                </select>
              </label>

              <label className="field">
                <span className="field-label">Title (optional)</span>
                <input
                  className="input"
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="e.g., Goa Beach Sunset"
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">Your note or caption</span>
              <textarea
                className="textarea"
                style={{ minHeight: 86 }}
                required={memPhotos.length === 0}
                value={memBody}
                onChange={(e) => setMemBody(e.target.value)}
                placeholder={book.cover_config?.friend_prompt || OCCASION_PROFILES[book.occasion]?.default_prompt}
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: 10 }}>
              <label className="field">
                <span className="field-label">When / Where (optional)</span>
                <input
                  className="input"
                  value={memWhenWhere}
                  onChange={(e) => setMemWhenWhere(e.target.value)}
                  placeholder="e.g., Goa · Dec 2024"
                />
              </label>

              <label className="field">
                <span className="field-label">Song memory (optional)</span>
                <input
                  className="input"
                  value={memSong}
                  onChange={(e) => setMemSong(e.target.value)}
                  placeholder="e.g., Yellow · Coldplay"
                />
              </label>

              <label className="field">
                <span className="field-label">Sticker charm</span>
                <select className="select" value={memSticker} onChange={(e) => setMemSticker(e.target.value)}>
                  {STICKER_OPTIONS.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
                <Upload size={15} /> Pick photos (up to 8)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleStudioFiles}
                  style={{ display: "none" }}
                />
              </label>

              {memPhotos.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10, marginTop: 12 }}>
                  {memPhotos.map((item, idx) => (
                    <div key={item.previewUrl} style={{ border: "1.5px solid var(--border)", borderRadius: 12, padding: 6, background: "var(--bg)" }}>
                      <img src={item.previewUrl} alt="Selected" style={{ width: "100%", height: 92, objectFit: "cover", borderRadius: 8 }} />
                      <input
                        className="input"
                        style={{ marginTop: 6, padding: "5px 8px", fontSize: 12 }}
                        placeholder="Caption"
                        value={item.caption}
                        onChange={(e) =>
                          setMemPhotos((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, caption: e.target.value } : p))
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAddMemory(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-accent" disabled={submittingMemory}>
                {submittingMemory ? "Adding to scrapbook..." : "Add to scrapbook"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Make Collage Modal */}
      {showCollageBuilder && book && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Make a photo collage page">
          <form className="modal-card" style={{ maxWidth: 640, maxHeight: "90vh", overflowY: "auto" }} onSubmit={handleCreateCollagePage}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 20, fontFamily: "var(--font-display)" }}>Make a photo collage page</h2>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ height: 32, padding: "0 10px" }}
                onClick={() => setShowCollageBuilder(false)}
              >
                <X size={16} />
              </button>
            </div>

            <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
              Tap 1 to 8 photos from your scrapbook to build a magazine collage or a freestyle drag-and-drop spread.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 8 }}>
              {allBookPhotos.map((p) => {
                const picked = selectedPhotoIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleCollagePhoto(p.id)}
                    style={{
                      padding: 4,
                      borderRadius: 12,
                      border: picked ? "2px solid var(--accent)" : "1.5px solid var(--border)",
                      background: picked ? "#fde2e2" : "var(--bg)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <img src={p.url} alt={p.caption || "Photo"} style={{ width: "100%", height: 80, objectFit: "cover", borderRadius: 8 }} />
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {picked ? "Picked · " : ""}{p.author}
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
              <label className="field">
                <span className="field-label">Collage design</span>
                <select
                  className="select"
                  value={collageLayout}
                  onChange={(e) => setCollageLayout(e.target.value as Exclude<CollageLayoutType, "hero_photo_note">)}
                >
                  {COLLAGE_LAYOUT_OPTIONS.map((cl) => (
                    <option key={cl.id} value={cl.id}>
                      {cl.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field-label">Photo frame</span>
                <select
                  className="select"
                  value={collageFrame}
                  onChange={(e) => setCollageFrame(e.target.value as FrameStyle)}
                >
                  {FRAME_OPTIONS.map((fr) => (
                    <option key={fr.id} value={fr.id}>
                      {fr.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field-label">Collage title (optional)</span>
                <input
                  className="input"
                  value={collageTitle}
                  onChange={(e) => setCollageTitle(e.target.value)}
                  placeholder="e.g., Best Road Trip Moments"
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">Caption (optional)</span>
              <input
                className="input"
                value={collageCaption}
                onChange={(e) => setCollageCaption(e.target.value)}
                placeholder="A note beneath the photos"
              />
            </label>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowCollageBuilder(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-accent" disabled={creatingCollage || selectedPhotoIds.length === 0}>
                {creatingCollage ? "Creating collage..." : `Create collage (${selectedPhotoIds.length})`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mock Test Checkout Modal */}
      {pendingMockOrder && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Test checkout">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 18, fontFamily: "var(--font-display)" }}>Test Checkout</h2>
              <span className="badge badge-warn">Dev mode</span>
            </div>
            <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
              Order <strong>{pendingMockOrder.provider_order_id}</strong> for{" "}
              <strong>{pendingMockOrder.sku.replaceAll("_", " ")}</strong> (₹{pendingMockOrder.amount_inr}).
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setPendingMockOrder(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-accent"
                disabled={processingSku !== null}
                onClick={handleConfirmMockOrder}
              >
                {processingSku ? "Unlocking..." : `Simulate payment (₹${pendingMockOrder.amount_inr})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
