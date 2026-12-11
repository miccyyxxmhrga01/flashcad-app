import { describe, expect, it } from "vitest";
import { resolveMediaInfo } from "@/lib/ai/mime";
import { GenerateCardsResponseSchema } from "@/lib/ai/schemas";

describe("AI MIME & Schema utilities", () => {
  it("resolves PDF, PPTX, DOCX, and image types cleanly", () => {
    expect(resolveMediaInfo("Lecture_4.pptx")?.category).toBe("document");
    expect(resolveMediaInfo("Lecture_4.pptx")?.kind).toBe("pptx");
    expect(resolveMediaInfo("Notes.docx")?.kind).toBe("docx");
    expect(resolveMediaInfo("Chapter1.PDF")?.kind).toBe("pdf");
    expect(resolveMediaInfo("board.jpg")?.category).toBe("image");
    expect(resolveMediaInfo("archive.zip")).toBeNull();
  });

  it("validates generated cards with box_2d occlusion coordinates", () => {
    const parsed = GenerateCardsResponseSchema.parse({
      deckTitle: "Cell Structure",
      detectedLens: "visual",
      cards: [
        {
          cardType: "image_occlusion",
          front: "Identify the powerhouse organelle",
          back: "Mitochondria",
          tags: ["biology", "cell"],
          occlusionBoxes: [
            {
              label: "Mitochondria",
              box_2d: [120, 340, 220, 560],
            },
          ],
        },
      ],
    });
    expect(parsed.cards[0].occlusionBoxes?.[0].box_2d).toEqual([120, 340, 220, 560]);
  });
});
