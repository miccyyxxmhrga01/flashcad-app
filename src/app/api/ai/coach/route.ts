import { z } from "zod";
import {
  GeminiConfigError,
  GeminiRateLimitError,
  coachFlashcardAction,
} from "@/lib/ai/gemini";
import {
  corsForbidden,
  corsJson,
  corsOptions,
  isAllowedOrigin,
} from "@/lib/api/cors";
import { checkRateLimit } from "@/lib/api/rateLimit";

const MAX_COACH_BODY_BYTES = 16 * 1024;

const CoachBodySchema = z.object({
  action: z.enum(["hint", "explain", "mnemonic", "simplify", "to_cloze"]),
  front: z.string().trim().min(1).max(4000),
  back: z.string().trim().min(1).max(4000),
  sourceRef: z.string().trim().max(200).nullable().optional(),
});

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return corsForbidden();
  }

  const limited = checkRateLimit(request, "coach", {
    maxRequests: 25,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_COACH_BODY_BYTES) {
    return corsJson(
      { error: "Coach request payload too large." },
      { status: 413, request }
    );
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return corsJson({ error: "Invalid request body." }, { status: 400, request });
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_COACH_BODY_BYTES) {
    return corsJson(
      { error: "Coach request payload too large." },
      { status: 413, request }
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    return corsJson({ error: "Malformed JSON body." }, { status: 400, request });
  }

  try {
    const parsed = CoachBodySchema.safeParse(json);
    if (!parsed.success) {
      return corsJson(
        { error: "Invalid coach request payload." },
        { status: 400, request }
      );
    }

    const coach = await coachFlashcardAction(parsed.data);
    return corsJson(coach, { request });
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
    console.error("[api/ai/coach]", err);
    return corsJson(
      { error: "AI coach request failed. Please try again." },
      { status: 500, request }
    );
  }
}
