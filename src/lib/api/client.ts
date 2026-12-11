const API_URL_STORAGE_KEY = "flippyy-api-url";

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const custom = localStorage.getItem(API_URL_STORAGE_KEY)?.trim();
    if (custom) return custom.replace(/\/+$/, "");
  }
  const envUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "";
  return envUrl.replace(/\/+$/, "");
}

export function setCustomApiBaseUrl(url: string): void {
  if (typeof window === "undefined") return;
  const cleaned = url.trim().replace(/\/+$/, "");
  if (cleaned) {
    localStorage.setItem(API_URL_STORAGE_KEY, cleaned);
  } else {
    localStorage.removeItem(API_URL_STORAGE_KEY);
  }
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export async function testServerConnection(overrideBase?: string): Promise<{
  ok: boolean;
  geminiConfigured: boolean;
  model?: string;
  error?: string;
}> {
  const base = (overrideBase ?? getApiBaseUrl()).replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/health`, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, geminiConfigured: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      geminiConfigured?: boolean;
      model?: string;
    };
    return {
      ok: Boolean(data.ok),
      geminiConfigured: Boolean(data.geminiConfigured),
      model: data.model,
    };
  } catch (err) {
    return {
      ok: false,
      geminiConfigured: false,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
