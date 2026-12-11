"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/dexie";
import { isCardDue } from "@/lib/fsrs/scheduler";
import type {
  Deck,
  DensityLevel,
  Flashcard,
  OfflineOutboxItem,
  SourceDocument,
  SubjectLens,
} from "@/types/flippyy";

const SNAPSHOT_KEY = "flippyy:snapshot:v1";

export type LibraryFilter = "all" | "due" | "stem" | "visual" | "general";

export interface LibraryUiState {
  query: string;
  filter: LibraryFilter;
}

export interface CreateUiState {
  targetDeckId: string;
  newDeckTitle: string;
  lens: SubjectLens;
  density: DensityLevel;
  maxCards: number;
  keepOffline: boolean;
}

export interface StudySessionCacheEntry {
  queueIds: string[];
  completedCount: number;
  againCount: number;
  flipped: boolean;
}

export interface StorageStatsSummary {
  deckCount: number;
  cardCount: number;
  mediaCount: number;
  mediaBytes: number;
  outboxCount: number;
  pendingSyncCount: number;
}

interface SnapshotPayload {
  decks: Deck[];
  cards: Flashcard[];
  sources: SourceDocument[];
}

interface AppDataContextValue {
  hydrated: boolean;
  decks: Deck[];
  cards: Flashcard[];
  sources: SourceDocument[];
  outbox: OfflineOutboxItem[];
  dueCount: number;
  storageStats: StorageStatsSummary;
  libraryUi: LibraryUiState;
  setLibraryUi: React.Dispatch<React.SetStateAction<LibraryUiState>>;
  createUi: CreateUiState;
  setCreateUi: React.Dispatch<React.SetStateAction<CreateUiState>>;
  studyCacheRef: React.MutableRefObject<Record<string, StudySessionCacheEntry>>;
}

export function clearAppDataSnapshot(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<SnapshotPayload | null>(null);
  const [snapshotChecked, setSnapshotChecked] = useState(false);

  const [libraryUi, setLibraryUi] = useState<LibraryUiState>({
    query: "",
    filter: "all",
  });

  const [createUi, setCreateUi] = useState<CreateUiState>({
    targetDeckId: "",
    newDeckTitle: "",
    lens: "auto",
    density: "balanced",
    maxCards: 15,
    keepOffline: true,
  });

  const studyCacheRef = useRef<Record<string, StudySessionCacheEntry>>({});

  const liveDecks = useLiveQuery(
    () => db.decks.filter((d) => !d.deletedAt).reverse().sortBy("updatedAt"),
    []
  );
  const liveCards = useLiveQuery(
    () => db.cards.filter((c) => !c.deletedAt).toArray(),
    []
  );
  const liveSources = useLiveQuery(
    () => db.sources.filter((s) => !s.deletedAt).toArray(),
    []
  );
  const liveOutbox = useLiveQuery(() => db.outbox.toArray(), []);
  const liveMediaSummary = useLiveQuery(async () => {
    const blobs = await db.mediaBlobs.toArray();
    let mediaBytes = 0;
    for (const b of blobs) {
      mediaBytes += b.size;
    }
    return { mediaCount: blobs.length, mediaBytes };
  }, []);

  // Hydrate instant cold-start metadata snapshot inside useEffect to keep SSR deterministic.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(SNAPSHOT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SnapshotPayload>;
        if (
          Array.isArray(parsed.decks) &&
          Array.isArray(parsed.cards) &&
          Array.isArray(parsed.sources)
        ) {
          setSnapshot({
            decks: parsed.decks,
            cards: parsed.cards,
            sources: parsed.sources,
          });
        }
      }
    } catch {
      // Ignore corrupt snapshot cache.
    } finally {
      setSnapshotChecked(true);
    }
  }, []);

  const liveReady =
    liveDecks !== undefined &&
    liveCards !== undefined &&
    liveSources !== undefined;

  // Persist a debounced metadata-only snapshot whenever live Dexie data updates.
  useEffect(() => {
    if (!liveReady || typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      try {
        const payload: SnapshotPayload = {
          decks: liveDecks,
          cards: liveCards,
          sources: liveSources,
        };
        const serialized = JSON.stringify(payload);
        if (serialized.length < 1_500_000) {
          localStorage.setItem(SNAPSHOT_KEY, serialized);
        }
      } catch {
        // Ignore storage quota errors.
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [liveReady, liveDecks, liveCards, liveSources]);

  const hydrated = liveReady || (snapshotChecked && snapshot !== null);

  const decks = useMemo(
    () => liveDecks ?? snapshot?.decks ?? [],
    [liveDecks, snapshot]
  );
  const cards = useMemo(
    () => liveCards ?? snapshot?.cards ?? [],
    [liveCards, snapshot]
  );
  const sources = useMemo(
    () => liveSources ?? snapshot?.sources ?? [],
    [liveSources, snapshot]
  );
  const outbox = useMemo(() => liveOutbox ?? [], [liveOutbox]);

  const dueCount = useMemo(() => {
    const now = new Date();
    let count = 0;
    for (const c of cards) {
      if (c.status === "approved" && isCardDue(c, now)) {
        count += 1;
      }
    }
    return count;
  }, [cards]);

  const storageStats = useMemo<StorageStatsSummary>(() => {
    let pendingSyncCount = 0;
    for (const d of decks) {
      if (d.dirty) pendingSyncCount += 1;
    }
    for (const s of sources) {
      if (s.dirty) pendingSyncCount += 1;
    }
    for (const c of cards) {
      if (c.dirty) pendingSyncCount += 1;
    }
    return {
      deckCount: decks.length,
      cardCount: cards.length,
      mediaCount: liveMediaSummary?.mediaCount ?? 0,
      mediaBytes: liveMediaSummary?.mediaBytes ?? 0,
      outboxCount: outbox.length,
      pendingSyncCount,
    };
  }, [decks, sources, cards, liveMediaSummary, outbox]);

  const value = useMemo<AppDataContextValue>(
    () => ({
      hydrated,
      decks,
      cards,
      sources,
      outbox,
      dueCount,
      storageStats,
      libraryUi,
      setLibraryUi,
      createUi,
      setCreateUi,
      studyCacheRef,
    }),
    [
      hydrated,
      decks,
      cards,
      sources,
      outbox,
      dueCount,
      storageStats,
      libraryUi,
      createUi,
    ]
  );

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData must be used inside AppDataProvider");
  }
  return ctx;
}
