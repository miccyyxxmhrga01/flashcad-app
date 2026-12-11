import { clearSyncedLocalData, db, getMeta, setMeta } from "@/lib/db/dexie";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  Deck,
  Flashcard,
  ReviewLog,
  SourceDocument,
} from "@/types/flippyy";

const STORAGE_BUCKET = "flippyy-sources";
const PAGE_SIZE = 1000;
const SAFE_STORAGE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

const ALLOWED_STORAGE_UPLOAD_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "image/heif",
]);

interface DbDeckRow {
  id: string;
  user_id?: string;
  title: string;
  description: string;
  lens: Deck["lens"];
  gradient: Deck["gradient"];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbSourceRow {
  id: string;
  user_id?: string;
  deck_id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  kind: SourceDocument["kind"];
  storage_path: string | null;
  keep_offline: boolean;
  outline: SourceDocument["outline"] | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbCardRow {
  id: string;
  user_id?: string;
  deck_id: string;
  source_id: string | null;
  card_type: Flashcard["cardType"];
  status: Flashcard["status"];
  front: string;
  back: string;
  cloze_text: string | null;
  hint: string | null;
  source_ref: string | null;
  tags: string[];
  occlusion_image_id: string | null;
  occlusion_boxes: Flashcard["occlusionBoxes"] | null;
  active_occlusion_box_id: string | null;
  fsrs: Flashcard["fsrs"];
  due: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbReviewLogRow {
  id: string;
  user_id?: string;
  card_id: string;
  deck_id: string;
  rating: number;
  state: number;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  last_elapsed_days: number;
  scheduled_days: number;
  reviewed_at: string;
}

export interface SyncRunResult {
  status:
    | "synced"
    | "skipped_unconfigured"
    | "skipped_signed_out"
    | "skipped_offline";
  pushed: number;
  pulled: number;
  syncedAt: string | null;
}

function getCursorKey(userId: string): string {
  return `last_synced_at:${userId}`;
}

function isSafeStorageId(id: string): boolean {
  return SAFE_STORAGE_ID_REGEX.test(id);
}

function mimeToExt(mime: string): string {
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("heic")) return "heic";
  return "jpg";
}

async function fetchPaginatedUpdates<T>(
  queryBuilder: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const results: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await queryBuilder(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    results.push(...page);
    if (page.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }
  return results;
}

export async function syncWithCloud(): Promise<SyncRunResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { status: "skipped_offline", pushed: 0, pulled: 0, syncedAt: null };
  }
  if (!isSupabaseConfigured()) {
    return { status: "skipped_unconfigured", pushed: 0, pulled: 0, syncedAt: null };
  }
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { status: "skipped_unconfigured", pushed: 0, pulled: 0, syncedAt: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "skipped_signed_out", pushed: 0, pulled: 0, syncedAt: null };
  }

  // Prevent cross-account local contamination on shared devices
  const previousUserId = await getMeta("active_user_id");
  if (previousUserId && previousUserId !== user.id) {
    await clearSyncedLocalData();
  }
  await setMeta("active_user_id", user.id);

  let pushed = 0;
  let pulled = 0;

  // 1. PULL REMOTE UPDATES FIRST (LWW merge before pushing)
  const cursorKey = getCursorKey(user.id);
  const lastSyncedAt = await getMeta(cursorKey);
  const since = lastSyncedAt ?? "1970-01-01T00:00:00.000Z";

  const [remoteDecks, remoteSources, remoteCards, remoteLogs] =
    await Promise.all([
      fetchPaginatedUpdates<DbDeckRow>((from, to) =>
        supabase
          .from("decks")
          .select("*")
          .eq("user_id", user.id)
          .gt("updated_at", since)
          .order("updated_at", { ascending: true })
          .range(from, to)
      ),
      fetchPaginatedUpdates<DbSourceRow>((from, to) =>
        supabase
          .from("sources")
          .select("*")
          .eq("user_id", user.id)
          .gt("updated_at", since)
          .order("updated_at", { ascending: true })
          .range(from, to)
      ),
      fetchPaginatedUpdates<DbCardRow>((from, to) =>
        supabase
          .from("cards")
          .select("*")
          .eq("user_id", user.id)
          .gt("updated_at", since)
          .order("updated_at", { ascending: true })
          .range(from, to)
      ),
      fetchPaginatedUpdates<DbReviewLogRow>((from, to) =>
        supabase
          .from("review_logs")
          .select("*")
          .eq("user_id", user.id)
          .gt("reviewed_at", since)
          .order("reviewed_at", { ascending: true })
          .range(from, to)
      ),
    ]);

