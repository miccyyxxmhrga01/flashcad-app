import { z } from "zod";
import {
  GeminiConfigError,
  GeminiRateLimitError,
  generateFlashcardsFromMedia,
} from "@/lib/ai/gemini";
import {
  MAX_UPLOAD_BYTES,
  resolveMediaInfo,
  sanitizeFileName,
  verifyFileMagicBytes,
} from "@/lib/ai/mime";
import {
  corsForbidden,
  corsJson,
  corsOptions,
  isAllowedOrigin,
} from "@/lib/api/cors";
import { checkRateLimit } from "@/lib/api/rateLimit";

export const maxDuration = 60;

const GenerateParamsSchema = z
  .object({
    lens: z.enum(["auto", "general", "stem", "visual", "language"]).default("auto"),
    density: z.enum(["high_yield", "balanced", "thorough"]).default("balanced"),
    maxCards: z.number().int().min(3).max(40).default(15),
    startPage: z.number().int().min(1).max(2000).optional(),
    endPage: z.number().int().min(1).max(2000).optional(),
  })
  .refine(
    (d) => !d.startPage || !d.endPage || (d.endPage >= d.startPage && d.endPage - d.startPage <= 100),
    { message: "Invalid page range (max 100 pages per scan)." }
  );

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return corsForbidden();
  }

  const limited = checkRateLimit(request, "generate", {
    maxRequests: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES + 1024 * 1024) {
    return corsJson(
      { error: "Uploaded file exceeds the 20 MB limit." },
      { status: 413, request }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof Blob)) {
      return corsJson({ error: "Missing uploaded file." }, { status: 400, request });
    }
    if (file.size === 0) {
      return corsJson({ error: "Uploaded file is empty." }, { status: 400, request });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return corsJson(
        { error: "Uploaded file exceeds the 20 MB limit." },
        { status: 413, request }
      );
    }

    const rawName =
      (formData.get("fileName") as string | null) ||
      (file instanceof File ? file.name : "upload.bin");
    const fileName = sanitizeFileName(rawName);

    const maxCardsRaw = Number.parseInt(
      (formData.get("maxCards") as string | null) || "15",
      10
    );
    const startPageRaw = formData.get("startPage") as string | null;
    const endPageRaw = formData.get("endPage") as string | null;

    const parsedParams = GenerateParamsSchema.safeParse({
      lens: (formData.get("lens") as string | null) || "auto",
      density: (formData.get("density") as string | null) || "balanced",
      maxCards: Number.isFinite(maxCardsRaw) ? maxCardsRaw : 15,
      startPage: startPageRaw ? Number.parseInt(startPageRaw, 10) : undefined,
      endPage: endPageRaw ? Number.parseInt(endPageRaw, 10) : undefined,
    });

    if (!parsedParams.success) {
      return corsJson(
        { error: parsedParams.error.issues[0]?.message || "Invalid generation options." },
        { status: 400, request }
      );
    }

    const mediaInfo = resolveMediaInfo(fileName, file.type);
    if (!mediaInfo) {
      return corsJson(
        { error: `Unsupported file format for "${fileName}".` },
        { status: 400, request }
      );
    }

    const validSignature = await verifyFileMagicBytes(file, mediaInfo.mimeType);
    if (!validSignature) {
      return corsJson(
        { error: "File contents do not match the declared file format." },
        { status: 400, request }
      );
    }

    const generated = await generateFlashcardsFromMedia({
      file,
      fileName,
      mimeType: mediaInfo.mimeType,
      category: mediaInfo.category,
      lens: parsedParams.data.lens,
      density: parsedParams.data.density,
      maxCards: parsedParams.data.maxCards,
      startPage: parsedParams.data.startPage,
      endPage: parsedParams.data.endPage,
    });

    return corsJson(
      {
        ...generated,
        mediaCategory: mediaInfo.category,
        kind: mediaInfo.kind,
        mimeType: mediaInfo.mimeType,
      },
      { request }
    );
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      return corsJson(
        { error: "AI service is temporarily unavailable.", code: "MISSING_API_KEY" },
        { status: 503, request }
      );
    }
    if (err instanceof GeminiRateLimitError) {
      return corsJson(
        { error: err.message, code: "RATE_LIMIT" },
        { status: 429, request }
      );
    }
    console.error("[api/ai/generate]", err);
    return corsJson(
      { error: "Failed to generate flashcards. Please try again." },
      { status: 500, request }
    );
  }
}
