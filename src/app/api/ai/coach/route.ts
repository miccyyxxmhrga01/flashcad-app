import { z } from "zod";
import {
  GeminiConfigError,
  GeminiRateLimitError,
  coachFlashcardAction,
} from "@/lib/ai/gemini";
import { corsJson, corsOptions } from "@/lib/api/cors";

const CoachBodySchema = z.object({
  action: z.enum(["hint", "explain", "mnemonic", "simplify", "to_cloze"]),
  front: z.string().min(1),
  back: z.string().min(1),
  sourceRef: z.string().nullable().optional(),
});

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  try {
    const json = await request.json();
    const parsed = CoachBodySchema.safeParse(json);
    if (!parsed.success) {
      return corsJson({ error: "Invalid coach request payload." }, { status: 400, origin });
    }

    const coach = await coachFlashcardAction(parsed.data);
    return corsJson(coach, { origin });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      return corsJson({ error: err.message, code: "MISSING_API_KEY" }, { status: 503, origin });
    }
    if (err instanceof GeminiRateLimitError) {
      return corsJson({ error: err.message, code: "RATE_LIMIT" }, { status: 429, origin });
    }
    const message = err instanceof Error ? err.message : "AI coach request failed.";
    return corsJson({ error: message }, { status: 500, origin });
  }
}
