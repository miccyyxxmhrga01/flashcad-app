"use client";

import React, { useState } from "react";
import { Check, Download, FileCode2, FileSpreadsheet, Package, Send, X } from "lucide-react";
import {
  buildAnkiTsv,
  buildCsv,
  buildMarkdown,
  downloadOrShareBlob,
  pushDeckToAnkiConnect,
} from "@/lib/export/exporters";
import { exportAnkiApkgBlob } from "@/lib/export/ankiApkg";
import type { Deck, Flashcard } from "@/types/flippyy";

interface ExportModalProps {
  deck: Deck;
  cards: Flashcard[];
  onClose: () => void;
}

export function ExportModal({ deck, cards, onClose }: ExportModalProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ankiEndpoint, setAnkiEndpoint] = useState("http://127.0.0.1:8765");

  const safeSlug = deck.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "flippyy-deck";

  const activeCount = cards.filter((c) => !c.deletedAt && c.status === "approved").length;

  const runExport = async (kind: "apkg" | "tsv" | "csv" | "md" | "ankiconnect") => {
    setBusy(kind);
    setStatusMsg(null);
    setErrorMsg(null);

    try {
      if (kind === "apkg") {
        const blob = await exportAnkiApkgBlob(deck, cards);
        await downloadOrShareBlob(
          `${safeSlug}.apkg`,
          blob,
          "application/octet-stream"
        );
        setStatusMsg(`Exported ${safeSlug}.apkg (${activeCount} cards).`);
      } else if (kind === "tsv") {
        await downloadOrShareBlob(
          `${safeSlug}-anki.txt`,
          buildAnkiTsv(deck, cards),
          "text/tab-separated-values;charset=utf-8"
        );
        setStatusMsg(`Exported Anki TSV (${activeCount} cards).`);
      } else if (kind === "csv") {
        await downloadOrShareBlob(
          `${safeSlug}.csv`,
          buildCsv(cards),
          "text/csv;charset=utf-8"
        );
        setStatusMsg(`Exported CSV (${activeCount} cards).`);
      } else if (kind === "md") {
        await downloadOrShareBlob(
          `${safeSlug}.md`,
          buildMarkdown(deck, cards),
          "text/markdown;charset=utf-8"
        );
        setStatusMsg(`Exported Markdown (${activeCount} cards).`);
      } else if (kind === "ankiconnect") {
        const res = await pushDeckToAnkiConnect(deck, cards, ankiEndpoint);
        setStatusMsg(
          `Pushed to AnkiConnect: ${res.added} added${res.failed ? `, ${res.failed} skipped/duplicates` : ""}.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="flippyy-sheet-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/45 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flippyy-sheet-panel glass-neu w-full max-w-lg max-h-[85dvh] overflow-y-auto scroll-contain rounded-t-[2rem] sm:rounded-[1.75rem] p-6 space-y-5"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden mx-auto h-1.5 w-12 rounded-full bg-[var(--neu-border)] -mt-2 mb-1" />
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Export Deck</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {deck.title} • {activeCount} approved cards (works offline)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="neu-btn rounded-full p-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy !== null || activeCount === 0}
            onClick={() => runExport("apkg")}
            className="neu-btn-gradient rounded-2xl p-4 text-left flex items-start gap-3 disabled:opacity-50"
          >
            <Package className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">
                {busy === "apkg" ? "Packing..." : "Anki Package (.apkg)"}
              </div>
              <div className="text-xs opacity-90">
                Includes images, Cloze & MathJax
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busy !== null || activeCount === 0}
            onClick={() => runExport("tsv")}
            className="neu-btn rounded-2xl p-4 text-left flex items-start gap-3 disabled:opacity-50"
          >
            <Download className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">Anki TSV (.txt)</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Tab-separated with tags
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busy !== null || activeCount === 0}
            onClick={() => runExport("csv")}
            className="neu-btn rounded-2xl p-4 text-left flex items-start gap-3 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">CSV Spreadsheet</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Excel, Quizlet & Sheets
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busy !== null || activeCount === 0}
            onClick={() => runExport("md")}
            className="neu-btn rounded-2xl p-4 text-left flex items-start gap-3 disabled:opacity-50"
          >
            <FileCode2 className="h-5 w-5 text-sky-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">Markdown (.md)</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Obsidian & Notion ready
              </div>
            </div>
          </button>
        </div>

        <div className="neu-inset rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Live Push via AnkiConnect (Desktop Anki open)
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              value={ankiEndpoint}
              onChange={(e) => setAnkiEndpoint(e.target.value)}
              className="neu-input flex-1 rounded-xl px-3 py-2 text-sm"
              placeholder="http://127.0.0.1:8765"
            />
            <button
              type="button"
              disabled={busy !== null || activeCount === 0}
              onClick={() => runExport("ankiconnect")}
              className="neu-btn rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
            >
              <Send className="h-3.5 w-3.5 text-indigo-500" />
              <span>{busy === "ankiconnect" ? "Pushing..." : "Push"}</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="neu-inset rounded-xl px-3.5 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-300 flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="neu-inset rounded-xl px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
