import {
  GeminiConfigError,
  GeminiRateLimitError,
  extractDocumentOutline,
} from "@/lib/ai/gemini";
import { resolveMediaInfo } from "@/lib/ai/mime";
import { corsJson, corsOptions } from "@/lib/api/cors";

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
      (file instanceof File ? file.name : "document.pdf");

    const mediaInfo = resolveMediaInfo(fileName, file.type);
    if (!mediaInfo) {
      return corsJson(
        { error: `Unsupported file type for "${fileName}".` },
        { status: 400, origin }
      );
    }

    const outline = await extractDocumentOutline({
      file,
      fileName,
      mimeType: mediaInfo.mimeType,
      category: mediaInfo.category,
    });

    return corsJson({ outline }, { origin });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      return corsJson({ error: err.message, code: "MISSING_API_KEY" }, { status: 503, origin });
    }
    if (err instanceof GeminiRateLimitError) {
      return corsJson({ error: err.message, code: "RATE_LIMIT" }, { status: 429, origin });
    }
    const message = err instanceof Error ? err.message : "Failed to extract outline.";
    return corsJson({ error: message }, { status: 500, origin });
  }
}
