"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Eye,
  Flame,
  Lightbulb,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import { db, recordReview } from "@/lib/db/dexie";
import {
  isCardDue,
  previewRatings,
  type StudyRating,
} from "@/lib/fsrs/scheduler";
import { buildApiUrl, parseApiJson } from "@/lib/api/client";
import { FlashcardView } from "@/components/FlashcardView";
import { useSync } from "@/components/SyncProvider";
import { useAppData } from "@/components/AppDataProvider";
import { StudySkeleton } from "@/components/Skeletons";
import type { CoachResponse } from "@/lib/ai/schemas";
import type { Flashcard } from "@/types/flippyy";

const RATING_STYLES: Record<StudyRating, string> = {
  1: "var(--grad-again)",
  2: "var(--grad-hard)",
  3: "var(--grad-good)",
  4: "var(--grad-easy)",
};

function StudyInner() {
  const searchParams = useSearchParams();
  const deckId = searchParams.get("deckId");
  const initialMode = searchParams.get("mode") === "cram" ? "cram" : "srs";
  const { online } = useSync();
  const { hydrated, decks, cards, studyCacheRef } = useAppData();

  const [mode, setMode] = useState<"srs" | "cram">(initialMode);
  const [queue, setQueue] = useState<Flashcard[]>([]);
  const [initializedKey, setInitializedKey] = useState<string>("");
  const [completedCount, setCompletedCount] = useState(0);
  const [againCount, setAgainCount] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [coachResult, setCoachResult] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [showSourcePeek, setShowSourcePeek] = useState(false);
  const [peekMediaUrl, setPeekMediaUrl] = useState<string | null>(null);

  const ratingInFlightRef = useRef(false);

  useEffect(() => {
    setMode(initialMode);
    setInitializedKey("");
  }, [initialMode, deckId]);

  const allApproved = useMemo(
    () =>
      cards.filter(
        (c) =>
          c.status === "approved" && (!deckId || c.deckId === deckId)
      ),
    [cards, deckId]
  );

  const sessionKey = `${deckId || "all"}:${mode}`;

  useEffect(() => {
    if (!hydrated) return;
    if (initializedKey === sessionKey) return;

    const cached = studyCacheRef.current[sessionKey];
    if (cached && (cached.queueIds.length > 0 || cached.completedCount > 0)) {
      const byId = new Map(allApproved.map((c) => [c.id, c]));
      const restoredQueue = cached.queueIds
        .map((id) => byId.get(id))
        .filter((c): c is Flashcard => Boolean(c));
      if (restoredQueue.length > 0 || cached.completedCount > 0) {
        setQueue(restoredQueue);
        setCompletedCount(cached.completedCount);
        setAgainCount(cached.againCount);
        setFlipped(cached.flipped);
        setCoachResult(null);
        setInitializedKey(sessionKey);
        return;
      }
    }

    const now = new Date();
    const initial =
      mode === "cram"
        ? allApproved
        : allApproved.filter((c) => isCardDue(c, now));
    setQueue(initial);
    setCompletedCount(0);
    setAgainCount(0);
    setFlipped(false);
    setCoachResult(null);
    setInitializedKey(sessionKey);
  }, [hydrated, allApproved, mode, sessionKey, initializedKey, studyCacheRef]);

  useEffect(() => {
    if (!hydrated || initializedKey !== sessionKey) return;
    studyCacheRef.current[sessionKey] = {
      queueIds: queue.map((c) => c.id),
      completedCount,
      againCount,
      flipped,
    };
  }, [
    hydrated,
    initializedKey,
    sessionKey,
    queue,
    completedCount,
    againCount,
    flipped,
    studyCacheRef,
  ]);

  const isHydrating = !hydrated || initializedKey !== sessionKey;

  const currentCard = queue[0] ?? null;

  const currentDeck = useMemo(
    () => decks.find((d) => d.id === currentCard?.deckId),
    [decks, currentCard?.deckId]
  );

  const previews = useMemo(
    () => (currentCard ? previewRatings(currentCard.fsrs) : []),
    [currentCard]
  );

  useEffect(() => {
    const mediaLookupId = currentCard?.sourceId || currentCard?.occlusionImageId;
    if (!showSourcePeek || !mediaLookupId) {
      setPeekMediaUrl(null);
      return;
    }
    let url: string | null = null;
    let cancelled = false;
    db.mediaBlobs.get(mediaLookupId).then((row) => {
      if (cancelled || !row || !row.mimeType.startsWith("image/")) {
        if (!cancelled) setPeekMediaUrl(null);
        return;
      }
      url = URL.createObjectURL(row.blob);
      setPeekMediaUrl(url);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [showSourcePeek, currentCard?.sourceId, currentCard?.occlusionImageId]);

  const handleRate = useCallback(
    async (rating: StudyRating) => {
      if (!currentCard || ratingInFlightRef.current) return;
      ratingInFlightRef.current = true;
      try {
        let updatedCard = currentCard;
        if (mode === "srs") {
          const { updatedFsrs } = await recordReview(currentCard, rating);
          updatedCard = {
            ...currentCard,
            fsrs: updatedFsrs,
            due: updatedFsrs.due,
          };
        }

        setFlipped(false);
        setCoachResult(null);
        setShowSourcePeek(false);
        setCompletedCount((n) => n + 1);
        if (rating === 1) {
          setAgainCount((a) => a + 1);
        }

        setQueue((prev) => {
          const [, ...rest] = prev;
          if (rating === 1) {
            const reinsertAt = Math.min(3, rest.length);
            const next = [...rest];
            next.splice(reinsertAt, 0, updatedCard);
            return next;
          }
          return rest;
        });
      } finally {
        ratingInFlightRef.current = false;
      }
    },
    [currentCard, mode]
  );

  const askCoach = useCallback(
    async (action: "hint" | "explain" | "mnemonic") => {
      if (!currentCard || !online) return;
      setCoachLoading(true);
      setCoachResult(null);
      try {
        const res = await fetch(buildApiUrl("/api/ai/coach"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            front: currentCard.front,
            back: currentCard.back,
            sourceRef: currentCard.sourceRef,
          }),
        });
        const data = await parseApiJson<CoachResponse & { error?: string }>(res);
        if (!res.ok) throw new Error(data.error || "Coach unavailable");
        setCoachResult(data.result);
      } catch (err) {
        setCoachResult(
          err instanceof Error ? err.message : "Could not reach AI Coach."
        );
      } finally {
        setCoachLoading(false);
      }
    },
    [currentCard, online]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCard || e.repeat || showSourcePeek) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "BUTTON" ||
        tag === "A" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (
        flipped &&
        ["Digit1", "Digit2", "Digit3", "Digit4"].includes(e.code)
      ) {
        const rating = Number(e.code.replace("Digit", "")) as StudyRating;
        handleRate(rating);
      } else if (e.key.toLowerCase() === "h") {
        askCoach("hint");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, flipped, showSourcePeek, handleRate, askCoach]);

  const totalInSession = completedCount + queue.length;
  const progressPct =
    totalInSession > 0 ? Math.round((completedCount / totalInSession) * 100) : 0;

  if (isHydrating) {
    return <StudySkeleton />;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      {/* Top Study Bar */}
      <div className="neu-raised rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={deckId ? `/deck?id=${encodeURIComponent(deckId)}` : "/"}
            aria-label="Back"
            className="neu-btn rounded-full p-2"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="text-sm font-extrabold">
              {currentDeck?.title || (deckId ? "Deck Study" : "All Due Cards")}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {`${queue.length} remaining • ${completedCount} reviewed`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-active={mode === "srs"}
            onClick={() => {
              delete studyCacheRef.current[`${deckId || "all"}:srs`];
              setMode("srs");
              setInitializedKey("");
            }}
            className="neu-pill rounded-full px-3 py-1.5 text-xs font-semibold flex items-center gap-1"
          >
            <Brain className="h-3.5 w-3.5" />
            <span>FSRS</span>
          </button>
          <button
            type="button"
            data-active={mode === "cram"}
            onClick={() => {
              delete studyCacheRef.current[`${deckId || "all"}:cram`];
              setMode("cram");
              setInitializedKey("");
            }}
            className="neu-pill rounded-full px-3 py-1.5 text-xs font-semibold flex items-center gap-1"
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Cram</span>
          </button>
        </div>
      </div>

      {/* GPU-Composited Progress Track */}
      <div className="neu-inset h-3 rounded-full p-0.5 overflow-hidden">
        <div
          className="h-full w-full rounded-full origin-left transition-transform duration-300 ease-[var(--ease-out)]"
          style={{
            transform: `scaleX(${progressPct / 100})`,
            background: "var(--grad-primary)",
          }}
        />
      </div>

      {!currentCard ? (
        <div className="neu-raised rounded-[1.75rem] p-8 sm:p-10 text-center space-y-4">
          <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-500" />
          <h1 className="text-2xl font-extrabold">
            {completedCount > 0 ? "Session Complete!" : "All Caught Up!"}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {completedCount > 0
              ? `You completed ${completedCount} review${completedCount === 1 ? "" : "s"} (${againCount} marked Again).${
                  mode === "srs" ? " Your FSRS intervals are saved offline." : ""
                }`
              : "No cards are due right now under FSRS. Switch to Cram mode to practice everything anytime."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {allApproved.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  delete studyCacheRef.current[`${deckId || "all"}:cram`];
                  setMode("cram");
                  setInitializedKey("");
                }}
                className="neu-btn-gradient rounded-2xl px-5 py-2.5 text-xs font-bold flex items-center gap-1.5"
              >
                <Flame className="h-4 w-4" />
                <span>Cram All ({allApproved.length})</span>
              </button>
            )}
            <Link
              href={deckId ? `/deck?id=${encodeURIComponent(deckId)}` : "/"}
              className="neu-btn rounded-2xl px-5 py-2.5 text-xs font-semibold"
            >
              Back to Library
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div key={currentCard.id} className="flippyy-card-enter">
            <FlashcardView
              card={currentCard}
              flipped={flipped}
              onFlip={() => setFlipped((v) => !v)}
              gradient={currentDeck?.gradient}
              onPeekSource={() => setShowSourcePeek(true)}
            />
          </div>

          {/* AI Coach & Source Tools */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {online ? (
                <>
                  <button
                    type="button"
                    disabled={coachLoading}
                    onClick={() => askCoach("hint")}
                    className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                    <span>Hint</span>
                  </button>
                  <button
                    type="button"
                    disabled={coachLoading}
                    onClick={() => askCoach("explain")}
                    className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                    <span>Explain</span>
                  </button>
                  <button
                    type="button"
                    disabled={coachLoading}
                    onClick={() => askCoach("mnemonic")}
                    className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    Mnemonic
                  </button>
                </>
              ) : (
                <span className="neu-pill rounded-full px-3 py-1 text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                  <WifiOff className="h-3 w-3" />
                  <span>Offline review active (AI Coach paused)</span>
                </span>
              )}
            </div>

            {currentCard.sourceRef && (
              <button
                type="button"
                onClick={() => setShowSourcePeek(true)}
                className="neu-btn rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
              >
                <Eye className="h-3.5 w-3.5 text-sky-500" />
                <span>Source Peek</span>
              </button>
            )}
          </div>

          {(coachLoading || coachResult) && (
            <div className="flippyy-reveal-up neu-inset rounded-2xl p-4 text-sm text-[var(--text-primary)]">
              <div className="text-[11px] font-bold uppercase text-indigo-500 mb-1">
                Flippyy Coach
              </div>
              {coachLoading ? "Thinking..." : coachResult}
            </div>
          )}

          {/* Reveal or Tactile FSRS Buttons */}
          {!flipped ? (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="neu-btn-gradient w-full rounded-2xl py-4 text-sm font-bold"
            >
              Show Answer
            </button>
          ) : (
            <div className="flippyy-reveal-up grid grid-cols-2 sm:grid-cols-4 gap-2.5 pb-2">
              {previews.map((p) => (
                <button
                  key={p.rating}
                  type="button"
                  onClick={() => handleRate(p.rating)}
                  style={{ background: RATING_STYLES[p.rating] }}
                  className="rounded-2xl py-2.5 px-3 text-white font-bold shadow-md active:scale-[0.96] transition-transform duration-[130ms] ease-[var(--ease-out)] flex flex-col items-center justify-center"
                >
                  <span className="text-sm leading-tight">{p.label}</span>
                  <span className="text-[11px] opacity-90">
                    {mode === "cram" ? `Key ${p.rating}` : p.intervalText}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {/* Source Peek Bottom Sheet */}
      {showSourcePeek && currentCard && (
        <div
          className="flippyy-sheet-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/45 backdrop-blur-md"
          onClick={() => setShowSourcePeek(false)}
        >
          <div
            className="flippyy-sheet-panel glass-neu w-full max-w-md max-h-[85dvh] overflow-y-auto scroll-contain rounded-t-[2rem] sm:rounded-3xl p-5 space-y-3"
            style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden mx-auto h-1.5 w-12 rounded-full bg-[var(--neu-border)] -mt-1 mb-1" />
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">Source Citation</div>
              <button
                type="button"
                aria-label="Close source citation"
                onClick={() => setShowSourcePeek(false)}
                className="neu-btn rounded-full p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="neu-inset rounded-xl p-3 text-xs text-[var(--text-secondary)]">
              {currentCard.sourceRef || "Manual card"}
            </div>
            {peekMediaUrl && (
              <img
                src={peekMediaUrl}
                alt="Source capture"
                className="w-full max-h-72 object-contain rounded-xl"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudyPage() {
  return (
    <Suspense fallback={<StudySkeleton />}>
      <StudyInner />
    </Suspense>
  );
}
