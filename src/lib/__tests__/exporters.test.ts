import { describe, expect, it } from "vitest";
import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import {
  buildAnkiTsv,
  buildCsv,
  buildMarkdown,
  convertLatexToAnkiMathJax,
  escapeHtml,
  validateAnkiConnectEndpoint,
} from "@/lib/export/exporters";
import type { Deck, Flashcard } from "@/types/flippyy";

const sampleDeck: Deck = {
  id: "deck-1",
  title: "Sample Deck\n#injected",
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
    front: "What is <script>alert(1)</script> & $O(n)$?",
    back: "Linear time complexity, e.g. $$T(n) = c \\cdot n$$",
    sourceRef: "<img src=x onerror=alert(1)>",
    tags: ["algo"],
    fsrs: createInitialFsrsState(),
    due: "2026-12-11T00:00:00.000Z",
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
  {
    id: "card-2",
    deckId: "deck-1",
    cardType: "basic",
    status: "approved",
    front: "=cmd|'/C calc'!A0",
    back: "+1+1",
    tags: [],
    fsrs: createInitialFsrsState(),
    due: "2026-12-11T00:00:00.000Z",
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
  {
    id: "card-3",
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
  it("escapes HTML special characters safely", () => {
    expect(escapeHtml(`<script>"x" & 'y'</script>`)).toBe(
      "&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;"
    );
  });

  it("converts LaTeX delimiters to Anki MathJax", () => {
    expect(convertLatexToAnkiMathJax("Inline $x^2$ and block $$y=mx+b$$")).toBe(
      "Inline \\(x^2\\) and block \\[y=mx+b\\]"
    );
  });

  it("builds Anki TSV escaping HTML, sanitizing deck header, and skipping drafts", () => {
    const tsv = buildAnkiTsv(sampleDeck, sampleCards);
    expect(tsv).toContain("#separator:tab");
    expect(tsv).toContain("#deck:Sample Deck #injected");
    expect(tsv).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(tsv).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(tsv).toContain("\\(O(n)\\)");
    expect(tsv).not.toContain("Hidden");
  });

  it("neutralizes CSV spreadsheet formulas and builds Markdown cleanly", () => {
    const csv = buildCsv(sampleCards);
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("'=cmd|'/C calc'!A0");
    expect(csv).toContain("'+1+1");

    const md = buildMarkdown(sampleDeck, sampleCards);
    expect(md).toContain("# Sample Deck");
  });

  it("validates AnkiConnect endpoints strictly", () => {
    expect(validateAnkiConnectEndpoint("http://127.0.0.1:8765")).toBe(
      "http://127.0.0.1:8765"
    );
    expect(() => validateAnkiConnectEndpoint("http://evil.example:8765")).toThrow();
  });
});
