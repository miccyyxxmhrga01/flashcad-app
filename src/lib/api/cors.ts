import { NextResponse } from "next/server";

const ALLOWED_ORIGINS = new Set([
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

export function buildCorsHeaders(origin?: string | null): Record<string, string> {
  const allowOrigin =
    origin && (ALLOWED_ORIGINS.has(origin) || origin.startsWith("http://192.168.") || origin.startsWith("http://10."))
      ? origin
      : "*";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}

export function corsJson(
  data: unknown,
  init?: { status?: number; origin?: string | null }
): NextResponse {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: buildCorsHeaders(init?.origin),
  });
}

export function corsOptions(request: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(request.headers.get("origin")),
  });
}
