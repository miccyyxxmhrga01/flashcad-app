import Dexie, { type Table } from "dexie";
import { createInitialFsrsState, applyRating, type StudyRating } from "@/lib/fsrs/scheduler";
import type {
  Deck,
  DeckGradientPreset,
  Flashcard,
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
): Promise<ReviewLog> {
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
  return reviewLog;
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

export async function getOfflineStorageStats(): Promise<{
  deckCount: number;
  cardCount: number;
  mediaCount: number;
  mediaBytes: number;
  outboxCount: number;
  pendingSyncCount: number;
}> {
  const [decks, cards, media, outbox, dirtyDecks, dirtyCards, unsyncedLogs] =
    await Promise.all([
      db.decks.filter((d) => !d.deletedAt).count(),
      db.cards.filter((c) => !c.deletedAt).count(),
      db.mediaBlobs.toArray(),
      db.outbox.count(),
      db.decks.filter((d) => Boolean(d.dirty)).count(),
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
    pendingSyncCount: dirtyDecks + dirtyCards + unsyncedLogs,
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

export async function importFullBackupJson(rawJson: string): Promise<{
  decks: number;
  cards: number;
}> {
  const parsed = JSON.parse(rawJson) as {
    app?: string;
    decks?: Deck[];
    sources?: SourceDocument[];
    cards?: Flashcard[];
    reviewLogs?: ReviewLog[];
  };
  if (parsed.app !== "flippyy" || !Array.isArray(parsed.decks) || !Array.isArray(parsed.cards)) {
    throw new Error("Invalid Flippyy backup JSON file.");
  }
  await db.transaction(
    "rw",
    db.decks,
    db.sources,
    db.cards,
    db.reviewLogs,
    async () => {
      if (parsed.decks?.length) {
        await db.decks.bulkPut(parsed.decks.map((d) => ({ ...d, dirty: true })));
      }
      if (parsed.sources?.length) {
        await db.sources.bulkPut(parsed.sources.map((s) => ({ ...s, dirty: true })));
      }
      if (parsed.cards?.length) {
        await db.cards.bulkPut(parsed.cards.map((c) => ({ ...c, dirty: true })));
      }
      if (parsed.reviewLogs?.length) {
        await db.reviewLogs.bulkPut(parsed.reviewLogs);
      }
    }
  );
  return {
    decks: parsed.decks.length,
    cards: parsed.cards.length,
  };
}
