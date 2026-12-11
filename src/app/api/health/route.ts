import { getDefaultGeminiModel } from "@/lib/ai/gemini";
import {
  corsForbidden,
  corsJson,
  corsOptions,
  isAllowedOrigin,
} from "@/lib/api/cors";

export async function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function GET(request: Request) {
  if (!isAllowedOrigin(request)) {
    return corsForbidden();
  }

  const isProd = process.env.NODE_ENV === "production";
  return corsJson(
    {
      ok: true,
      app: "flippyy",
      ...(isProd
        ? {}
        : {
            geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
            model: getDefaultGeminiModel(),
          }),
      timestamp: new Date().toISOString(),
    },
    { request }
  );
}
