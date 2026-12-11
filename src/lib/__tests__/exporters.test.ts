import { describe, expect, it } from "vitest";
import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import {
  buildAnkiTsv,
  buildCsv,
  buildMarkdown,
  convertLatexToAnkiMathJax,
} from "@/lib/export/exporters";
import type { Deck, Flashcard } from "@/types/flippyy";

const sampleDeck: Deck = {
  id: "deck-1",
  title: "Sample Deck",
  description: "Testing export formats",
  lens: "stem",
  gradient: "indigo_sky",
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

const sampleCards: Flashcard[] = [
  {
    id: "card-1",
    deckId: "deck-1",
    cardType: "basic",
    status: "approved",
    front: "What is $O(n)$?",
    back: "Linear time complexity, e.g. $$T(n) = c \\cdot n$$",
    tags: ["algo"],
    fsrs: createInitialFsrsState(),
    due: "2026-12-11T00:00:00.000Z",
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
  {
    id: "card-2",
    deckId: "deck-1",
    cardType: "cloze",
    status: "draft",
    front: "Hidden {{c1::draft}}",
    back: "Should not export while draft",
    tags: [],
    fsrs: createInitialFsrsState(),
    due: "2026-12-11T00:00:00.000Z",
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
];

describe("Exporters", () => {
  it("converts LaTeX delimiters to Anki MathJax", () => {
    expect(convertLatexToAnkiMathJax("Inline $x^2$ and block $$y=mx+b$$")).toBe(
      "Inline \\(x^2\\) and block \\[y=mx+b\\]"
    );
  });

  it("builds Anki TSV skipping draft cards", () => {
    const tsv = buildAnkiTsv(sampleDeck, sampleCards);
    expect(tsv).toContain("#separator:tab");
    expect(tsv).toContain("#deck:Sample Deck");
    expect(tsv).toContain("\\(O(n)\\)");
    expect(tsv).not.toContain("Hidden");
  });

  it("builds RFC-4180 CSV and Markdown cleanly", () => {
    const csv = buildCsv(sampleCards);
    expect(csv.split("\n")).toHaveLength(2);
    expect(csv).toContain('"Linear time complexity, e.g. $$T(n) = c \\cdot n$$"');

    const md = buildMarkdown(sampleDeck, sampleCards);
    expect(md).toContain("# Sample Deck");
    expect(md).toContain("What is $O(n)$?");
  });
});
