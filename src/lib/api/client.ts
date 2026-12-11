import { Capacitor } from "@capacitor/core";

const API_URL_STORAGE_KEY = "flippyy-api-url";

const LOCAL_OR_LAN_HOST_REGEX =
  /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;

export function validateApiBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid URL (e.g. https://your-flippyy.vercel.app).");
  }

  if (parsed.username || parsed.password) {
    throw new Error("API URL cannot include embedded credentials.");
  }

  const isLocalOrLan = LOCAL_OR_LAN_HOST_REGEX.test(parsed.hostname);
  if (parsed.protocol === "https:") {
    return parsed.origin;
  }
  if (parsed.protocol === "http:" && isLocalOrLan) {
    return parsed.origin;
  }

  throw new Error(
    "Public AI server URLs must use HTTPS (HTTP is only allowed for localhost or LAN IPs)."
  );
}

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const custom = localStorage.getItem(API_URL_STORAGE_KEY)?.trim();
    if (custom) {
      try {
        return validateApiBaseUrl(custom);
      } catch {
        return "";
      }
    }
  }
  const envUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "";
  if (!envUrl) return "";
  try {
    return validateApiBaseUrl(envUrl);
  } catch {
    return "";
  }
}

export function setCustomApiBaseUrl(url: string): string {
  if (typeof window === "undefined") return "";
  const validated = validateApiBaseUrl(url);
  if (validated) {
    localStorage.setItem(API_URL_STORAGE_KEY, validated);
  } else {
    localStorage.removeItem(API_URL_STORAGE_KEY);
  }
  return validated;
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (Capacitor.isNativePlatform() && !base) {
    throw new Error(
      "AI Server Endpoint is not set. Open Settings → AI Server Endpoint and enter your deployed Vercel URL (or local server IP)."
    );
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export async function parseApiJson<T>(res: Response): Promise<T> {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }
  const text = await res.text();
  if (res.status === 413) {
    throw new Error("File is too large for serverless upload (try under 4 MB on Vercel or scan a smaller page range).");
  }
  throw new Error(
    text && text.length < 180
      ? text
      : `Unexpected server response (HTTP ${res.status}). Check your AI Server Endpoint in Settings.`
  );
}

export async function testServerConnection(overrideBase?: string): Promise<{
  ok: boolean;
  geminiConfigured?: boolean;
  model?: string;
  error?: string;
}> {
  let base = "";
  try {
    base = overrideBase !== undefined ? validateApiBaseUrl(overrideBase) : getApiBaseUrl();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid URL",
    };
  }

  try {
    const res = await fetch(`${base}/api/health`, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await parseApiJson<{
      ok?: boolean;
      geminiConfigured?: boolean;
      model?: string;
    }>(res);
    return {
      ok: Boolean(data.ok),
      geminiConfigured: data.geminiConfigured,
      model: data.model,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