  let maxRemoteTs = since;
  const trackRemoteTs = (ts?: string | null) => {
    if (ts && ts > maxRemoteTs) maxRemoteTs = ts;
  };

  for (const r of remoteDecks) {
    trackRemoteTs(r.updated_at);
    const local = await db.decks.get(r.id);
    if (!local || new Date(r.updated_at) > new Date(local.updatedAt)) {
      await db.decks.put({
        id: r.id,
        title: r.title,
        description: r.description,
        lens: r.lens,
        gradient: r.gradient,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
        dirty: false,
      });
      pulled += 1;
    }
  }

  for (const r of remoteSources) {
    trackRemoteTs(r.updated_at);
    const local = await db.sources.get(r.id);
    const safeStoragePath =
      r.storage_path && r.storage_path.startsWith(`${user.id}/`)
        ? r.storage_path
        : null;
    if (!local || new Date(r.updated_at) > new Date(local.updatedAt)) {
      await db.sources.put({
        id: r.id,
        deckId: r.deck_id,
        fileName: r.file_name,
        mimeType: r.mime_type,
        fileSize: r.file_size,
        kind: r.kind,
        storagePath: safeStoragePath,
        keepOffline: local?.keepOffline ?? r.keep_offline,
        outline: r.outline ?? undefined,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
        dirty: false,
      });
      pulled += 1;
    }
  }

  for (const r of remoteCards) {
    trackRemoteTs(r.updated_at);
    const local = await db.cards.get(r.id);
    if (!local || new Date(r.updated_at) > new Date(local.updatedAt)) {
      await db.cards.put({
        id: r.id,
        deckId: r.deck_id,
        sourceId: r.source_id,
        cardType: r.card_type,
        status: r.status,
        front: r.front,
        back: r.back,
        clozeText: r.cloze_text,
        hint: r.hint,
        sourceRef: r.source_ref,
        tags: r.tags || [],
        occlusionImageId: r.occlusion_image_id,
        occlusionBoxes: r.occlusion_boxes ?? undefined,
        activeOcclusionBoxId: r.active_occlusion_box_id,
        fsrs: r.fsrs,
        due: r.due,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
        dirty: false,
      });
      pulled += 1;
    }
  }

  for (const r of remoteLogs) {
    trackRemoteTs(r.reviewed_at);
    const exists = await db.reviewLogs.get(r.id);
    if (!exists) {
      const log: ReviewLog = {
        id: r.id,
        cardId: r.card_id,
        deckId: r.deck_id,
        rating: r.rating as 1 | 2 | 3 | 4,
        state: r.state,
        due: r.due,
        stability: r.stability,
        difficulty: r.difficulty,
        elapsed_days: r.elapsed_days,
        last_elapsed_days: r.last_elapsed_days,
        scheduled_days: r.scheduled_days,
        reviewedAt: r.reviewed_at,
        synced: true,
      };
      await db.reviewLogs.put(log);
      pulled += 1;
    }
  }

  // 2. COLLECT DIRTY LOCAL RECORDS + REFERENCED PARENT DECKS/SOURCES (FK safety)
  const [dirtyDecks, dirtySources, dirtyCards, unsyncedLogs] = await Promise.all([
    db.decks.filter((d) => Boolean(d.dirty)).toArray(),
    db.sources.filter((s) => Boolean(s.dirty)).toArray(),
    db.cards.filter((c) => Boolean(c.dirty)).toArray(),
    db.reviewLogs.filter((l) => !l.synced).toArray(),
  ]);

