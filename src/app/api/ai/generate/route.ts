import {
  GeminiConfigError,
  GeminiRateLimitError,
  generateFlashcardsFromMedia,
} from "@/lib/ai/gemini";
import { resolveMediaInfo } from "@/lib/ai/mime";
import { corsJson, corsOptions } from "@/lib/api/cors";
import type { DensityLevel, SubjectLens } from "@/types/flippyy";

export const maxDuration = 60;

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof Blob)) {
      return corsJson({ error: "Missing uploaded file." }, { status: 400, origin });
    }

    const fileName =
      (formData.get("fileName") as string | null) ||
      (file instanceof File ? file.name : "upload.bin");
    const lens = ((formData.get("lens") as string | null) || "auto") as SubjectLens;
    const density = ((formData.get("density") as string | null) ||
      "balanced") as DensityLevel;
    const maxCardsRaw = Number.parseInt(
      (formData.get("maxCards") as string | null) || "15",
      10
    );
    const maxCards = Number.isFinite(maxCardsRaw)
      ? Math.min(40, Math.max(3, maxCardsRaw))
      : 15;

    const startPageRaw = formData.get("startPage") as string | null;
    const endPageRaw = formData.get("endPage") as string | null;
    const startPage = startPageRaw ? Number.parseInt(startPageRaw, 10) : undefined;
    const endPage = endPageRaw ? Number.parseInt(endPageRaw, 10) : undefined;

    const mediaInfo = resolveMediaInfo(fileName, file.type);
    if (!mediaInfo) {
      return corsJson(
        { error: `Unsupported file format for "${fileName}".` },
        { status: 400, origin }
      );
    }

    const generated = await generateFlashcardsFromMedia({
      file,
      fileName,
      mimeType: mediaInfo.mimeType,
      category: mediaInfo.category,
      lens,
      density,
      maxCards,
      startPage: Number.isFinite(startPage) ? startPage : undefined,
      endPage: Number.isFinite(endPage) ? endPage : undefined,
    });

    return corsJson(
      {
        ...generated,
        mediaCategory: mediaInfo.category,
        kind: mediaInfo.kind,
        mimeType: mediaInfo.mimeType,
      },
      { origin }
    );
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      return corsJson({ error: err.message, code: "MISSING_API_KEY" }, { status: 503, origin });
    }
    if (err instanceof GeminiRateLimitError) {
      return corsJson({ error: err.message, code: "RATE_LIMIT" }, { status: 429, origin });
    }
    const message =
      err instanceof Error ? err.message : "Failed to generate flashcards.";
    return corsJson({ error: message }, { status: 500, origin });
  }
}
