import {
  GeminiConfigError,
  GeminiRateLimitError,
  extractDocumentOutline,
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

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return corsForbidden();
  }

  const limited = checkRateLimit(request, "outline", {
    maxRequests: 12,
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
      (file instanceof File ? file.name : "document.pdf");
    const fileName = sanitizeFileName(rawName);

    const mediaInfo = resolveMediaInfo(fileName, file.type);
    if (!mediaInfo) {
      return corsJson(
        { error: `Unsupported file type for "${fileName}".` },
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

    const outline = await extractDocumentOutline({
      file,
      fileName,
      mimeType: mediaInfo.mimeType,
      category: mediaInfo.category,
    });

    return corsJson({ outline }, { request });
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
    console.error("[api/ai/outline]", err);
    return corsJson(
      { error: "Failed to scan document outline. Please try again." },
      { status: 500, request }
    );
  }
}