  const deckMap = new Map(dirtyDecks.map((d) => [d.id, d]));
  const neededDeckIds = new Set<string>([
    ...dirtySources.map((s) => s.deckId),
    ...dirtyCards.map((c) => c.deckId),
    ...unsyncedLogs.map((l) => l.deckId),
  ]);
  for (const deckId of neededDeckIds) {
    if (!deckMap.has(deckId)) {
      const parentDeck = await db.decks.get(deckId);
      if (parentDeck) deckMap.set(deckId, parentDeck);
    }
  }
  const decksToPush = Array.from(deckMap.values());

  const sourceMap = new Map(dirtySources.map((s) => [s.id, s]));
  for (const c of dirtyCards) {
    if (c.sourceId && !sourceMap.has(c.sourceId)) {
      const parentSource = await db.sources.get(c.sourceId);
      if (parentSource) sourceMap.set(c.sourceId, parentSource);
    }
  }
  const sourcesToPush = Array.from(sourceMap.values());

  // 3. PUSH DECKS
  if (decksToPush.length > 0) {
    const rows: DbDeckRow[] = decksToPush.map((d) => ({
      id: d.id,
      user_id: user.id,
      title: d.title,
      description: d.description,
      lens: d.lens,
      gradient: d.gradient,
      created_at: d.createdAt,
      updated_at: d.updatedAt,
      deleted_at: d.deletedAt ?? null,
    }));
    const { error } = await supabase
      .from("decks")
      .upsert(rows, { onConflict: "user_id,id" });
    if (error) throw new Error(`Deck sync failed: ${error.message}`);

    await db.transaction("rw", db.decks, async () => {
      for (const pushedDeck of decksToPush) {
        const current = await db.decks.get(pushedDeck.id);
        if (current && current.updatedAt === pushedDeck.updatedAt) {
          await db.decks.update(pushedDeck.id, { dirty: false });
        }
      }
    });
    pushed += decksToPush.length;
  }

