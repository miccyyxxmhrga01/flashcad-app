import { NextResponse } from "next/server";

const STATIC_TRUSTED_ORIGINS = new Set([
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

const DEV_LAN_ORIGIN_REGEX =
  /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function getConfiguredOrigins(): Set<string> {
  const set = new Set(STATIC_TRUSTED_ORIGINS);
  if (process.env.VERCEL_URL) {
    set.add(`https://${process.env.VERCEL_URL.trim()}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    set.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
  }
  const extra = process.env.ALLOWED_ORIGINS || "";
  for (const raw of extra.split(",")) {
    const trimmed = raw.trim().replace(/\/+$/, "");
    if (trimmed) set.add(trimmed);
  }
  return set;
}

export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Same-origin / non-browser native requests

  try {
    const parsedOrigin = new URL(origin);
    const reqHost = request.headers.get("host");
    if (reqHost && parsedOrigin.host === reqHost) {
      return true;
    }
  } catch {
    return false;
  }

  if (getConfiguredOrigins().has(origin)) return true;

  if (process.env.NODE_ENV !== "production" && DEV_LAN_ORIGIN_REGEX.test(origin)) {
    return true;
  }

  return false;
}

export function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };

  if (origin && isAllowedOrigin(request)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

export function corsJson(
  data: unknown,
  init: { status?: number; request: Request }
): NextResponse {
  return NextResponse.json(data, {
    status: init.status ?? 200,
    headers: buildCorsHeaders(init.request),
  });
}

export function corsForbidden(): NextResponse {
  return NextResponse.json(
    { error: "Origin not allowed." },
    { status: 403, headers: { Vary: "Origin" } }
  );
}

export function corsOptions(request: Request): NextResponse {
  if (!isAllowedOrigin(request)) {
    return corsForbidden();
  }
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(request),
  });
}
