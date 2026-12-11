"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  Camera,
  Download,
  Edit3,
  FileText,
  Flame,
  HardDrive,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createCard,
  db,
  softDeleteCard,
  updateCard,
} from "@/lib/db/dexie";
import { isCardDue } from "@/lib/fsrs/scheduler";
import { ExportModal } from "@/components/ExportModal";
import { RichCardContent } from "@/components/RichCardContent";
import {
  DECK_GRADIENTS,
  type CardType,
  type Flashcard,
} from "@/types/flippyy";

function DeckInner() {
  const searchParams = useSearchParams();
  const deckId = searchParams.get("id") || "";

  const deck = useLiveQuery(async () => {
    if (!deckId) return null;
    const found = await db.decks.get(deckId);
    if (!found || found.deletedAt) return null;
    return found;
  }, [deckId]);

  const allCardsRaw = useLiveQuery(
    () =>
      deckId
        ? db.cards
            .where("deckId")
            .equals(deckId)
            .filter((c) => !c.deletedAt)
            .toArray()
        : [],
    [deckId]
  );
  const allCards = useMemo(() => allCardsRaw ?? [], [allCardsRaw]);

  const sources =
    useLiveQuery(
      () =>
        deckId
          ? db.sources
              .where("deckId")
              .equals(deckId)
              .filter((s) => !s.deletedAt)
              .toArray()
          : [],
      [deckId]
    ) ?? [];

  const [filter, setFilter] = useState<"all" | "due" | CardType>("all");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newType, setNewType] = useState<"basic" | "cloze">("basic");
  const [newFront, setNewFront] = useState("");
  const [newBack, setNewBack] = useState("");
  const [newHint, setNewHint] = useState("");
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [showExport, setShowExport] = useState(false);

  const approvedCards = useMemo(
    () => allCards.filter((c) => c.status === "approved"),
    [allCards]
  );
  const draftCount = allCards.length - approvedCards.length;
  const dueCount = approvedCards.filter((c) => isCardDue(c, new Date())).length;
  const masteredCount = approvedCards.filter(
    (c) => c.fsrs.state === 2 && c.fsrs.scheduled_days >= 7
  ).length;

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return approvedCards.filter((c) => {
      if (filter === "due" && !isCardDue(c, new Date())) return false;
      if (filter !== "all" && filter !== "due" && c.cardType !== filter) {
        return false;
      }
      if (
        q &&
        !c.front.toLowerCase().includes(q) &&
        !c.back.toLowerCase().includes(q) &&
        !(c.clozeText || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [approvedCards, filter, search]);

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deckId || !newFront.trim() || !newBack.trim()) return;
    await createCard({
      deckId,
      cardType: newType,
      status: "approved",
      front: newFront.trim(),
      back: newBack.trim(),
      clozeText: newType === "cloze" ? newFront.trim() : null,
      hint: newHint.trim() || null,
    });
    setNewFront("");
    setNewBack("");
    setNewHint("");
    setShowAdd(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    const isCloze = editingCard.cardType === "cloze";
    const frontVal = isCloze
      ? editingCard.clozeText || editingCard.front
      : editingCard.front;
    await updateCard(editingCard.id, {
      front: frontVal,
      back: editingCard.back,
      clozeText: isCloze ? frontVal : editingCard.clozeText,
      hint: editingCard.hint,
    });
    setEditingCard(null);
  };

  const toggleSourceOffline = async (sourceId: string, nextVal: boolean) => {
    await db.sources.update(sourceId, {
      keepOffline: nextVal,
      updatedAt: new Date().toISOString(),
      dirty: true,
    });
    if (!nextVal) {
      await db.mediaBlobs
        .where("sourceId")
        .equals(sourceId)
        .filter((m) => m.isRawDocument)
        .delete();
    }
  };

  if (deck === undefined) {
    return (
      <div className="space-y-4">
        <div className="glass-neu rounded-3xl p-6 space-y-4">
          <div className="glass-skeleton h-6 w-1/2 rounded-xl" />
          <div className="glass-skeleton h-4 w-2/3 rounded-lg" />
          <div className="grid grid-cols-3 gap-3">
            <div className="glass-skeleton h-16 rounded-2xl" />
            <div className="glass-skeleton h-16 rounded-2xl" />
            <div className="glass-skeleton h-16 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!deckId || deck === null) {
    return (
      <div className="neu-raised rounded-3xl p-8 text-center space-y-3">
        <div className="text-base font-bold">Deck not found</div>
        <Link
          href="/"
          className="neu-btn-gradient inline-block rounded-xl px-4 py-2 text-xs font-bold"
        >
          Back to Library
        </Link>
      </div>
    );
  }

  const grad = DECK_GRADIENTS[deck.gradient] ?? DECK_GRADIENTS.indigo_sky;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="neu-raised rounded-[1.75rem] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <Link
              href="/"
              aria-label="Back to library"
              className="neu-btn rounded-full p-2.5 mt-0.5 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div
                className="h-2 w-14 rounded-full mb-2"
                style={{ background: grad.css }}
              />
              <h1 className="text-2xl font-extrabold">{deck.title}</h1>
              {deck.description && (
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                  {deck.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/study?deckId=${encodeURIComponent(deck.id)}`}
              className="neu-btn-gradient rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Study Due ({dueCount})</span>
            </Link>
            <Link
              href={`/study?deckId=${encodeURIComponent(deck.id)}&mode=cram`}
              className="neu-btn rounded-2xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-1.5"
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              <span>Cram</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowExport(true)}
              className="neu-btn rounded-2xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5 text-indigo-500" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-3 gap-3">
          <div className="neu-inset rounded-2xl p-3 text-center">
            <div className="text-lg font-extrabold">{approvedCards.length}</div>
            <div className="text-[11px] text-[var(--text-muted)]">Total Cards</div>
          </div>
          <div className="neu-inset rounded-2xl p-3 text-center">
            <div className="text-lg font-extrabold text-indigo-500 dark:text-sky-300">
              {dueCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Due Now</div>
          </div>
          <div className="neu-inset rounded-2xl p-3 text-center">
            <div className="text-lg font-extrabold text-emerald-500">
              {masteredCount}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Mastered</div>
          </div>
        </div>

        {/* Action Shortcuts */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/create?deckId=${encodeURIComponent(deck.id)}`}
            className="neu-btn rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
          >
            <Camera className="h-3.5 w-3.5 text-indigo-500" />
            <span>Add from Doc / Photo</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="neu-btn rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-500" />
            <span>Manual Card</span>
          </button>
          <Link
            href={`/studio?deckId=${encodeURIComponent(deck.id)}${draftCount > 0 ? "&draft=1" : ""}`}
            className="neu-btn rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <span>
              {draftCount > 0 ? `Review ${draftCount} Drafts` : "Open Studio"}
            </span>
          </Link>
        </div>
      </section>

      {/* Manual Card Form */}
      {showAdd && (
        <form
          onSubmit={handleAddCard}
          className="flippyy-reveal-up neu-raised rounded-3xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">New Flashcard</span>
            <div className="flex gap-2">
              <button
                type="button"
                data-active={newType === "basic"}
                onClick={() => setNewType("basic")}
                className="neu-pill rounded-full px-3 py-1 text-xs font-semibold"
              >
                Basic
              </button>
              <button
                type="button"
                data-active={newType === "cloze"}
                onClick={() => setNewType("cloze")}
                className="neu-pill rounded-full px-3 py-1 text-xs font-semibold"
              >
                Cloze
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            required
            value={newFront}
            onChange={(e) => setNewFront(e.target.value)}
            placeholder={
              newType === "cloze"
                ? "Use {{c1::answer}} inside your sentence..."
                : "Front question (supports Markdown & $LaTeX$)..."
            }
            className="neu-input w-full rounded-xl p-3 text-sm"
          />
          <textarea
            rows={2}
            required
            value={newBack}
            onChange={(e) => setNewBack(e.target.value)}
            placeholder="Back answer or explanation..."
            className="neu-input w-full rounded-xl p-3 text-sm"
          />
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newHint}
              onChange={(e) => setNewHint(e.target.value)}
              placeholder="Optional hint"
              className="neu-input flex-1 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="neu-btn-gradient rounded-xl px-5 py-2 text-xs font-bold"
            >
              Save Card
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["due", "Due"],
              ["basic", "Basic"],
              ["cloze", "Cloze"],
              ["image_occlusion", "Occlusion"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              data-active={filter === val}
              onClick={() => setFilter(val)}
              className="neu-pill rounded-full px-3.5 py-1.5 text-xs font-semibold"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter cards..."
            className="neu-input w-full rounded-2xl pl-9 pr-3.5 py-2 text-sm"
          />
        </div>
      </div>

      {/* Cards List */}
      <div className="space-y-3">
        {filteredCards.map((card) => (
          <div key={card.id} className="neu-raised-sm rounded-2xl p-4 space-y-2.5">
            {editingCard?.id === card.id ? (
              <form onSubmit={handleSaveEdit} className="space-y-2.5">
                <textarea
                  rows={2}
                  value={
                    editingCard.cardType === "cloze"
                      ? editingCard.clozeText || editingCard.front
                      : editingCard.front
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditingCard({
                      ...editingCard,
                      front: val,
                      clozeText:
                        editingCard.cardType === "cloze"
                          ? val
                          : editingCard.clozeText,
                    });
                  }}
                  className="neu-input w-full rounded-xl p-2.5 text-sm"
                />
                <textarea
                  rows={2}
                  value={editingCard.back}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, back: e.target.value })
                  }
                  className="neu-input w-full rounded-xl p-2.5 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCard(null)}
                    className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="neu-btn-gradient rounded-xl px-4 py-1.5 text-xs font-bold"
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="neu-pill rounded-full px-2 py-0.5 text-[10px] font-bold uppercase">
                      {card.cardType}
                    </span>
                    {card.sourceRef && (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {card.sourceRef}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Edit card"
                      onClick={() =>
                        setEditingCard({
                          ...card,
                          front:
                            card.cardType === "cloze"
                              ? card.clozeText || card.front
                              : card.front,
                        })
                      }
                      className="neu-btn rounded-lg p-1.5 text-[var(--text-secondary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete card"
                      onClick={() => softDeleteCard(card.id)}
                      className="neu-btn rounded-lg p-1.5 text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div className="neu-inset rounded-xl p-3">
                    <RichCardContent
                      content={
                        card.cardType === "cloze"
                          ? card.clozeText || card.front
                          : card.front
                      }
                      isCloze={card.cardType === "cloze"}
                      clozeRevealed={false}
                      className="text-sm"
                    />
                  </div>
                  <div className="neu-inset rounded-xl p-3">
                    <RichCardContent content={card.back} className="text-sm" />
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Attached Sources & Offline Policy */}
      {sources.length > 0 && (
        <section className="neu-raised rounded-3xl p-5 space-y-3">
          <div className="text-sm font-bold flex items-center gap-2">
            <FileText className="h-4 w-4 text-indigo-500" />
            <span>Attached Sources</span>
          </div>
          <div className="space-y-2">
            {sources.map((src) => (
              <div
                key={src.id}
                className="neu-inset rounded-2xl p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{src.fileName}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {(src.fileSize / 1024).toFixed(0)} KB • {src.kind.toUpperCase()}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
                  <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Keep offline</span>
                  <input
                    type="checkbox"
                    checked={src.keepOffline}
                    onChange={(e) => toggleSourceOffline(src.id, e.target.checked)}
                    className="accent-indigo-500"
                  />
                </label>
              </div>
            ))}
          </div>
        </section>
      )}

      {showExport && (
        <ExportModal
          deck={deck}
          cards={allCards}
          onClose={() => setShowExport(false)}
        />
      )}
    </div>
  );
}

export default function DeckPage() {
  return (
    <Suspense
      fallback={
        <div className="neu-raised rounded-3xl p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading deck...
        </div>
      }
    >
      <DeckInner />
    </Suspense>
  );
}
