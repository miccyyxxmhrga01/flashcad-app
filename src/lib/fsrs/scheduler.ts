import { createEmptyCard, fsrs, Rating, type Card as TsFsrsCard } from "ts-fsrs";
import type { Flashcard, FsrsCardState, ReviewLog } from "@/types/flippyy";

const scheduler = fsrs({
  enable_fuzz: true,
  enable_short_term: true,
});

export type StudyRating = 1 | 2 | 3 | 4;

const RATING_MAP = {
  1: Rating.Again,
  2: Rating.Hard,
  3: Rating.Good,
  4: Rating.Easy,
} as const;

function toTsFsrsCard(state: FsrsCardState): TsFsrsCard {
  return {
    due: new Date(state.due),
    stability: state.stability,
    difficulty: state.difficulty,
    elapsed_days: state.elapsed_days,
    scheduled_days: state.scheduled_days,
    reps: state.reps,
    lapses: state.lapses,
    state: state.state,
    last_review: state.last_review ? new Date(state.last_review) : undefined,
  };
}

function fromTsFsrsCard(card: TsFsrsCard): FsrsCardState {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : undefined,
  };
}

export function createInitialFsrsState(now: Date = new Date()): FsrsCardState {
  return fromTsFsrsCard(createEmptyCard(now));
}

export function formatIntervalLabel(from: Date, to: Date): string {
  const diffMs = Math.max(0, to.getTime() - from.getTime());
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${years}y`;
}

export interface RatingPreview {
  rating: StudyRating;
  label: "Again" | "Hard" | "Good" | "Easy";
  intervalText: string;
  nextState: FsrsCardState;
}

export function previewRatings(
  state: FsrsCardState,
  now: Date = new Date()
): RatingPreview[] {
  const result = scheduler.repeat(toTsFsrsCard(state), now);
  const items: Array<{ rating: StudyRating; label: RatingPreview["label"] }> = [
    { rating: 1, label: "Again" },
    { rating: 2, label: "Hard" },
    { rating: 3, label: "Good" },
    { rating: 4, label: "Easy" },
  ];

  return items.map(({ rating, label }) => {
    const entry = result[RATING_MAP[rating]];
    const nextState = fromTsFsrsCard(entry.card);
    return {
      rating,
      label,
      intervalText: formatIntervalLabel(now, entry.card.due),
      nextState,
    };
  });
}

export function applyRating(
  card: Pick<Flashcard, "id" | "deckId" | "fsrs">,
  rating: StudyRating,
  now: Date = new Date()
): { updatedFsrs: FsrsCardState; reviewLog: ReviewLog } {
  const result = scheduler.repeat(toTsFsrsCard(card.fsrs), now);
  const chosen = result[RATING_MAP[rating]];
  const updatedFsrs = fromTsFsrsCard(chosen.card);

  const reviewLog: ReviewLog = {
    id: crypto.randomUUID(),
    cardId: card.id,
    deckId: card.deckId,
    rating,
    state: chosen.log.state,
    due: chosen.log.due.toISOString(),
    stability: chosen.log.stability,
    difficulty: chosen.log.difficulty,
    elapsed_days: chosen.log.elapsed_days,
    last_elapsed_days: chosen.log.last_elapsed_days,
    scheduled_days: chosen.log.scheduled_days,
    reviewedAt: chosen.log.review.toISOString(),
    synced: false,
  };

  return { updatedFsrs, reviewLog };
}

export function isCardDue(
  card: Pick<Flashcard, "due" | "status" | "deletedAt">,
  now: Date = new Date()
): boolean {
  if (card.deletedAt) return false;
  if (card.status !== "approved") return false;
  return new Date(card.due).getTime() <= now.getTime();
}
