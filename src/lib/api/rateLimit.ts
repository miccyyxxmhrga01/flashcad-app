import { NextResponse } from "next/server";
import { buildCorsHeaders } from "@/lib/api/cors";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
const MAX_TRACKED_KEYS = 2000;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function checkRateLimit(
  request: Request,
  routeKey: string,
  options: { maxRequests: number; windowMs: number }
): NextResponse | null {
  const now = Date.now();
  const key = `${routeKey}:${getClientIp(request)}`;

  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [k, entry] of buckets) {
      if (
        entry.timestamps.length === 0 ||
        now - entry.timestamps[entry.timestamps.length - 1] > options.windowMs
      ) {
        buckets.delete(k);
      }
    }
  }

  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < options.windowMs);

  if (entry.timestamps.length >= options.maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((options.windowMs - (now - oldest)) / 1000)
    );
    buckets.set(key, entry);
    return NextResponse.json(
      {
        error: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
        code: "RATE_LIMIT",
      },
      {
        status: 429,
        headers: {
          ...buildCorsHeaders(request),
          "Retry-After": String(retryAfterSec),
        },
      }
    );
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);
  return null;
}
