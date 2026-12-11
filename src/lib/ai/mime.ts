export type MediaCategory = "image" | "document";

export interface ResolvedMediaInfo {
  mimeType: string;
  category: MediaCategory;
  kind: "pdf" | "pptx" | "docx" | "image" | "other";
}

const EXTENSION_MIME_MAP: Record<string, ResolvedMediaInfo> = {
  ".pdf": { mimeType: "application/pdf", category: "document", kind: "pdf" },
  ".pptx": {
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    category: "document",
    kind: "pptx",
  },
  ".ppt": {
    mimeType: "application/vnd.ms-powerpoint",
    category: "document",
    kind: "pptx",
  },
  ".odp": {
    mimeType: "application/vnd.oasis.opendocument.presentation",
    category: "document",
    kind: "pptx",
  },
  ".docx": {
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    category: "document",
    kind: "docx",
  },
  ".doc": { mimeType: "application/msword", category: "document", kind: "docx" },
  ".odt": {
    mimeType: "application/vnd.oasis.opendocument.text",
    category: "document",
    kind: "docx",
  },
  ".xlsx": {
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    category: "document",
    kind: "other",
  },
  ".png": { mimeType: "image/png", category: "image", kind: "image" },
  ".jpg": { mimeType: "image/jpeg", category: "image", kind: "image" },
  ".jpeg": { mimeType: "image/jpeg", category: "image", kind: "image" },
  ".webp": { mimeType: "image/webp", category: "image", kind: "image" },
  ".heic": { mimeType: "image/heic", category: "image", kind: "image" },
  ".heif": { mimeType: "image/heif", category: "image", kind: "image" },
};

export function resolveMediaInfo(
  fileName: string,
  providedMime?: string | null
): ResolvedMediaInfo | null {
  const lowerName = fileName.toLowerCase().trim();
  const dotIdx = lowerName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }

  const normalizedMime = (providedMime || "").toLowerCase().trim();
  if (normalizedMime.startsWith("image/")) {
    return { mimeType: normalizedMime, category: "image", kind: "image" };
  }
  if (normalizedMime === "application/pdf") {
    return { mimeType: normalizedMime, category: "document", kind: "pdf" };
  }
  if (
    normalizedMime ===
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    return { mimeType: normalizedMime, category: "document", kind: "pptx" };
  }
  if (
    normalizedMime ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return { mimeType: normalizedMime, category: "document", kind: "docx" };
  }

  return null;
}

export const SUPPORTED_FILE_ACCEPT =
  ".pdf,.pptx,.ppt,.odp,.docx,.doc,.odt,image/*";