  // 4. PUSH SOURCES & BLOBS
  const uploadedBlobIds = new Set<string>();
  for (const src of sourcesToPush) {
    let storagePath = src.storagePath ?? null;
    if (!storagePath && !src.deletedAt && isSafeStorageId(src.id)) {
      const blobRow =
        (await db.mediaBlobs.get(src.id)) ??
        (await db.mediaBlobs.where("sourceId").equals(src.id).first());
      if (blobRow && ALLOWED_STORAGE_UPLOAD_MIMES.has(blobRow.mimeType)) {
        const candidatePath = `${user.id}/${src.id}`;
        const { error: uploadErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(candidatePath, blobRow.blob, {
            upsert: true,
            contentType: blobRow.mimeType,
          });
        if (uploadErr) {
          throw new Error(`Source file upload failed: ${uploadErr.message}`);
        }
        storagePath = candidatePath;
        uploadedBlobIds.add(blobRow.id);
      }
    }

    const row: DbSourceRow = {
      id: src.id,
      user_id: user.id,
      deck_id: src.deckId,
      file_name: src.fileName,
      mime_type: src.mimeType,
      file_size: src.fileSize,
      kind: src.kind,
      storage_path: storagePath,
      keep_offline: src.keepOffline,
      outline: src.outline ?? null,
      created_at: src.createdAt,
      updated_at: src.updatedAt,
      deleted_at: src.deletedAt ?? null,
    };
    const { error } = await supabase
      .from("sources")
      .upsert(row, { onConflict: "user_id,id" });
    if (error) throw new Error(`Source sync failed: ${error.message}`);

    const current = await db.sources.get(src.id);
    if (current && current.updatedAt === src.updatedAt) {
      await db.sources.update(src.id, { storagePath, dirty: false });
    }
    pushed += 1;
  }

  // 5. PUSH CARDS & OCCLUSION MEDIA
  if (dirtyCards.length > 0) {
    const occlusionIds = Array.from(
      new Set(
        dirtyCards
          .map((c) => c.occlusionImageId)
          .filter(
            (id): id is string =>
              Boolean(id) && !uploadedBlobIds.has(id!) && isSafeStorageId(id!)
          )
      )
    );
    for (const mediaId of occlusionIds) {
      const media = await db.mediaBlobs.get(mediaId);
      if (media && ALLOWED_STORAGE_UPLOAD_MIMES.has(media.mimeType)) {
        const { error: mediaErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(`${user.id}/${media.id}`, media.blob, {
            upsert: true,
            contentType: media.mimeType,
          });
        if (mediaErr) {
          throw new Error(`Diagram upload failed: ${mediaErr.message}`);
        }
      }
    }

    const rows: DbCardRow[] = dirtyCards.map((c) => ({
      id: c.id,
      user_id: user.id,
      deck_id: c.deckId,
      source_id: c.sourceId ?? null,
      card_type: c.cardType,
      status: c.status,
      front: c.front,
      back: c.back,
      cloze_text: c.clozeText ?? null,
      hint: c.hint ?? null,
      source_ref: c.sourceRef ?? null,
      tags: c.tags ?? [],
      occlusion_image_id: c.occlusionImageId ?? null,
      occlusion_boxes: c.occlusionBoxes ?? null,
      active_occlusion_box_id: c.activeOcclusionBoxId ?? null,
      fsrs: c.fsrs,
      due: c.due,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      deleted_at: c.deletedAt ?? null,
    }));
    const { error } = await supabase
      .from("cards")
      .upsert(rows, { onConflict: "user_id,id" });
    if (error) throw new Error(`Card sync failed: ${error.message}`);

    await db.transaction("rw", db.cards, async () => {
      for (const pushedCard of dirtyCards) {
        const current = await db.cards.get(pushedCard.id);
        if (current && current.updatedAt === pushedCard.updatedAt) {
          await db.cards.update(pushedCard.id, { dirty: false });
        }
      }
    });
    pushed += dirtyCards.length;
  }

  // 6. PUSH REVIEW LOGS (append-only)
  if (unsyncedLogs.length > 0) {
    const rows: DbReviewLogRow[] = unsyncedLogs.map((l) => ({
      id: l.id,
      user_id: user.id,
      card_id: l.cardId,
      deck_id: l.deckId,
      rating: l.rating,
      state: l.state,
      due: l.due,
      stability: l.stability,
      difficulty: l.difficulty,
      elapsed_days: l.elapsed_days,
      last_elapsed_days: l.last_elapsed_days,
      scheduled_days: l.scheduled_days,
      reviewed_at: l.reviewedAt,
    }));
    const { error } = await supabase
      .from("review_logs")
      .upsert(rows, { onConflict: "user_id,id" });
    if (error) throw new Error(`Review log sync failed: ${error.message}`);
    await db.reviewLogs.bulkPut(unsyncedLogs.map((l) => ({ ...l, synced: true })));
    pushed += unsyncedLogs.length;
  }

  // 7. CACHE ANY MISSING OCCLUSION IMAGES LOCALLY FOR OFFLINE STUDY
  const localCardsWithMedia = await db.cards
    .filter((c) => !c.deletedAt && Boolean(c.occlusionImageId))
    .toArray();
  const missingMediaIds = new Set<string>();
  for (const c of localCardsWithMedia) {
    if (c.occlusionImageId && isSafeStorageId(c.occlusionImageId)) {
      const existing = await db.mediaBlobs.get(c.occlusionImageId);
      if (!existing) missingMediaIds.add(c.occlusionImageId);
    }
  }

  for (const mediaId of missingMediaIds) {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .download(`${user.id}/${mediaId}`);
    if (!error && data) {
      const mime = data.type || "image/png";
      await db.mediaBlobs.put({
        id: mediaId,
        sourceId: null,
        fileName: `${mediaId}.${mimeToExt(mime)}`,
        mimeType: mime,
        blob: data,
        size: data.size,
        isRawDocument: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  const nextCursor =
    maxRemoteTs > since ? maxRemoteTs : new Date().toISOString();
  await setMeta(cursorKey, nextCursor);
  return { status: "synced", pushed, pulled, syncedAt: new Date().toISOString() };
}
