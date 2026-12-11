import { describe, expect, it } from "vitest";
import {
  hasClozeSyntax,
  maskClozeForFront,
  parseClozeSegments,
  stripClozeAnswers,
} from "@/lib/cards/cloze";

describe("Cloze parser", () => {
  it("parses multiple cloze spans including hints", () => {
    const text = "HTTP {{c1::404::status}} means {{c2::Not Found}}.";
    expect(hasClozeSyntax(text)).toBe(true);
    const segs = parseClozeSegments(text);
    expect(segs).toEqual([
      { kind: "text", value: "HTTP " },
      { kind: "cloze", index: 1, answer: "404", hint: "status" },
      { kind: "text", value: " means " },
      { kind: "cloze", index: 2, answer: "Not Found", hint: undefined },
      { kind: "text", value: "." },
    ]);
  });

  it("masks front and strips answers cleanly", () => {
    const text = "Water boils at {{c1::100°C::temp}}.";
    expect(maskClozeForFront(text)).toBe("Water boils at [temp].");
    expect(stripClozeAnswers(text)).toBe("Water boils at 100°C.");
  });
});
