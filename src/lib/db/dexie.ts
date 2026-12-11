import Dexie, { type Table } from "dexie";
import { z } from "zod";
import { createInitialFsrsState, applyRating, type StudyRating } from "@/lib/fsrs/scheduler";
import type {
  Deck,
  DeckGradientPreset,
  Flashcard,
  FsrsCardState,
  MediaBlob,
  OfflineOutboxItem,
  ReviewLog,
  SourceDocument,
  SubjectLens,
} from "@/types/flippyy";

export interface MetaEntry {
  key: string;
  value: string;
}

class FlippyyDB extends Dexie {
  decks!: Table<Deck, string>;
  sources!: Table<SourceDocument, string>;
  cards!: Table<Flashcard, string>;
  reviewLogs!: Table<ReviewLog, string>;
  mediaBlobs!: Table<MediaBlob, string>;
  outbox!: Table<OfflineOutboxItem, string>;
  meta!: Table<MetaEntry, string>;

  constructor() {
    super("flippyy_db");
    this.version(1).stores({
      decks: "id, updatedAt, deletedAt, dirty",
      sources: "id, deckId, updatedAt, dirty",
      cards: "id, deckId, sourceId, status, cardType, due, updatedAt, deletedAt, dirty",
      reviewLogs: "id, cardId, deckId, reviewedAt, synced",
      mediaBlobs: "id, sourceId, createdAt",
      outbox: "id, status, createdAt",
      meta: "key",
    });
  }
}

export const db = new FlippyyDB();

