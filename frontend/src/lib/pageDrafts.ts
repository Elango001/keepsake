import type { BookDetail, BookPage, PagePatchPayload } from "./api";

const DRAFT_KEY_PREFIX = "keepsake_canvas_draft_";

export type DirtyPagePatches = Record<string, PagePatchPayload>;

export interface BookCanvasDraft {
  bookId: string;
  updatedAt: number;
  dirtyPatches: DirtyPagePatches;
}

export function loadBookDraft(bookId: string): BookCanvasDraft | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_KEY_PREFIX}${bookId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookCanvasDraft;
    if (!parsed || typeof parsed !== "object" || !parsed.dirtyPatches) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBookDraft(bookId: string, dirtyPatches: DirtyPagePatches): void {
  try {
    if (Object.keys(dirtyPatches).length === 0) {
      localStorage.removeItem(`${DRAFT_KEY_PREFIX}${bookId}`);
      return;
    }
    const payload: BookCanvasDraft = {
      bookId,
      updatedAt: Date.now(),
      dirtyPatches,
    };
    localStorage.setItem(`${DRAFT_KEY_PREFIX}${bookId}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota failures cleanly
  }
}

export function clearBookDraft(bookId: string): void {
  try {
    localStorage.removeItem(`${DRAFT_KEY_PREFIX}${bookId}`);
  } catch {
    // ignore
  }
}

/** Merge an incremental patch into an existing accumulated patch for the same page. */
export function mergePagePatches(prev: PagePatchPayload | undefined, next: PagePatchPayload): PagePatchPayload {
  if (!prev) return next;
  const merged: PagePatchPayload = { ...prev, ...next };
  if (prev.cover_edits || next.cover_edits) {
    merged.cover_edits = { ...(prev.cover_edits ?? {}), ...(next.cover_edits ?? {}) };
  }
  if (prev.items_edits || next.items_edits) {
    const byId = new Map<string, NonNullable<PagePatchPayload["items_edits"]>[number]>();
    for (const item of prev.items_edits ?? []) {
      byId.set(item.contribution_id, item);
    }
    for (const item of next.items_edits ?? []) {
      const existing = byId.get(item.contribution_id);
      byId.set(
        item.contribution_id,
        existing
          ? {
              ...existing,
              ...item,
              photo_angles: item.photo_angles ? { ...(existing.photo_angles ?? {}), ...item.photo_angles } : existing.photo_angles,
              photo_captions: item.photo_captions ? { ...(existing.photo_captions ?? {}), ...item.photo_captions } : existing.photo_captions,
            }
          : item
      );
    }
    merged.items_edits = Array.from(byId.values());
  }
  return merged;
}

/** Apply a PagePatchPayload optimistically onto a BookPage in memory. */
export function applyPatchToPage(
  page: BookPage,
  patch: PagePatchPayload,
  photoLookup?: Map<string, { id: string; url: string; caption: string | null; width: number; height: number; watermarked: boolean; sort_order: number }>
): BookPage {
  const nextLayout = patch.layout_type ?? page.layout_type;
  const nextPayload = { ...page.payload };

  if (patch.frame_style !== undefined) nextPayload.frame_style = patch.frame_style;
  if (patch.paper_texture !== undefined) nextPayload.paper_texture = patch.paper_texture;
  if (patch.paper_tint !== undefined) nextPayload.paper_tint = patch.paper_tint;
  if (patch.heading_font !== undefined) nextPayload.heading_font = patch.heading_font;
  if (patch.text_align !== undefined) nextPayload.text_align = patch.text_align;
  if (patch.stickers !== undefined) nextPayload.stickers = patch.stickers;
  if (patch.text_boxes !== undefined) nextPayload.text_boxes = patch.text_boxes;
  if (patch.photo_layout !== undefined) nextPayload.photo_layout = patch.photo_layout;

  if (patch.items_edits && Array.isArray(nextPayload.items)) {
    const editsById = new Map(patch.items_edits.map((e) => [e.contribution_id, e]));
    nextPayload.items = nextPayload.items.map((it, idx) => {
      const edit = editsById.get(it.contribution_id) ?? (nextPayload.items?.length === 1 && idx === 0 ? patch.items_edits?.[0] : undefined);
      if (!edit) return it;
      const updatedPhotos =
        edit.photo_captions
          ? it.photos.map((p) => ({
              ...p,
              caption: edit.photo_captions && p.id in edit.photo_captions ? edit.photo_captions[p.id] : p.caption,
            }))
          : it.photos;
      return {
        ...it,
        title: edit.title !== undefined ? edit.title : it.title,
        body: edit.body !== undefined && edit.body !== null ? edit.body : it.body,
        author_name: edit.author_name !== undefined && edit.author_name !== null ? edit.author_name : it.author_name,
        relationship_label: edit.relationship_label !== undefined ? edit.relationship_label : it.relationship_label,
        memory_when_where: edit.memory_when_where !== undefined ? edit.memory_when_where : it.memory_when_where,
        song_memory: edit.song_memory !== undefined ? edit.song_memory : it.song_memory,
        sticker_icon: edit.sticker_icon !== undefined ? edit.sticker_icon : it.sticker_icon,
        photo_angles: edit.photo_angles !== undefined ? edit.photo_angles : it.photo_angles,
        photo_captions: edit.photo_captions !== undefined ? edit.photo_captions : it.photo_captions,
        photos: updatedPhotos,
      };
    });
  }

  if (patch.cover_edits && page.layout_type === "cover") {
    const ce = patch.cover_edits;
    if (ce.title !== undefined && ce.title !== null && ce.title.trim()) nextPayload.title = ce.title.trim();
    if (ce.recipient_name !== undefined && ce.recipient_name !== null) nextPayload.recipient_name = ce.recipient_name.trim();
    nextPayload.cover_config = {
      ...(nextPayload.cover_config ?? {}),
      ...(ce.subtitle !== undefined && ce.subtitle !== null ? { subtitle: ce.subtitle } : {}),
      ...(ce.dedication !== undefined && ce.dedication !== null ? { dedication: ce.dedication } : {}),
      ...(ce.compiled_by !== undefined && ce.compiled_by !== null ? { compiled_by: ce.compiled_by } : {}),
      ...(ce.milestone_date !== undefined && ce.milestone_date !== null ? { milestone_date: ce.milestone_date } : {}),
      ...(ce.cover_photo_id !== undefined ? { cover_photo_id: ce.cover_photo_id || null } : {}),
    };
    if (ce.cover_photo_id !== undefined) {
      if (!ce.cover_photo_id) {
        delete nextPayload.cover_photo;
      } else if (photoLookup?.has(ce.cover_photo_id)) {
        nextPayload.cover_photo = photoLookup.get(ce.cover_photo_id);
      }
    }
  }

  return {
    ...page,
    layout_type: nextLayout,
    payload: nextPayload,
  };
}

/** Hydrate freshly loaded server book with any matching unsaved localStorage patches. */
export function applyDraftToBook(detail: BookDetail): { book: BookDetail; dirtyPatches: DirtyPagePatches; restored: boolean } {
  const draft = loadBookDraft(detail.id);
  if (!draft) return { book: detail, dirtyPatches: {}, restored: false };

  const validIds = new Set(detail.pages.map((p) => p.id));
  const filteredPatches: DirtyPagePatches = {};
  for (const [pid, patch] of Object.entries(draft.dirtyPatches)) {
    if (validIds.has(pid)) {
      filteredPatches[pid] = patch;
    }
  }
  if (Object.keys(filteredPatches).length === 0) {
    clearBookDraft(detail.id);
    return { book: detail, dirtyPatches: {}, restored: false };
  }

  const photoLookup = new Map(detail.contributions.flatMap((c) => c.photos.map((p) => [p.id, p] as const)));
  let nextBook = { ...detail };
  const nextPages = detail.pages.map((pg) => {
    const patch = filteredPatches[pg.id];
    if (!patch) return pg;
    const updated = applyPatchToPage(pg, patch, photoLookup);
    if (updated.layout_type === "cover") {
      nextBook = {
        ...nextBook,
        title: updated.payload.title || nextBook.title,
        recipient_name: updated.payload.recipient_name ?? nextBook.recipient_name,
        cover_config: updated.payload.cover_config ?? nextBook.cover_config,
      };
    }
    return updated;
  });

  return {
    book: { ...nextBook, pages: nextPages },
    dirtyPatches: filteredPatches,
    restored: true,
  };
}
