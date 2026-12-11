"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookOpen,
  Camera,
  CheckCircle2,
  FolderPlus,
  HardDriveDownload,
  Inbox,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { createDeck, db, softDeleteDeck } from "@/lib/db/dexie";
import { isCardDue } from "@/lib/fsrs/scheduler";
import { generateAndSaveToDexie } from "@/lib/ai/clientActions";
import { useSync } from "@/components/SyncProvider";
import {
  DECK_GRADIENTS,
  type DeckGradientPreset,
  type SubjectLens,
} from "@/types/flippyy";

type LibraryFilter = "all" | "due" | "stem" | "visual" | "general";

export default function LibraryPage() {
  const router = useRouter();
  const { online } = useSync();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [showNewDeck, setShowNewDeck] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newLens, setNewLens] = useState<SubjectLens>("auto");
  const [newGradient, setNewGradient] =
    useState<DeckGradientPreset>("indigo_sky");
  const [processingOutbox, setProcessingOutbox] = useState(false);
  const [outboxMsg, setOutboxMsg] = useState<string | null>(null);
  const [outboxErr, setOutboxErr] = useState<string | null>(null);

  const decks = useLiveQuery(
    () => db.decks.filter((d) => !d.deletedAt).reverse().sortBy("updatedAt"),
    []
  );
  const cards = useLiveQuery(
    () => db.cards.filter((c) => !c.deletedAt).toArray(),
    []
  );
  const outbox = useLiveQuery(() => db.outbox.toArray(), []) ?? [];

  const isHydrating = decks === undefined || cards === undefined;

  const statsByDeck = useMemo(() => {
    const map = new Map<
      string,
      { total: number; due: number; drafts: number; mastered: number }
    >();
    const now = new Date();
    for (const c of cards ?? []) {
      const cur = map.get(c.deckId) ?? {
        total: 0,
        due: 0,
        drafts: 0,
        mastered: 0,
      };
      if (c.status === "draft") {
        cur.drafts += 1;
      } else {
        cur.total += 1;
        if (isCardDue(c, now)) cur.due += 1;
        if (c.fsrs.state === 2 && c.fsrs.scheduled_days >= 7) {
          cur.mastered += 1;
        }
      }
      map.set(c.deckId, cur);
    }
    return map;
  }, [cards]);

  const { totalDue, totalCards } = useMemo(() => {
    let due = 0;
    let total = 0;
    for (const v of statsByDeck.values()) {
      due += v.due;
      total += v.total;
    }
    return { totalDue: due, totalCards: total };
  }, [statsByDeck]);

  const filteredDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (decks ?? []).filter((d) => {
      const st = statsByDeck.get(d.id);
      if (filter === "due" && (!st || st.due === 0)) return false;
      if (filter === "stem" && d.lens !== "stem") return false;
      if (filter === "visual" && d.lens !== "visual") return false;
      if (filter === "general" && d.lens !== "general" && d.lens !== "auto") {
        return false;
      }
      if (
        q &&
        !d.title.toLowerCase().includes(q) &&
        !d.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [decks, query, filter, statsByDeck]);

  const handleCreateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = await createDeck({
      title: newTitle,
      description: newDesc,
      lens: newLens,
      gradient: newGradient,
    });
    setNewTitle("");
    setNewDesc("");
    setShowNewDeck(false);
    router.push(`/deck?id=${encodeURIComponent(created.id)}`);
  };

  const handleProcessOutbox = async () => {
    if (!online || outbox.length === 0 || processingOutbox) return;
    setProcessingOutbox(true);
    setOutboxMsg(null);
    setOutboxErr(null);
    let processed = 0;
    let failed = 0;
    let lastDeckId = "";
    try {
      for (const item of outbox) {
        try {
          await db.outbox.update(item.id, { status: "processing", error: null });
          const res = await generateAndSaveToDexie({
            file: item.blob,
            fileName: item.fileName,
            mimeType: item.mimeType,
            deckId: item.deckId,
            newDeckTitle: item.newDeckTitle,
            lens: item.lens,
            density: item.density,
            maxCards: item.maxCards,
            keepOffline: item.keepOffline,
          });
          await db.outbox.delete(item.id);
          lastDeckId = res.deckId;
          processed += 1;
        } catch (err) {
          failed += 1;
          await db.outbox.update(item.id, {
            status: "failed",
            error: err instanceof Error ? err.message : "Generation failed",
          });
        }
      }
      if (processed > 0) {
        setOutboxMsg(
          `Generated cards from ${processed} queued item(s)${
            failed > 0 ? ` (${failed} failed — see details below)` : "."
          }`
        );
      }
      if (failed > 0 && processed === 0) {
        setOutboxErr(
          `Could not process ${failed} queued capture(s). Check the item error or dismiss it.`
        );
      }
      if (processed > 0 && failed === 0 && lastDeckId) {
        router.push(`/studio?deckId=${encodeURIComponent(lastDeckId)}&draft=1`);
      }
    } finally {
      setProcessingOutbox(false);
    }
  };

  const dueRingPct =
    totalCards > 0
      ? Math.max(8, Math.round(((totalCards - totalDue) / totalCards) * 100))
      : 100;

  return (
    <div className="space-y-5">
      {/* Compact Glass-Neumorphic App Dashboard Widget */}
      <section className="glass-neu rounded-[2rem] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 neu-pill rounded-full px-3 py-1 text-[11px] font-bold text-indigo-600 dark:text-sky-300 whitespace-nowrap w-fit">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Offline-Ready FSRS Library</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Ready to recall with <span className="gradient-text">Flippyy</span>
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md">
            Scan whiteboards, PDFs, slides, or Word docs. Decks and diagrams stay cached offline on this device.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
          {/* Due Today Glass Ring */}
          <div className="neu-inset rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
            <div className="relative h-12 w-12 flex items-center justify-center shrink-0">
              <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="17"
                  fill="none"
                  stroke="var(--neu-border)"
                  strokeWidth="4.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="17"
                  fill="none"
                  stroke="url(#flippyyHeroRing)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={`${(dueRingPct / 100) * 106.8} 106.8`}
                />
                <defs>
                  <linearGradient id="flippyyHeroRing" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#6366F1" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute text-xs font-extrabold">
                {isHydrating ? "–" : totalDue}
              </span>
            </div>
            <div className="text-left">
              <div className="text-xs font-extrabold">Due Now</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {isHydrating ? "Loading..." : `${totalCards} total cards`}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Link
              href="/create"
              className="neu-btn-gradient rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Camera className="h-4 w-4" />
              <span>Snap / Upload</span>
            </Link>
            <Link
              href="/study"
              className="neu-btn rounded-2xl px-4 py-2 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 text-emerald-500" />
              <span>{isHydrating ? "Study" : `Study (${totalDue})`}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Offline Outbox Banner */}
      {outbox.length > 0 && (
        <section className="glass-neu rounded-2xl p-4 space-y-3 border-l-4 border-amber-400">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="neu-inset rounded-xl p-2.5 text-amber-500">
                <Inbox className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold">
                  {outbox.length} queued capture{outbox.length === 1 ? "" : "s"} in Offline Outbox
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {online
                    ? "You're online—generate flashcards from your saved captures now."
                    : "Saved safely offline. Connect to internet to run Gemini AI generation."}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={!online || processingOutbox}
              onClick={handleProcessOutbox}
              className="neu-btn-gradient rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50 shrink-0"
            >
              {processingOutbox ? "Generating..." : "Process Outbox"}
            </button>
          </div>

          <div className="space-y-1.5">
            {outbox.map((item) => (
              <div
                key={item.id}
                className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{item.fileName}</div>
                  {item.error && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-300">
                      {item.error}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${item.fileName} from outbox`}
                  onClick={() => db.outbox.delete(item.id)}
                  className="neu-btn rounded-lg p-1.5 text-[var(--text-muted)] hover:text-rose-500 shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {outboxMsg && (
        <div className="neu-inset rounded-xl px-4 py-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
          {outboxMsg}
        </div>
      )}

      {outboxErr && (
        <div className="neu-inset rounded-xl px-4 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
          {outboxErr}
        </div>
      )}

      {/* Search & Horizontal Quick-Filter Strip */}
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search decks..."
              className="neu-input w-full rounded-2xl pl-10 pr-4 py-2.5 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowNewDeck((v) => !v)}
            className="neu-btn rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4 text-indigo-500" />
            <span>New Deck</span>
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              ["all", "All Decks"],
              ["due", "Due Now"],
              ["stem", "STEM & Code"],
              ["visual", "Visual Diagrams"],
              ["general", "General"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              data-active={filter === val}
              onClick={() => setFilter(val)}
              className="neu-pill rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline New Deck Form */}
      {showNewDeck && (
        <form
          onSubmit={handleCreateDeck}
          className="flippyy-reveal-up glass-neu rounded-3xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Deck title (e.g. Organic Chemistry)"
              className="neu-input rounded-xl px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional description"
              className="neu-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(Object.keys(DECK_GRADIENTS) as DeckGradientPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNewGradient(preset)}
                  style={{ background: DECK_GRADIENTS[preset].css }}
                  aria-label={DECK_GRADIENTS[preset].label}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    newGradient === preset ? "ring-2 ring-indigo-500 scale-110" : "opacity-75"
                  }`}
                />
              ))}
              <select
                value={newLens}
                onChange={(e) => setNewLens(e.target.value as SubjectLens)}
                className="neu-input rounded-xl px-3 py-1.5 text-xs font-medium ml-2"
              >
                <option value="auto">Auto Lens</option>
                <option value="general">General</option>
                <option value="stem">STEM & Code</option>
                <option value="visual">Visual Diagrams</option>
                <option value="language">Language</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNewDeck(false)}
                className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="neu-btn-gradient rounded-xl px-4 py-2 text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Deck</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Decks Grid */}
      {isHydrating ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1].map((idx) => (
            <div key={idx} className="glass-neu rounded-3xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 flex-1">
                  <div className="glass-skeleton h-2 w-12 rounded-full" />
                  <div className="glass-skeleton h-5 w-2/3 rounded-lg" />
                  <div className="glass-skeleton h-3.5 w-full rounded-lg" />
                </div>
                <div className="glass-skeleton h-12 w-12 rounded-full shrink-0" />
              </div>
              <div className="flex gap-2">
                <div className="glass-skeleton h-6 w-16 rounded-full" />
                <div className="glass-skeleton h-6 w-16 rounded-full" />
              </div>
              <div className="glass-skeleton h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredDecks.length === 0 ? (
        <div className="neu-inset rounded-[1.75rem] p-10 text-center space-y-3">
          <BookOpen className="h-9 w-9 mx-auto text-indigo-400" />
          <div className="text-base font-bold">No decks match yet</div>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            Upload a lecture slide deck, PDF, or snap a quick photo to build your first Flippyy deck.
          </p>
          <Link
            href="/create"
            className="neu-btn-gradient inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold mt-2"
          >
            <Camera className="h-4 w-4" />
            <span>Create From Document</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredDecks.map((deck, idx) => {
            const st = statsByDeck.get(deck.id) ?? {
              total: 0,
              due: 0,
              drafts: 0,
              mastered: 0,
            };
            const masteryPct =
              st.total > 0 ? Math.round((st.mastered / st.total) * 100) : 0;
            const grad = DECK_GRADIENTS[deck.gradient] ?? DECK_GRADIENTS.indigo_sky;

            return (
              <article
                key={deck.id}
                style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                className="flippyy-stagger-item glass-neu rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/deck?id=${encodeURIComponent(deck.id)}`}
                      className="flex-1 min-w-0 group"
                    >
                      <div
                        className="h-2 w-12 rounded-full mb-2.5"
                        style={{ background: grad.css }}
                      />
                      <h2 className="text-base font-extrabold leading-snug group-hover:text-indigo-500 transition-colors">
                        {deck.title}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1">
                        {deck.description || `${st.total} flashcards`}
                      </p>
                    </Link>

                    <div
                      className="relative h-12 w-12 shrink-0 flex items-center justify-center"
                      title={`${masteryPct}% mastered`}
                    >
                      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 44 44">
                        <circle
                          cx="22"
                          cy="22"
                          r="17"
                          fill="none"
                          stroke="var(--neu-border)"
                          strokeWidth="4.5"
                        />
                        <circle
                          cx="22"
                          cy="22"
                          r="17"
                          fill="none"
                          stroke={grad.from}
                          strokeWidth="4.5"
                          strokeLinecap="round"
                          strokeDasharray={`${(masteryPct / 100) * 106.8} 106.8`}
                        />
                      </svg>
                      <span className="absolute text-[10px] font-extrabold">
                        {masteryPct}%
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="neu-pill rounded-full px-2.5 py-1 text-[var(--text-secondary)]">
                      {st.total} cards
                    </span>
                    {st.due > 0 ? (
                      <span className="neu-pill rounded-full px-2.5 py-1 text-indigo-600 dark:text-sky-300">
                        {st.due} due
                      </span>
                    ) : (
                      <span className="neu-pill rounded-full px-2.5 py-1 text-emerald-600 dark:text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        Caught up
                      </span>
                    )}
                    {st.drafts > 0 && (
                      <Link
                        href={`/studio?deckId=${encodeURIComponent(deck.id)}&draft=1`}
                        className="neu-pill rounded-full px-2.5 py-1 text-amber-600 dark:text-amber-300"
                      >
                        {st.drafts} drafts
                      </Link>
                    )}
                    <span
                      title="Cached locally for offline study"
                      className="neu-pill rounded-full px-2 py-1 text-[var(--text-muted)] flex items-center gap-1 ml-auto"
                    >
                      <HardDriveDownload className="h-3 w-3" />
                      <span>Offline</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Link
                    href={`/study?deckId=${encodeURIComponent(deck.id)}`}
                    className="neu-btn-gradient flex-1 rounded-xl py-2.5 text-center text-xs font-bold"
                  >
                    {st.due > 0 ? `Study (${st.due})` : "Review / Cram"}
                  </Link>
                  <Link
                    href={`/deck?id=${encodeURIComponent(deck.id)}`}
                    className="neu-btn rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${deck.title}`}
                    onClick={() => {
                      if (confirm(`Delete "${deck.title}"?`)) {
                        softDeleteDeck(deck.id);
                      }
                    }}
                    className="neu-btn rounded-xl p-2.5 text-[var(--text-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