export async function getMeta(key: string): Promise<string | null> {
  const row = await db.meta.get(key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

export async function deleteMeta(key: string): Promise<void> {
  await db.meta.delete(key);
}

export async function createDeck(input: {
  title: string;
  description?: string;
  lens?: SubjectLens;
  gradient?: DeckGradientPreset;
}): Promise<Deck> {
  const now = new Date().toISOString();
  const deck: Deck = {
    id: crypto.randomUUID(),
    title: input.title.trim() || "Untitled Deck",
    description: input.description?.trim() ?? "",
    lens: input.lens ?? "auto",
    gradient: input.gradient ?? "indigo_sky",
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    dirty: true,
  };
  await db.decks.put(deck);
  return deck;
}

export async function updateDeck(
  deckId: string,
  patch: Partial<Pick<Deck, "title" | "description" | "lens" | "gradient">>
): Promise<void> {
  await db.decks.update(deckId, {
    ...patch,
    updatedAt: new Date().toISOString(),
    dirty: true,
  });
}

export async function softDeleteDeck(deckId: string): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction("rw", db.decks, db.cards, db.sources, async () => {
    await db.decks.update(deckId, { deletedAt: now, updatedAt: now, dirty: true });
    await db.cards
      .where("deckId")
      .equals(deckId)
      .modify({ deletedAt: now, updatedAt: now, dirty: true });
    await db.sources
      .where("deckId")
      .equals(deckId)
      .modify({ deletedAt: now, updatedAt: now, dirty: true });
  });
}

export async function createCard(input: {
  deckId: string;
  sourceId?: string | null;
  cardType: Flashcard["cardType"];
  status?: Flashcard["status"];
  front: string;
  back: string;
  clozeText?: string | null;
  hint?: string | null;
  sourceRef?: string | null;
  tags?: string[];
  occlusionImageId?: string | null;
  occlusionBoxes?: Flashcard["occlusionBoxes"];
  activeOcclusionBoxId?: string | null;
}): Promise<Flashcard> {
  const now = new Date();
  const nowIso = now.toISOString();
  const fsrs = createInitialFsrsState(now);
  const card: Flashcard = {
    id: crypto.randomUUID(),
    deckId: input.deckId,
    sourceId: input.sourceId ?? null,
    cardType: input.cardType,
    status: input.status ?? "approved",
    front: input.front,
    back: input.back,
    clozeText: input.clozeText ?? null,
    hint: input.hint ?? null,
    sourceRef: input.sourceRef ?? null,
    tags: input.tags ?? [],
    occlusionImageId: input.occlusionImageId ?? null,
    occlusionBoxes: input.occlusionBoxes,
    activeOcclusionBoxId: input.activeOcclusionBoxId ?? null,
    fsrs,
    due: fsrs.due,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
    dirty: true,
  };
  await db.cards.put(card);
  return card;
}

export async function upsertCards(cards: Flashcard[]): Promise<void> {
  await db.cards.bulkPut(cards);
}

export async function updateCard(
  cardId: string,
  patch: Partial<
    Pick<
      Flashcard,
      | "front"
      | "back"
      | "clozeText"
      | "hint"
      | "sourceRef"
      | "tags"
      | "status"
      | "cardType"
      | "occlusionBoxes"
      | "activeOcclusionBoxId"
    >
  >
): Promise<void> {
  await db.cards.update(cardId, {
    ...patch,
    updatedAt: new Date().toISOString(),
    dirty: true,
  });
}

export async function approveAllDrafts(deckId: string): Promise<number> {
  const now = new Date().toISOString();
  return db.cards
    .where("deckId")
    .equals(deckId)
    .filter((c) => !c.deletedAt && c.status === "draft")
    .modify({ status: "approved", updatedAt: now, dirty: true });
}

export async function softDeleteCard(cardId: string): Promise<void> {
  await db.cards.update(cardId, {
    deletedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    dirty: true,
  });
}

export async function recordReview(
  card: Flashcard,
  rating: StudyRating
): Promise<{ updatedFsrs: FsrsCardState; reviewLog: ReviewLog }> {
  const now = new Date();
  const { updatedFsrs, reviewLog } = applyRating(card, rating, now);
  await db.transaction("rw", db.cards, db.reviewLogs, async () => {
    await db.cards.update(card.id, {
      fsrs: updatedFsrs,
      due: updatedFsrs.due,
      updatedAt: now.toISOString(),
      dirty: true,
    });
    await db.reviewLogs.put(reviewLog);
  });
  return { updatedFsrs, reviewLog };
}

export async function saveMediaBlob(input: {
  id?: string;
  sourceId?: string | null;
  fileName: string;
  mimeType: string;
  blob: Blob;
  isRawDocument: boolean;
}): Promise<MediaBlob> {
  const entry: MediaBlob = {
    id: input.id ?? crypto.randomUUID(),
    sourceId: input.sourceId ?? null,
    fileName: input.fileName,
    mimeType: input.mimeType || input.blob.type || "application/octet-stream",
    blob: input.blob,
    size: input.blob.size,
    isRawDocument: input.isRawDocument,
    createdAt: new Date().toISOString(),
  };
  await db.mediaBlobs.put(entry);
  return entry;
}

export async function queueOfflineCapture(
  item: Omit<OfflineOutboxItem, "id" | "status" | "createdAt">
): Promise<OfflineOutboxItem> {
  const record: OfflineOutboxItem = {
    ...item,
    id: crypto.randomUUID(),
    status: "pending",
    error: null,
    createdAt: new Date().toISOString(),
  };
  await db.outbox.put(record);
  return record;
}

export async function clearSyncedLocalData(): Promise<void> {
  await db.transaction(
    "rw",
    [db.decks, db.sources, db.cards, db.reviewLogs, db.mediaBlobs, db.meta],
    async () => {
      await db.decks.clear();
      await db.sources.clear();
      await db.cards.clear();
      await db.reviewLogs.clear();
      await db.mediaBlobs.clear();
      await db.meta.delete("active_user_id");
    }
  );
}

export async function getOfflineStorageStats(): Promise<{
  deckCount: number;
  cardCount: number;
  mediaCount: number;
  mediaBytes: number;
  outboxCount: number;
  pendingSyncCount: number;
}> {
  const [
    decks,
    cards,
    media,
    outbox,
    dirtyDecks,
    dirtySources,
    dirtyCards,
    unsyncedLogs,
  ] = await Promise.all([
    db.decks.filter((d) => !d.deletedAt).count(),
    db.cards.filter((c) => !c.deletedAt).count(),
    db.mediaBlobs.toArray(),
    db.outbox.count(),
    db.decks.filter((d) => Boolean(d.dirty)).count(),
    db.sources.filter((s) => Boolean(s.dirty)).count(),
    db.cards.filter((c) => Boolean(c.dirty)).count(),
    db.reviewLogs.filter((l) => !l.synced).count(),
  ]);

  const mediaBytes = media.reduce((sum, item) => sum + item.size, 0);
  return {
    deckCount: decks,
    cardCount: cards,
    mediaCount: media.length,
    mediaBytes,
    outboxCount: outbox,
    pendingSyncCount: dirtyDecks + dirtySources + dirtyCards + unsyncedLogs,
  };
}

export async function exportFullBackupJson(): Promise<string> {
  const [decks, sources, cards, reviewLogs] = await Promise.all([
    db.decks.toArray(),
    db.sources.toArray(),
    db.cards.toArray(),
    db.reviewLogs.toArray(),
  ]);
  return JSON.stringify(
    {
      app: "flippyy",
      version: 1,
      exportedAt: new Date().toISOString(),
      decks,
      sources,
      cards,
      reviewLogs,
    },
    null,
    2
  );
}

const SafeIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);

