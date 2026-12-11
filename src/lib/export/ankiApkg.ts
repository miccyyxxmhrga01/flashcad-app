import JSZip from "jszip";
import { db } from "@/lib/db/dexie";
import { convertLatexToAnkiMathJax, escapeHtml } from "@/lib/export/exporters";
import type { Deck, Flashcard } from "@/types/flippyy";

interface SqlJsDatabase {
  run: (sql: string, params?: unknown[]) => void;
  export: () => Uint8Array;
  close: () => void;
}

interface SqlJsModule {
  Database: new () => SqlJsDatabase;
}

declare global {
  interface Window {
    initSqlJs?: (config: { locateFile: (file: string) => string }) => Promise<SqlJsModule>;
  }
}

let sqlJsPromise: Promise<SqlJsModule> | null = null;

function loadSqlJs(): Promise<SqlJsModule> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Anki .apkg export runs in the browser."));
  }
  if (sqlJsPromise) return sqlJsPromise;

  sqlJsPromise = (async () => {
    if (!window.initSqlJs) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/sql-wasm.js";
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Failed to load /sql-wasm.js"));
        document.head.appendChild(script);
      });
    }

    if (!window.initSqlJs) {
      throw new Error("sql.js initializer unavailable.");
    }

    return window.initSqlJs({
      locateFile: () => "/sql-wasm.wasm",
    });
  })().catch((err) => {
    sqlJsPromise = null;
    throw err;
  });

  return sqlJsPromise;
}

function escapeAnkiHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, "<br>");
}

