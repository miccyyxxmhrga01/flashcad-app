export type SubjectLens = "auto" | "general" | "stem" | "visual" | "language";

export type DensityLevel = "high_yield" | "balanced" | "thorough";

export type CardType = "basic" | "cloze" | "image_occlusion";

export type CardStatus = "draft" | "approved";

export type DeckGradientPreset =
  | "indigo_sky"
  | "coral_peach"
  | "violet_cyan"
  | "emerald_teal";

export interface OcclusionBox {
  id: string;
  label: string;
  /** Normalized coordinates [ymin, xmin, ymax, xmax] in 0..1000 */
  box2d: [number, number, number, number];
}

export interface FsrsCardState {
  due: string; // ISO string
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number; // 0=New, 1=Learning, 2=Review, 3=Relearning
  last_review?: string;
}

export interface Deck {
  id: string;
  title: string;
  description: string;
  lens: SubjectLens;
  gradient: DeckGradientPreset;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  dirty?: boolean;
}

export interface OutlineSection {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
  summary: string;
}

export interface SourceDocument {
  id: string;
  deckId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  kind: "pdf" | "pptx" | "docx" | "image" | "other";
  storagePath?: string | null;
  keepOffline: boolean;
  outline?: OutlineSection[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  dirty?: boolean;
}

export interface Flashcard {
  id: string;
  deckId: string;
  sourceId?: string | null;
  cardType: CardType;
  status: CardStatus;
  front: string;
  back: string;
  clozeText?: string | null;
  hint?: string | null;
  sourceRef?: string | null;
  tags: string[];
  occlusionImageId?: string | null;
  occlusionBoxes?: OcclusionBox[];
  activeOcclusionBoxId?: string | null;
  fsrs: FsrsCardState;
  due: string; // mirrored from fsrs.due for Dexie indexing
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  dirty?: boolean;
}

export interface ReviewLog {
  id: string;
  cardId: string;
  deckId: string;
  rating: 1 | 2 | 3 | 4;
  state: number;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  last_elapsed_days: number;
  scheduled_days: number;
  reviewedAt: string;
  synced?: boolean;
}

export interface MediaBlob {
  id: string;
  sourceId?: string | null;
  mimeType: string;
  fileName: string;
  blob: Blob;
  size: number;
  isRawDocument: boolean;
  createdAt: string;
}

export interface OfflineOutboxItem {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  deckId?: string | null;
  newDeckTitle?: string | null;
  lens: SubjectLens;
  density: DensityLevel;
  maxCards: number;
  keepOffline: boolean;
  status: "pending" | "processing" | "failed";
  error?: string | null;
  createdAt: string;
}

export interface SyncSummary {
  online: boolean;
  configured: boolean;
  signedIn: boolean;
  userEmail: string | null;
  userName: string | null;
  userAvatarUrl: string | null;
  authProvider: string | null;
  syncing: boolean;
  lastSyncedAt: string | null;
  pendingCount: number;
  outboxCount: number;
  lastError: string | null;
}

export const DECK_GRADIENTS: Record<
  DeckGradientPreset,
  { label: string; css: string; from: string; to: string }
> = {
  indigo_sky: {
    label: "Periwinkle Sky",
    css: "linear-gradient(135deg, #6366F1 0%, #38BDF8 100%)",
    from: "#6366F1",
    to: "#38BDF8",
  },
  coral_peach: {
    label: "Sunset Peach",
    css: "linear-gradient(135deg, #FB7185 0%, #FDBA74 100%)",
    from: "#FB7185",
    to: "#FDBA74",
  },
  violet_cyan: {
    label: "Electric Violet",
    css: "linear-gradient(135deg, #8B5CF6 0%, #22D3EE 100%)",
    from: "#8B5CF6",
    to: "#22D3EE",
  },
  emerald_teal: {
    label: "Mint Lagoon",
    css: "linear-gradient(135deg, #10B981 0%, #2DD4BF 100%)",
    from: "#10B981",
    to: "#2DD4BF",
  },
};