const BackupFsrsSchema = z.object({
  due: z.string().max(40),
  stability: z.number(),
  difficulty: z.number(),
  elapsed_days: z.number(),
  scheduled_days: z.number(),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  state: z.number().int().min(0).max(3),
  last_review: z.string().max(40).optional(),
});

const BackupDeckSchema = z.object({
  id: SafeIdSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(1000).default(""),
  lens: z.enum(["auto", "general", "stem", "visual", "language"]).default("auto"),
  gradient: z
    .enum(["indigo_sky", "coral_peach", "violet_cyan", "emerald_teal"])
    .default("indigo_sky"),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
  deletedAt: z.string().max(40).nullable().optional(),
});

const BackupSourceSchema = z.object({
  id: SafeIdSchema,
  deckId: SafeIdSchema,
  fileName: z.string().min(1).max(200),
  mimeType: z.string().max(150),
  fileSize: z.number().nonnegative(),
  kind: z.enum(["pdf", "pptx", "docx", "image", "other"]).default("other"),
  keepOffline: z.boolean().default(false),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
  deletedAt: z.string().max(40).nullable().optional(),
});

const BackupCardSchema = z.object({
  id: SafeIdSchema,
  deckId: SafeIdSchema,
  sourceId: SafeIdSchema.nullable().optional(),
  cardType: z.enum(["basic", "cloze", "image_occlusion"]),
  status: z.enum(["draft", "approved"]),
  front: z.string().max(8000),
  back: z.string().max(8000),
  clozeText: z.string().max(8000).nullable().optional(),
  hint: z.string().max(1000).nullable().optional(),
  sourceRef: z.string().max(240).nullable().optional(),
  tags: z.array(z.string().max(60)).max(20).default([]),
  occlusionImageId: SafeIdSchema.nullable().optional(),
  occlusionBoxes: z
    .array(
      z.object({
        id: SafeIdSchema,
        label: z.string().max(160),
        box2d: z.tuple([
          z.number().min(0).max(1000),
          z.number().min(0).max(1000),
          z.number().min(0).max(1000),
          z.number().min(0).max(1000),
        ]),
      })
    )
    .max(50)
    .optional(),
  activeOcclusionBoxId: SafeIdSchema.nullable().optional(),
  fsrs: BackupFsrsSchema,
  due: z.string().max(40),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
  deletedAt: z.string().max(40).nullable().optional(),
});

const BackupReviewLogSchema = z.object({
  id: SafeIdSchema,
  cardId: SafeIdSchema,
  deckId: SafeIdSchema,
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  state: z.number().int().min(0).max(3),
  due: z.string().max(40),
  stability: z.number(),
  difficulty: z.number(),
  elapsed_days: z.number(),
  last_elapsed_days: z.number(),
  scheduled_days: z.number(),
  reviewedAt: z.string().max(40),
});

const BackupPayloadSchema = z.object({
  app: z.literal("flippyy"),
  version: z.number().int().optional(),
  decks: z.array(BackupDeckSchema).max(500),
  sources: z.array(BackupSourceSchema).max(2000).optional(),
  cards: z.array(BackupCardSchema).max(20000),
  reviewLogs: z.array(BackupReviewLogSchema).max(100000).optional(),
});

export async function importFullBackupJson(rawJson: string): Promise<{
  decks: number;
  cards: number;
}> {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid JSON file.");
  }

  const parsed = BackupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Invalid Flippyy backup schema.");
  }

  const data = parsed.data;
  await db.transaction(
    "rw",
    db.decks,
    db.sources,
    db.cards,
    db.reviewLogs,
    async () => {
      if (data.decks.length) {
        await db.decks.bulkPut(data.decks.map((d) => ({ ...d, dirty: true })));
      }
      if (data.sources?.length) {
        await db.sources.bulkPut(
          data.sources.map((s) => ({ ...s, storagePath: null, dirty: true }))
        );
      }
      if (data.cards.length) {
        await db.cards.bulkPut(data.cards.map((c) => ({ ...c, dirty: true })));
      }
      if (data.reviewLogs?.length) {
        await db.reviewLogs.bulkPut(
          data.reviewLogs.map((l) => ({ ...l, synced: false }))
        );
      }
    }
  );
  return {
    decks: data.decks.length,
    cards: data.cards.length,
  };
}
