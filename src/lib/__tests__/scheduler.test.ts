import { describe, expect, it } from "vitest";
import {
  applyRating,
  createInitialFsrsState,
  formatIntervalLabel,
  isCardDue,
  previewRatings,
} from "@/lib/fsrs/scheduler";

describe("FSRS scheduler", () => {
  it("creates an initial card due immediately", () => {
    const now = new Date("2026-12-11T10:00:00.000Z");
    const state = createInitialFsrsState(now);
    expect(state.reps).toBe(0);
    expect(state.state).toBe(0);
    expect(
      isCardDue({ due: state.due, status: "approved", deletedAt: null }, now)
    ).toBe(true);
  });

  it("ignores draft or soft-deleted cards in due checks", () => {
    const now = new Date("2026-12-11T10:00:00.000Z");
    const past = "2026-12-10T10:00:00.000Z";
    expect(isCardDue({ due: past, status: "draft", deletedAt: null }, now)).toBe(false);
    expect(
      isCardDue({ due: past, status: "approved", deletedAt: now.toISOString() }, now)
    ).toBe(false);
  });

  it("previews 4 ratings and updates state on review", () => {
    const now = new Date("2026-12-11T10:00:00.000Z");
    const initial = createInitialFsrsState(now);
    const previews = previewRatings(initial, now);
    expect(previews).toHaveLength(4);
    expect(previews.map((p) => p.label)).toEqual(["Again", "Hard", "Good", "Easy"]);

    const { updatedFsrs, reviewLog } = applyRating(
      { id: "c1", deckId: "d1", fsrs: initial },
      3,
      now
    );
    expect(updatedFsrs.reps).toBe(1);
    expect(reviewLog.rating).toBe(3);
    expect(reviewLog.synced).toBe(false);
  });

  it("formats interval labels concisely", () => {
    const start = new Date("2026-12-11T10:00:00.000Z");
    expect(formatIntervalLabel(start, new Date(start.getTime() + 20_000))).toBe("<1m");
    expect(formatIntervalLabel(start, new Date(start.getTime() + 10 * 60_000))).toBe("10m");
    expect(formatIntervalLabel(start, new Date(start.getTime() + 3 * 86_400_000))).toBe("3d");
  });
});
