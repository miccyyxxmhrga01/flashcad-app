import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { stripClozeAnswers } from "@/lib/cards/cloze";
import type { Deck, Flashcard } from "@/types/flippyy";

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function convertLatexToAnkiMathJax(text: string): string {
  const withBlocks = text.replace(
    /\$\$([\s\S]+?)\$\$/g,
    (_, expr: string) => `\\[${expr.trim()}\\]`
  );
  return withBlocks.replace(
    /\$([^$\n]+?)\$/g,
    (_, expr: string) => `\\(${expr.trim()}\\)`
  );
}

function neutralizeSpreadsheetFormula(val: string): string {
  if (/^[\s]*[=+\-@\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

function escapeCsvCell(val: string): string {
  const safe = neutralizeSpreadsheetFormula(val);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeTsvCell(val: string): string {
  return escapeHtml(val).replace(/\t/g, "  ").replace(/\r?\n/g, "<br>");
}

function sanitizeSingleLine(val: string): string {
  return val.replace(/[\r\n\t]/g, " ").trim();
}

export function buildAnkiTsv(deck: Deck, cards: Flashcard[]): string {
  const lines = [
    "#separator:tab",
    "#html:true",
    "#tags column:4",
    `#deck:${sanitizeSingleLine(deck.title) || "Flippyy Deck"}`,
  ];

  for (const card of cards) {
    if (card.deletedAt || card.status !== "approved") continue;
    const rawFront =
      card.cardType === "cloze" ? card.clozeText || card.front : card.front;
    const front = escapeTsvCell(convertLatexToAnkiMathJax(rawFront));
    const backBody = escapeTsvCell(convertLatexToAnkiMathJax(card.back));
    const back = card.sourceRef
      ? `${backBody}<br><br><small>Source: ${escapeHtml(card.sourceRef)}</small>`
      : backBody;
    const noteType = card.cardType === "cloze" ? "Cloze" : "Basic";
    const safeTags = card.tags
      .map((t) => sanitizeSingleLine(t).replace(/\s+/g, "_"))
      .filter(Boolean);
    const tags = [...safeTags, `flippyy_${noteType.toLowerCase()}`].join(" ");
    lines.push(`${front}\t${back}\t${noteType}\t${tags}`);
  }

  return lines.join("\n");
}

export function buildCsv(cards: Flashcard[]): string {
  const header = ["Type", "Front", "Back", "Hint", "Source", "Tags"].join(",");
  const rows = cards
    .filter((c) => !c.deletedAt && c.status === "approved")
    .map((c) =>
      [
        c.cardType,
        c.cardType === "cloze" ? c.clozeText || c.front : c.front,
        c.back,
        c.hint || "",
        c.sourceRef || "",
        c.tags.join("; "),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  return [header, ...rows].join("\n");
}

export function buildMarkdown(deck: Deck, cards: Flashcard[]): string {
  const lines: string[] = [
    `# ${deck.title}`,
    "",
    deck.description ? `> ${deck.description}` : "",
    "",
  ];

  const active = cards.filter((c) => !c.deletedAt && c.status === "approved");
  active.forEach((card, idx) => {
    const front =
      card.cardType === "cloze"
        ? stripClozeAnswers(card.clozeText || card.front)
        : card.front;
    lines.push(`## ${idx + 1}. ${front}`);
    lines.push("");
    lines.push(card.back);
    if (card.sourceRef) {
      lines.push("");
      lines.push(`*Source: ${card.sourceRef}*`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  });

  return lines.join("\n");
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function sanitizeExportFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() || "flippyy-export";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_") || "flippyy-export";
}

export async function downloadOrShareBlob(
  fileName: string,
  content: Blob | string,
  mimeType: string
): Promise<void> {
  const safeName = sanitizeExportFileName(fileName);
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    const saved = await Filesystem.writeFile({
      path: safeName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: safeName,
      url: saved.uri,
      dialogTitle: `Export ${safeName}`,
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function validateAnkiConnectEndpoint(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error("Invalid AnkiConnect URL.");
  }
  const isLocalHost =
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "[::1]";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocalHost)) {
    throw new Error("AnkiConnect endpoint must target localhost/127.0.0.1 or use HTTPS.");
  }
  return parsed.origin;
}

export async function pushDeckToAnkiConnect(
  deck: Deck,
  cards: Flashcard[],
  endpoint = "http://127.0.0.1:8765"
): Promise<{ added: number; failed: number }> {
  const safeEndpoint = validateAnkiConnectEndpoint(endpoint);
  const active = cards.filter((c) => !c.deletedAt && c.status === "approved");

  const createRes = await fetch(safeEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "createDeck",
      version: 6,
      params: { deck: sanitizeSingleLine(deck.title) || "Flippyy Deck" },
    }),
  });
  if (!createRes.ok) {
    throw new Error(`AnkiConnect HTTP ${createRes.status}`);
  }

  const notes = active.map((c) => {
    const isCloze = c.cardType === "cloze";
    const front = escapeHtml(
      convertLatexToAnkiMathJax(isCloze ? c.clozeText || c.front : c.front)
    ).replace(/\r?\n/g, "<br>");
    const back = escapeHtml(convertLatexToAnkiMathJax(c.back)).replace(
      /\r?\n/g,
      "<br>"
    );
    return {
      deckName: sanitizeSingleLine(deck.title) || "Flippyy Deck",
      modelName: isCloze ? "Cloze" : "Basic",
      fields: isCloze ? { Text: front, Extra: back } : { Front: front, Back: back },
      tags: ["flippyy", ...c.tags.map((t) => sanitizeSingleLine(t).replace(/\s+/g, "_"))],
    };
  });

  const res = await fetch(safeEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "addNotes",
      version: 6,
      params: { notes },
    }),
  });
  if (!res.ok) {
    throw new Error(`AnkiConnect HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    result?: Array<number | null>;
    error?: string | null;
  };
  if (payload.error) {
    throw new Error(payload.error);
  }
  const results = payload.result || [];
  const added = results.filter((id) => id !== null).length;
  return { added, failed: results.length - added };
}