function simpleGuid(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fpy${Math.abs(h).toString(36)}${seed.slice(0, 6)}`;
}

function fieldChecksum(field: string): number {
  let hash = 0;
  for (let i = 0; i < field.length; i++) {
    hash = (hash * 31 + field.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export async function exportAnkiApkgBlob(
  deck: Deck,
  cards: Flashcard[]
): Promise<Blob> {
  const SQL = await loadSqlJs();
  const sqlDb = new SQL.Database();
  const zip = new JSZip();
  const mediaManifest: Record<string, string> = {};
  let mediaIndex = 0;

  const nowSec = Math.floor(Date.now() / 1000);
  const nowMs = Date.now();
  const deckId = Math.abs(fieldChecksum(deck.id)) + 1_700_000_000_000;
  const basicModelId = 1_700_000_100_001;
  const clozeModelId = 1_700_000_100_002;

  const modelsJson = {
    [basicModelId]: {
      id: basicModelId,
      name: "Flippyy Basic",
      type: 0,
      mod: nowSec,
      usn: -1,
      sortf: 0,
      did: deckId,
      tmpls: [
        {
          name: "Card 1",
          ord: 0,
          qfmt: "{{Front}}",
          afmt: "{{FrontSide}}<hr id=answer>{{Back}}",
          bqfmt: "",
          bafmt: "",
          did: null,
        },
      ],
      flds: [
        { name: "Front", ord: 0, sticky: false, rtl: false, font: "Arial", size: 20 },
        { name: "Back", ord: 1, sticky: false, rtl: false, font: "Arial", size: 20 },
      ],
      css: ".card { font-family: system-ui, sans-serif; font-size: 19px; text-align: center; color: #1C2333; background-color: #E8EDF5; }",
    },
    [clozeModelId]: {
      id: clozeModelId,
      name: "Flippyy Cloze",
      type: 1,
      mod: nowSec,
      usn: -1,
      sortf: 0,
      did: deckId,
      tmpls: [
        {
          name: "Cloze",
          ord: 0,
          qfmt: "{{cloze:Text}}",
          afmt: "{{cloze:Text}}<br><hr>{{Extra}}",
          bqfmt: "",
          bafmt: "",
          did: null,
        },
      ],
      flds: [
        { name: "Text", ord: 0, sticky: false, rtl: false, font: "Arial", size: 20 },
        { name: "Extra", ord: 1, sticky: false, rtl: false, font: "Arial", size: 20 },
      ],
      css: ".card { font-family: system-ui, sans-serif; font-size: 19px; text-align: center; color: #1C2333; background-color: #E8EDF5; } .cloze { font-weight: bold; color: #6366F1; }",
    },
  };

  const decksJson = {
    1: {
      id: 1,
      mod: nowSec,
      name: "Default",
      usn: -1,
      lrnToday: [0, 0],
      revToday: [0, 0],
      newToday: [0, 0],
      timeToday: [0, 0],
      collapsed: false,
      desc: "",
      dyn: 0,
      conf: 1,
    },
    [deckId]: {
      id: deckId,
      mod: nowSec,
      name: deck.title,
      usn: -1,
      lrnToday: [0, 0],
      revToday: [0, 0],
      newToday: [0, 0],
      timeToday: [0, 0],
      collapsed: false,
      desc: escapeAnkiHtml(deck.description || ""),
      dyn: 0,
      conf: 1,
    },
  };

  const dconfJson = {
    1: {
      id: 1,
      mod: 0,
      name: "Default",
      usn: 0,
      maxTaken: 60,
      autoplay: true,
      timer: 0,
      replayq: true,
      new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20 },
      rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, perDay: 200 },
      lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 },
    },
  };

  sqlDb.run(`
    CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
    CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
    CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
    CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
    CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
  `);

  sqlDb.run(
    `INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, -1, 0, ?, ?, ?, ?, '{}')`,
    [
      nowSec,
      nowMs,
      nowMs,
      JSON.stringify({ activeDecks: [deckId], curDeck: deckId }),
      JSON.stringify(modelsJson),
      JSON.stringify(decksJson),
      JSON.stringify(dconfJson),
    ]
  );

  const cachedMediaNames = new Map<string, string>();
  const activeCards = cards.filter((c) => !c.deletedAt && c.status === "approved");

  for (let i = 0; i < activeCards.length; i++) {
    const c = activeCards[i];
    const noteId = nowMs + i * 2 + 1;
    const cardId = nowMs + i * 2 + 2;
    const isCloze = c.cardType === "cloze";

    let imageHtml = "";
    if (c.occlusionImageId) {
      let exportedName = cachedMediaNames.get(c.occlusionImageId);
      if (!exportedName) {
        const mediaRow = await db.mediaBlobs.get(c.occlusionImageId);
        if (mediaRow) {
          const ext = mediaRow.mimeType.includes("svg")
            ? "svg"
            : mediaRow.mimeType.includes("png")
            ? "png"
            : "jpg";
          exportedName = `flippyy_${mediaIndex}.${ext}`;
          const bytes = new Uint8Array(await mediaRow.blob.arrayBuffer());
          zip.file(String(mediaIndex), bytes);
          mediaManifest[String(mediaIndex)] = exportedName;
          cachedMediaNames.set(c.occlusionImageId, exportedName);
          mediaIndex += 1;
        }
      }
      if (exportedName) {
        imageHtml = `<br><img src="${exportedName}">`;
      }
    }

    const rawFront = isCloze ? c.clozeText || c.front : c.front;
    const frontHtml = escapeAnkiHtml(convertLatexToAnkiMathJax(rawFront)) + imageHtml;
    const backHtml =
      escapeAnkiHtml(convertLatexToAnkiMathJax(c.back)) +
      (c.sourceRef ? `<br><small>Source: ${escapeAnkiHtml(c.sourceRef)}</small>` : "");

    const flds = `${frontHtml}\x1f${backHtml}`;
    const tagsStr = c.tags.length > 0 ? ` ${c.tags.join(" ")} ` : "";

    sqlDb.run(
      `INSERT INTO notes VALUES (?, ?, ?, ?, -1, ?, ?, 0, ?, 0, '')`,
      [
        noteId,
        simpleGuid(c.id),
        isCloze ? clozeModelId : basicModelId,
        nowSec,
        tagsStr,
        flds,
        fieldChecksum(frontHtml),
      ]
    );

    sqlDb.run(
      `INSERT INTO cards VALUES (?, ?, ?, 0, ?, -1, 0, 0, ?, 0, 0, ?, ?, 0, 0, 0, 0, '')`,
      [cardId, noteId, deckId, nowSec, i + 1, c.fsrs.reps, c.fsrs.lapses]
    );
  }

  const sqliteBytes = sqlDb.export();
  sqlDb.close();

  zip.file("collection.anki2", sqliteBytes);
  zip.file("media", JSON.stringify(mediaManifest));

  return zip.generateAsync({ type: "blob" });
}
