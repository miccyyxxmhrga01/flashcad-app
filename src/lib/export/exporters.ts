import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { stripClozeAnswers } from "@/lib/cards/cloze";
import type { Deck, Flashcard } from "@/types/flippyy";

export function convertLatexToAnkiMathJax(text: string): string {
  // Replace block $$...$$ before inline $...$
  const withBlocks = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => `\\[${expr.trim()}\\]`);
  return withBlocks.replace(/\$([^$\n]+?)\$/g, (_, expr: string) => `\\(${expr.trim()}\\)`);
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function escapeTsvCell(val: string): string {
  return val.replace(/\t/g, "  ").replace(/\r?\n/g, "<br>");
}

export function buildAnkiTsv(deck: Deck, cards: Flashcard[]): string {
  const lines = [
    "#separator:tab",
    "#html:true",
    "#tags column:4",
    `#deck:${deck.title}`,
  ];

  for (const card of cards) {
    if (card.deletedAt || card.status !== "approved") continue;
    const rawFront =
      card.cardType === "cloze" ? card.clozeText || card.front : card.front;
    const front = escapeTsvCell(convertLatexToAnkiMathJax(rawFront));
    const back = escapeTsvCell(
      convertLatexToAnkiMathJax(
        card.sourceRef ? `${card.back}\n\n<small>Source: ${card.sourceRef}</small>` : card.back
      )
    );
    const noteType = card.cardType === "cloze" ? "Cloze" : "Basic";
    const tags = [...card.tags, `flippyy_${noteType.toLowerCase()}`].join(" ");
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

export async function downloadOrShareBlob(
  fileName: string,
  content: Blob | string,
  mimeType: string
): Promise<void> {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: fileName,
      url: saved.uri,
      dialogTitle: `Export ${fileName}`,
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function pushDeckToAnkiConnect(
  deck: Deck,
  cards: Flashcard[],
  endpoint = "http://127.0.0.1:8765"
): Promise<{ added: number; failed: number }> {
  const active = cards.filter((c) => !c.deletedAt && c.status === "approved");

  await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "createDeck",
      version: 6,
      params: { deck: deck.title },
    }),
  });

  const notes = active.map((c) => {
    const isCloze = c.cardType === "cloze";
    const front = convertLatexToAnkiMathJax(
      isCloze ? c.clozeText || c.front : c.front
    );
    const back = convertLatexToAnkiMathJax(c.back);
    return {
      deckName: deck.title,
      modelName: isCloze ? "Cloze" : "Basic",
      fields: isCloze ? { Text: front, Extra: back } : { Front: front, Back: back },
      tags: ["flippyy", ...c.tags],
    };
  });

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "addNotes",
      version: 6,
      params: { notes },
    }),
  });

  const payload = (await res.json()) as { result?: Array<number | null>; error?: string | null };
  if (payload.error) {
    throw new Error(payload.error);
  }
  const results = payload.result || [];
  const added = results.filter((id) => id !== null).length;
  return { added, failed: results.length - added };
}
