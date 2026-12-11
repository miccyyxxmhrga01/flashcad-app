"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  approveAllDrafts,
  createCard,
  db,
  softDeleteCard,
  updateCard,
} from "@/lib/db/dexie";
import { buildApiUrl, parseApiJson } from "@/lib/api/client";
import { OcclusionCanvas } from "@/components/OcclusionCanvas";
import { RichCardContent } from "@/components/RichCardContent";
import type { CoachResponse } from "@/lib/ai/schemas";
import type { Flashcard, OcclusionBox } from "@/types/flippyy";

interface CardDraftEdit {
  front: string;
  back: string;
}

function StudioInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deckId = searchParams.get("deckId") || "";
  const draftsOnly = searchParams.get("draft") === "1";

  const deck = useLiveQuery(async () => {
    if (!deckId) return null;
    const found = await db.decks.get(deckId);
    if (!found || found.deletedAt) return null;
    return found;
  }, [deckId]);

  const cardsRaw = useLiveQuery(async () => {
    if (!deckId) return [];
    const all = await db.cards
      .where("deckId")
      .equals(deckId)
      .filter((c) => !c.deletedAt)
      .toArray();
    return draftsOnly ? all.filter((c) => c.status === "draft") : all;
  }, [deckId, draftsOnly]);
  const cards = useMemo(() => cardsRaw ?? [], [cardsRaw]);
  const isHydrating = cardsRaw === undefined;

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localDrafts, setLocalDrafts] = useState<Record<string, CardDraftEdit>>(
    {}
  );
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const occlusionHostCard = useMemo(
    () =>
      cards.find((c) => c.id === selectedCardId && c.occlusionImageId) ??
      cards.find((c) => Boolean(c.occlusionImageId)) ??
      null,
    [cards, selectedCardId]
  );

  const flushCardEdit = async (card: Flashcard, edit: CardDraftEdit) => {
    const isCloze = card.cardType === "cloze";
    await updateCard(
      card.id,
      isCloze
        ? { front: edit.front, clozeText: edit.front, back: edit.back }
        : { front: edit.front, back: edit.back }
    );
  };

  const handleFieldChange = (
    card: Flashcard,
    field: "front" | "back",
    value: string
  ) => {
    const currentFront =
      localDrafts[card.id]?.front ??
      (card.cardType === "cloze" ? card.clozeText || card.front : card.front);
    const currentBack = localDrafts[card.id]?.back ?? card.back;
    const nextEdit: CardDraftEdit = {
      front: field === "front" ? value : currentFront,
      back: field === "back" ? value : currentBack,
    };

    setLocalDrafts((prev) => ({ ...prev, [card.id]: nextEdit }));

    if (timersRef.current[card.id]) {
      window.clearTimeout(timersRef.current[card.id]);
    }
    timersRef.current[card.id] = window.setTimeout(() => {
      flushCardEdit(card, nextEdit).catch(() => {});
      delete timersRef.current[card.id];
    }, 350);
  };

  const handleFieldBlur = (card: Flashcard) => {
    const pending = localDrafts[card.id];
    if (!pending) return;
    if (timersRef.current[card.id]) {
      window.clearTimeout(timersRef.current[card.id]);
      delete timersRef.current[card.id];
    }
    flushCardEdit(card, pending).catch(() => {});
  };

  const handleCoachRefine = async (
    card: Flashcard,
    action: "simplify" | "to_cloze"
  ) => {
    setAiBusyId(card.id);
    setErrorMsg(null);
    try {
      const currentFront =
        localDrafts[card.id]?.front ??
        (card.cardType === "cloze" ? card.clozeText || card.front : card.front);
      const currentBack = localDrafts[card.id]?.back ?? card.back;

      const res = await fetch(buildApiUrl("/api/ai/coach"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          front: currentFront,
          back: currentBack,
          sourceRef: card.sourceRef,
        }),
      });
      const data = await parseApiJson<CoachResponse & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || "AI refine failed");

      if (action === "to_cloze" && data.clozeText) {
        const nextBack = data.suggestionBack || currentBack;
        setLocalDrafts((prev) => ({
          ...prev,
          [card.id]: { front: data.clozeText!, back: nextBack },
        }));
        await updateCard(card.id, {
          cardType: "cloze",
          front: data.clozeText,
          clozeText: data.clozeText,
          back: nextBack,
        });
      } else {
        const nextFront = data.suggestionFront || currentFront;
        const nextBack = data.suggestionBack || data.result || currentBack;
        setLocalDrafts((prev) => ({
          ...prev,
          [card.id]: { front: nextFront, back: nextBack },
        }));
        await updateCard(card.id, {
          front: nextFront,
          back: nextBack,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to refine card.");
    } finally {
      setAiBusyId(null);
    }
  };

  const handleUpdateOcclusionBoxes = async (nextBoxes: OcclusionBox[]) => {
    if (!occlusionHostCard?.occlusionImageId) return;
    const imageId = occlusionHostCard.occlusionImageId;

    const allDeckCards = await db.cards
      .where("deckId")
      .equals(occlusionHostCard.deckId)
      .filter((c) => !c.deletedAt && c.occlusionImageId === imageId)
      .toArray();

    for (const c of allDeckCards) {
      if (
        c.activeOcclusionBoxId &&
        !nextBoxes.some((b) => b.id === c.activeOcclusionBoxId)
      ) {
        await softDeleteCard(c.id);
      } else {
        await updateCard(c.id, { occlusionBoxes: nextBoxes });
      }
    }

    for (const box of nextBoxes) {
      const exists = allDeckCards.some((c) => c.activeOcclusionBoxId === box.id);
      if (!exists) {
        const created = await createCard({
          deckId: occlusionHostCard.deckId,
          sourceId: occlusionHostCard.sourceId,
          cardType: "image_occlusion",
          status: occlusionHostCard.status,
          front: "Identify the occluded region on the diagram.",
          back: `**${box.label}**`,
          sourceRef: occlusionHostCard.sourceRef,
          tags: ["occlusion"],
          occlusionImageId: imageId,
          occlusionBoxes: nextBoxes,
          activeOcclusionBoxId: box.id,
        });
        setSelectedCardId(created.id);
      }
    }
  };

  const handleApproveAllAndStudy = async () => {
    if (!deckId) return;
    for (const card of cards) {
      const pending = localDrafts[card.id];
      if (pending) await flushCardEdit(card, pending);
    }
    await approveAllDrafts(deckId);
    router.push(`/study?deckId=${encodeURIComponent(deckId)}`);
  };

  if (!deckId) {
    return (
      <div className="neu-raised rounded-3xl p-8 text-center space-y-3">
        <div className="text-base font-bold">No deck selected for Studio</div>
        <Link
          href="/"
          className="neu-btn-gradient inline-block rounded-xl px-4 py-2 text-xs font-bold"
        >
          Back to Library
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="neu-raised rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/deck?id=${encodeURIComponent(deckId)}`}
            aria-label="Back to deck"
            className="neu-btn rounded-full p-2.5"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold">
              Triage Studio {deck ? `• ${deck.title}` : ""}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {isHydrating
                ? "Loading cards..."
                : `${cards.length} card${cards.length === 1 ? "" : "s"} ${
                    draftsOnly ? "awaiting approval" : "in view"
                  }`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={cards.length === 0}
            onClick={handleApproveAllAndStudy}
            className="neu-btn-gradient rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            <span>Approve All ({cards.length}) & Study</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="neu-inset rounded-xl px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Split Screen Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {occlusionHostCard?.occlusionImageId && (
          <section className="lg:col-span-5 neu-raised rounded-3xl p-4 sm:p-5 space-y-3 lg:sticky lg:top-24">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Interactive Diagram Masks
            </div>
            <OcclusionCanvas
              mediaId={occlusionHostCard.occlusionImageId}
              boxes={occlusionHostCard.occlusionBoxes || []}
              activeBoxId={occlusionHostCard.activeOcclusionBoxId}
              editable={true}
              onSelectBox={(boxId) => {
                const match = cards.find((c) => c.activeOcclusionBoxId === boxId);
                if (match) setSelectedCardId(match.id);
              }}
              onChangeBoxes={handleUpdateOcclusionBoxes}
            />
          </section>
        )}

        <section
          className={`${
            occlusionHostCard?.occlusionImageId ? "lg:col-span-7" : "lg:col-span-12"
          } space-y-4`}
        >
          {isHydrating ? (
            <div className="glass-neu rounded-3xl p-6 space-y-3">
              <div className="glass-skeleton h-5 w-1/3 rounded-lg" />
              <div className="glass-skeleton h-20 w-full rounded-xl" />
            </div>
          ) : cards.length === 0 ? (
            <div className="neu-inset rounded-3xl p-8 text-center space-y-3">
              <div className="text-sm font-bold">No cards to triage here</div>
              <Link
                href={`/deck?id=${encodeURIComponent(deckId)}`}
                className="neu-btn inline-block rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Open Deck
              </Link>
            </div>
          ) : (
            cards.map((card, idx) => {
              const frontVal =
                localDrafts[card.id]?.front ??
                (card.cardType === "cloze"
                  ? card.clozeText || card.front
                  : card.front);
              const backVal = localDrafts[card.id]?.back ?? card.back;

              return (
                <div
                  key={card.id}
                  onClick={() => setSelectedCardId(card.id)}
                  className={`neu-raised rounded-3xl p-4 sm:p-5 space-y-3 transition-all ${
                    selectedCardId === card.id ? "ring-2 ring-indigo-400/70" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="neu-pill rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        #{idx + 1} • {card.cardType}
                      </span>
                      {card.sourceRef && (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {card.sourceRef}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={aiBusyId === card.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCoachRefine(card, "simplify");
                        }}
                        className="neu-btn rounded-xl px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Sparkles className="h-3 w-3 text-indigo-500" />
                        <span>Simplify</span>
                      </button>

                      {card.cardType === "basic" && (
                        <button
                          type="button"
                          disabled={aiBusyId === card.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCoachRefine(card, "to_cloze");
                          }}
                          className="neu-btn rounded-xl px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Wand2 className="h-3 w-3 text-sky-500" />
                          <span>Cloze</span>
                        </button>
                      )}

                      {card.status === "draft" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateCard(card.id, { status: "approved" });
                          }}
                          className="neu-btn-gradient rounded-xl px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Check className="h-3 w-3" />
                          <span>Keep</span>
                        </button>
                      )}

                      <button
                        type="button"
                        aria-label="Delete card"
                        onClick={(e) => {
                          e.stopPropagation();
                          softDeleteCard(card.id);
                        }}
                        className="neu-btn rounded-xl p-1.5 text-[var(--text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-[var(--text-muted)]">
                        Front {card.cardType === "cloze" ? "(Cloze {{c1::...}})" : ""}
                      </div>
                      <textarea
                        rows={3}
                        value={frontVal}
                        onChange={(e) =>
                          handleFieldChange(card, "front", e.target.value)
                        }
                        onBlur={() => handleFieldBlur(card)}
                        className="neu-input w-full rounded-xl p-2.5 text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-[var(--text-muted)]">
                        Back / Explanation
                      </div>
                      <textarea
                        rows={3}
                        value={backVal}
                        onChange={(e) =>
                          handleFieldChange(card, "back", e.target.value)
                        }
                        onBlur={() => handleFieldBlur(card)}
                        className="neu-input w-full rounded-xl p-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="neu-inset rounded-xl p-3 text-xs">
                    <div className="text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
                      Preview
                    </div>
                    <RichCardContent
                      content={frontVal}
                      isCloze={card.cardType === "cloze"}
                      clozeRevealed={true}
                      className="text-xs"
                    />
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="neu-raised rounded-3xl p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading Flippyy Studio...
        </div>
      }
    >
      <StudioInner />
    </Suspense>
  );
}
