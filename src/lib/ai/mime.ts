export type MediaCategory = "image" | "document";

export interface ResolvedMediaInfo {
  mimeType: string;
  category: MediaCategory;
  kind: "pdf" | "pptx" | "docx" | "image" | "other";
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB server ceiling
export const VERCEL_RECOMMENDED_BYTES = 4 * 1024 * 1024; // 4 MB safe serverless payload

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

const RASTER_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const ZIP_CONTAINER_MIMES = new Set([
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.oasis.opendocument.text",
]);

const OLE2_MIMES = new Set([
  "application/vnd.ms-powerpoint",
  "application/msword",
]);

export function resolveMediaInfo(
  fileName: string,
  providedMime?: string | null
): ResolvedMediaInfo | null {
  const normalizedMime = (providedMime || "").toLowerCase().trim();
  if (normalizedMime === "image/svg+xml") {
    return null;
  }

  const lowerName = fileName.toLowerCase().trim();
  const dotIdx = lowerName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }

  if (RASTER_IMAGE_MIMES.has(normalizedMime)) {
    return {
      mimeType: normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime,
      category: "image",
      kind: "image",
    };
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

export async function verifyFileMagicBytes(
  file: Blob,
  expectedMime: string
): Promise<boolean> {
  if (file.size === 0) return false;
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (header.length < 4) return false;

  if (expectedMime === "application/pdf") {
    return (
      header[0] === 0x25 &&
      header[1] === 0x50 &&
      header[2] === 0x44 &&
      header[3] === 0x46 &&
      header[4] === 0x2d
    );
  }

  if (expectedMime === "image/png") {
    return (
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    );
  }

  if (expectedMime === "image/jpeg") {
    return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }

  if (expectedMime === "image/webp") {
    return (
      header.length >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50
    );
  }

  if (expectedMime === "image/heic" || expectedMime === "image/heif") {
    return (
      header.length >= 8 &&
      header[4] === 0x66 &&
      header[5] === 0x74 &&
      header[6] === 0x79 &&
      header[7] === 0x70
    );
  }

  if (ZIP_CONTAINER_MIMES.has(expectedMime)) {
    return header[0] === 0x50 && header[1] === 0x4b && header[2] === 0x03 && header[3] === 0x04;
  }

  if (OLE2_MIMES.has(expectedMime)) {
    return (
      header.length >= 8 &&
      header[0] === 0xd0 &&
      header[1] === 0xcf &&
      header[2] === 0x11 &&
      header[3] === 0xe0 &&
      header[4] === 0xa1 &&
      header[5] === 0xb1 &&
      header[6] === 0x1a &&
      header[7] === 0xe1
    );
  }

  return false;
}

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\r\n\t"'`\\<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 120) || "upload";
}

export const SUPPORTED_FILE_ACCEPT =
  ".pdf,.pptx,.ppt,.odp,.docx,.doc,.odt,image/png,image/jpeg,image/webp,image/heic,image/heif";
