import { describe, expect, it } from "vitest";
import {
  resolveMediaInfo,
  sanitizeFileName,
  verifyFileMagicBytes,
} from "@/lib/ai/mime";
import { GenerateCardsResponseSchema } from "@/lib/ai/schemas";
import { validateApiBaseUrl } from "@/lib/api/client";

describe("AI MIME, Magic Bytes, URL Validation & Schema utilities", () => {
  it("resolves PDF, PPTX, DOCX, and raster image types while rejecting SVG", () => {
    expect(resolveMediaInfo("Lecture_4.pptx")?.category).toBe("document");
    expect(resolveMediaInfo("Lecture_4.pptx")?.kind).toBe("pptx");
    expect(resolveMediaInfo("Notes.docx")?.kind).toBe("docx");
    expect(resolveMediaInfo("Chapter1.PDF")?.kind).toBe("pdf");
    expect(resolveMediaInfo("board.jpg")?.category).toBe("image");
    expect(resolveMediaInfo("payload", "image/svg+xml")).toBeNull();
    expect(resolveMediaInfo("evil.svg", "image/svg+xml")).toBeNull();
    expect(resolveMediaInfo("archive.zip")).toBeNull();
  });

  it("verifies file magic bytes against declared MIME type", async () => {
    const pdfBlob = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])]);
    expect(await verifyFileMagicBytes(pdfBlob, "application/pdf")).toBe(true);
    expect(await verifyFileMagicBytes(pdfBlob, "image/png")).toBe(false);

    const pngBlob = new Blob([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ]);
    expect(await verifyFileMagicBytes(pngBlob, "image/png")).toBe(true);

    const emptyBlob = new Blob([]);
    expect(await verifyFileMagicBytes(emptyBlob, "application/pdf")).toBe(false);
  });

  it("sanitizes filenames and validates API base URLs", () => {
    expect(sanitizeFileName('bad\n"name"\t<script>')).toBe("bad name script");
    expect(validateApiBaseUrl("https://flippyy.vercel.app/api")).toBe(
      "https://flippyy.vercel.app"
    );
    expect(validateApiBaseUrl("http://192.168.1.25:3000")).toBe(
      "http://192.168.1.25:3000"
    );
    expect(() => validateApiBaseUrl("http://public-site.example")).toThrow();
    expect(() => validateApiBaseUrl("javascript:alert(1)")).toThrow();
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
    expect(parsed.cards[0].occlusionBoxes?.[0].box_2d).toEqual([
      120, 340, 220, 560,
    ]);
  });
});
