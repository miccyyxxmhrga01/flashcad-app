import { getDefaultGeminiModel } from "@/lib/ai/gemini";
import { corsJson, corsOptions } from "@/lib/api/cors";

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function GET(request: Request) {
  const origin = request.headers.get("origin");
  return corsJson(
    {
      ok: true,
      app: "flippyy",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: getDefaultGeminiModel(),
      timestamp: new Date().toISOString(),
    },
    { origin }
  );
}
