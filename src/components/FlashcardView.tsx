"use client";

import React from "react";
import { RotateCw, Sparkles } from "lucide-react";
import { RichCardContent } from "@/components/RichCardContent";
import { OcclusionCanvas } from "@/components/OcclusionCanvas";
import { DECK_GRADIENTS, type DeckGradientPreset, type Flashcard } from "@/types/flippyy";

interface FlashcardViewProps {
  card: Flashcard;
  flipped: boolean;
  onFlip: () => void;
  gradient?: DeckGradientPreset;
  onPeekSource?: () => void;
}

export function FlashcardView({
  card,
  flipped,
  onFlip,
  gradient = "indigo_sky",
  onPeekSource,
}: FlashcardViewProps) {
  const gradCss = DECK_GRADIENTS[gradient]?.css ?? DECK_GRADIENTS.indigo_sky.css;
  const isCloze = card.cardType === "cloze";
  const isOcclusion =
    card.cardType === "image_occlusion" && Boolean(card.occlusionImageId);

  return (
    <div className="neu-card-3d w-full">
      <div
        role="button"
        tabIndex={0}
        onClick={onFlip}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            onFlip();
          }
        }}
        data-flipped={flipped ? "true" : "false"}
        aria-label={flipped ? "Card back, click to flip" : "Card front, click to reveal"}
        className="neu-card-inner min-h-[300px] sm:min-h-[340px] cursor-pointer"
      >
        {/* Front Face */}
        <div
          aria-hidden={flipped}
          className={`neu-card-face glass-neu rounded-[2rem] p-5 sm:p-7 flex flex-col justify-between min-h-[300px] sm:min-h-[340px] ${
            flipped ? "pointer-events-none" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-8 rounded-full"
                style={{ background: gradCss }}
              />
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {card.cardType === "image_occlusion"
                  ? "Diagram Occlusion"
                  : card.cardType === "cloze"
                  ? "Cloze Recall"
                  : "Question"}
              </span>
            </div>

            {card.sourceRef && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPeekSource?.();
                }}
                className="neu-pill rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] truncate max-w-[180px]"
              >
                {card.sourceRef}
              </button>
            )}
          </div>

          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center py-2">
            {isOcclusion && (
              <div
                className="w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
              >
                <OcclusionCanvas
                  mediaId={card.occlusionImageId}
                  boxes={card.occlusionBoxes || []}
                  activeBoxId={card.activeOcclusionBoxId}
                  revealed={false}
                />
              </div>
            )}

            <div className="w-full max-w-xl text-base sm:text-lg font-medium">
              <RichCardContent
                content={isCloze ? card.clozeText || card.front : card.front}
                isCloze={isCloze}
                clozeRevealed={false}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              <span>Tap card or Space to flip</span>
            </span>
            <RotateCw className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Back Face */}
        <div
          aria-hidden={!flipped}
          className={`neu-card-face neu-card-back glass-neu rounded-[2rem] p-5 sm:p-7 flex flex-col justify-between min-h-[300px] sm:min-h-[340px] absolute inset-0 ${
            !flipped ? "pointer-events-none" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-8 rounded-full"
                style={{ background: "var(--grad-good)" }}
              />
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                Answer
              </span>
            </div>
            {card.sourceRef && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPeekSource?.();
                }}
                className="neu-pill rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] truncate max-w-[180px]"
              >
                {card.sourceRef}
              </button>
            )}
          </div>

          <div className="flex-1 flex flex-col overflow-y-auto scroll-contain py-2">
            <div className="my-auto flex flex-col items-center gap-4 text-center w-full">
              {isOcclusion && (
                <div
                  className="w-full max-w-md"
                  onClick={(e) => e.stopPropagation()}
                >
                  <OcclusionCanvas
                    mediaId={card.occlusionImageId}
                    boxes={card.occlusionBoxes || []}
                    activeBoxId={card.activeOcclusionBoxId}
                    revealed={true}
                  />
                </div>
              )}

              {isCloze && (
                <div className="w-full max-w-xl">
                  <RichCardContent
                    content={card.clozeText || card.front}
                    isCloze={true}
                    clozeRevealed={true}
                  />
                </div>
              )}

              <div className="w-full max-w-xl text-base sm:text-lg">
                <RichCardContent content={card.back} />
              </div>

              {card.hint && (
                <div className="neu-inset rounded-xl px-3.5 py-2 text-xs text-[var(--text-secondary)] max-w-lg">
                  Hint: {card.hint}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 text-xs text-[var(--text-muted)]">
            <div className="flex flex-wrap gap-1.5">
              {card.tags.slice(0, 3).map((tag) => (
                <span key={tag} className="neu-pill rounded-full px-2 py-0.5 text-[10px]">
                  #{tag}
                </span>
              ))}
            </div>
            <span>Rate recall below</span>
          </div>
        </div>
      </div>
    </div>
  );
}
