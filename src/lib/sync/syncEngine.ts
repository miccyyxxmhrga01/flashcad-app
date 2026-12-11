import { db, getMeta, setMeta } from "@/lib/db/dexie";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  Deck,
  Flashcard,
  ReviewLog,
  SourceDocument,
} from "@/types/flippyy";

const LAST_SYNC_KEY = "last_synced_at";
const STORAGE_BUCKET = "flippyy-sources";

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
  status: "synced" | "skipped_unconfigured" | "skipped_signed_out" | "skipped_offline";
  pushed: number;
  pulled: number;
  syncedAt: string | null;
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

  let pushed = 0;
  let pulled = 0;

  // 1. Push dirty decks
  const dirtyDecks = await db.decks.filter((d) => Boolean(d.dirty)).toArray();
  if (dirtyDecks.length > 0) {
    const rows: DbDeckRow[] = dirtyDecks.map((d) => ({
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
    const { error } = await supabase.from("decks").upsert(rows, { onConflict: "id" });
    if (error) throw new Error(`Deck sync failed: ${error.message}`);
    await db.decks.bulkPut(dirtyDecks.map((d) => ({ ...d, dirty: false })));
    pushed += dirtyDecks.length;
  }

  // 2. Push dirty sources + upload local blobs
  const dirtySources = await db.sources.filter((s) => Boolean(s.dirty)).toArray();
  for (const src of dirtySources) {
    let storagePath = src.storagePath ?? null;
    if (!storagePath && !src.deletedAt) {
      const blobRow =
        (await db.mediaBlobs.get(src.id)) ??
        (await db.mediaBlobs.where("sourceId").equals(src.id).first());
      if (blobRow) {
        const candidatePath = `${user.id}/${src.id}`;
        const { error: uploadErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(candidatePath, blobRow.blob, {
            upsert: true,
            contentType: blobRow.mimeType,
          });
        if (!uploadErr) {
          storagePath = candidatePath;
        }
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
    const { error } = await supabase.from("sources").upsert(row, { onConflict: "id" });
    if (error) throw new Error(`Source sync failed: ${error.message}`);
    await db.sources.put({ ...src, storagePath, dirty: false });
    pushed += 1;
  }

  // 3. Push dirty cards (+ ensure any occlusion image blob is uploaded)
  const dirtyCards = await db.cards.filter((c) => Boolean(c.dirty)).toArray();
  if (dirtyCards.length > 0) {
    const occlusionIds = Array.from(
      new Set(
        dirtyCards
          .map((c) => c.occlusionImageId)
          .filter((id): id is string => Boolean(id))
      )
    );
    for (const mediaId of occlusionIds) {
      const media = await db.mediaBlobs.get(mediaId);
      if (media) {
        await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(`${user.id}/${media.id}`, media.blob, {
            upsert: true,
            contentType: media.mimeType,
          });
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
    const { error } = await supabase.from("cards").upsert(rows, { onConflict: "id" });
    if (error) throw new Error(`Card sync failed: ${error.message}`);
    await db.cards.bulkPut(dirtyCards.map((c) => ({ ...c, dirty: false })));
    pushed += dirtyCards.length;
  }

  // 4. Push append-only review logs
  const unsyncedLogs = await db.reviewLogs.filter((l) => !l.synced).toArray();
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
      .upsert(rows, { onConflict: "id" });
    if (error) throw new Error(`Review log sync failed: ${error.message}`);
    await db.reviewLogs.bulkPut(unsyncedLogs.map((l) => ({ ...l, synced: true })));
    pushed += unsyncedLogs.length;
  }

  // 5. Pull remote updates since lastSyncedAt
  const lastSyncedAt = await getMeta(LAST_SYNC_KEY);
  const since = lastSyncedAt ?? "1970-01-01T00:00:00.000Z";

  const [remoteDecksRes, remoteSourcesRes, remoteCardsRes, remoteLogsRes] =
    await Promise.all([
      supabase.from("decks").select("*").gt("updated_at", since),
      supabase.from("sources").select("*").gt("updated_at", since),
      supabase.from("cards").select("*").gt("updated_at", since),
      supabase.from("review_logs").select("*").gt("reviewed_at", since),
    ]);

  if (remoteDecksRes.error) throw new Error(remoteDecksRes.error.message);
  if (remoteSourcesRes.error) throw new Error(remoteSourcesRes.error.message);
  if (remoteCardsRes.error) throw new Error(remoteCardsRes.error.message);
  if (remoteLogsRes.error) throw new Error(remoteLogsRes.error.message);

  for (const r of (remoteDecksRes.data || []) as DbDeckRow[]) {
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

  for (const r of (remoteSourcesRes.data || []) as DbSourceRow[]) {
    const local = await db.sources.get(r.id);
    if (!local || new Date(r.updated_at) > new Date(local.updatedAt)) {
      await db.sources.put({
        id: r.id,
        deckId: r.deck_id,
        fileName: r.file_name,
        mimeType: r.mime_type,
        fileSize: r.file_size,
        kind: r.kind,
        storagePath: r.storage_path,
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

  const missingMediaIds = new Set<string>();
  for (const r of (remoteCardsRes.data || []) as DbCardRow[]) {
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
    if (r.occlusion_image_id) {
      const hasLocal = await db.mediaBlobs.get(r.occlusion_image_id);
      if (!hasLocal) missingMediaIds.add(r.occlusion_image_id);
    }
  }

  for (const r of (remoteLogsRes.data || []) as DbReviewLogRow[]) {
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

  // Cache missing occlusion images locally so cards always study offline
  for (const mediaId of missingMediaIds) {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .download(`${user.id}/${mediaId}`);
    if (!error && data) {
      await db.mediaBlobs.put({
        id: mediaId,
        sourceId: null,
        fileName: `${mediaId}.png`,
        mimeType: data.type || "image/png",
        blob: data,
        size: data.size,
        isRawDocument: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  const nowIso = new Date().toISOString();
  await setMeta(LAST_SYNC_KEY, nowIso);
  return { status: "synced", pushed, pulled, syncedAt: nowIso };
}
