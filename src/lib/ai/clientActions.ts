import { buildApiUrl, parseApiJson } from "@/lib/api/client";
import { createDeck, db, saveMediaBlob } from "@/lib/db/dexie";
import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import type { GenerateCardsResponse, OutlineResponse } from "@/lib/ai/schemas";
import type {
  DeckGradientPreset,
  DensityLevel,
  Flashcard,
  OcclusionBox,
  OutlineSection,
  SourceDocument,
  SubjectLens,
} from "@/types/flippyy";

const GRADIENT_CYCLE: DeckGradientPreset[] = [
  "indigo_sky",
  "coral_peach",
  "violet_cyan",
  "emerald_teal",
];

export async function requestOutlineFromServer(
  file: Blob,
  fileName: string
): Promise<OutlineResponse> {
  const form = new FormData();
  form.append("file", file, fileName);
  form.append("fileName", fileName);

  const res = await fetch(buildApiUrl("/api/ai/outline"), {
    method: "POST",
    body: form,
  });

  const payload = await parseApiJson<{ outline?: OutlineResponse; error?: string }>(res);
  if (!res.ok || !payload.outline) {
    throw new Error(payload.error || `Outline failed (${res.status})`);
  }
  return payload.outline;
}

export interface GenerateAndSaveParams {
  file: Blob;
  fileName: string;
  mimeType: string;
  deckId?: string | null;
  newDeckTitle?: string | null;
  gradient?: DeckGradientPreset;
  lens: SubjectLens;
  density: DensityLevel;
  maxCards: number;
  startPage?: number;
  endPage?: number;
  keepOffline: boolean;
  outline?: OutlineSection[];
}

export async function generateAndSaveToDexie(
  params: GenerateAndSaveParams
): Promise<{ deckId: string; sourceId: string; cardCount: number }> {
  const form = new FormData();
  form.append("file", params.file, params.fileName);
  form.append("fileName", params.fileName);
  form.append("lens", params.lens);
  form.append("density", params.density);
  form.append("maxCards", String(params.maxCards));
  if (params.startPage) form.append("startPage", String(params.startPage));
  if (params.endPage) form.append("endPage", String(params.endPage));

  const res = await fetch(buildApiUrl("/api/ai/generate"), {
    method: "POST",
    body: form,
  });

  const payload = await parseApiJson<
    GenerateCardsResponse & {
      mediaCategory?: "image" | "document";
      kind?: SourceDocument["kind"];
      mimeType?: string;
      error?: string;
    }
  >(res);

  if (!res.ok || !Array.isArray(payload.cards)) {
    throw new Error(payload.error || `Generation failed (${res.status})`);
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // Verify target deck exists and is not soft-deleted
  let targetDeckId = params.deckId || "";
  const existingDeck = targetDeckId ? await db.decks.get(targetDeckId) : undefined;
  if (!existingDeck || existingDeck.deletedAt) {
    const existingCount = await db.decks.count();
    const gradient =
      params.gradient ?? GRADIENT_CYCLE[existingCount % GRADIENT_CYCLE.length];
    const deck = await createDeck({
      title: params.newDeckTitle?.trim() || payload.deckTitle || params.fileName,
      description: `Generated from ${params.fileName}`,
      lens: payload.detectedLens || params.lens,
      gradient,
    });
    targetDeckId = deck.id;
  } else {
    await db.decks.update(targetDeckId, {
      updatedAt: nowIso,
      dirty: true,
    });
  }

  const sourceId = crypto.randomUUID();
  const resolvedKind = payload.kind ?? "other";
  const resolvedMime =
    payload.mimeType || params.mimeType || "application/octet-stream";

  const sourceDoc: SourceDocument = {
    id: sourceId,
    deckId: targetDeckId,
    fileName: params.fileName,
    mimeType: resolvedMime,
    fileSize: params.file.size,
    kind: resolvedKind,
    keepOffline: params.keepOffline || payload.mediaCategory === "image",
    outline: params.outline,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
    dirty: true,
  };
  await db.sources.put(sourceDoc);

  const hasOcclusionCards = payload.cards.some(
    (c) =>
      c.cardType === "image_occlusion" ||
      (c.occlusionBoxes && c.occlusionBoxes.length > 0)
  );

  let savedImageMediaId: string | null = null;
  if (payload.mediaCategory === "image" || hasOcclusionCards) {
    const imgBlob = await saveMediaBlob({
      id: sourceId,
      sourceId,
      fileName: params.fileName,
      mimeType: resolvedMime,
      blob: params.file,
      isRawDocument: false,
    });
    savedImageMediaId = imgBlob.id;
  } else if (params.keepOffline) {
    await saveMediaBlob({
      id: sourceId,
      sourceId,
      fileName: params.fileName,
      mimeType: resolvedMime,
      blob: params.file,
      isRawDocument: true,
    });
  }

  const draftCards: Flashcard[] = [];
  for (const item of payload.cards) {
    const boxes: OcclusionBox[] | undefined = item.occlusionBoxes?.map(
      (b, idx) => ({
        id: `box-${idx + 1}-${crypto.randomUUID().slice(0, 5)}`,
        label: b.label,
        box2d: b.box_2d,
      })
    );

    if (
      item.cardType === "image_occlusion" &&
      savedImageMediaId &&
      boxes &&
      boxes.length > 1
    ) {
      for (const box of boxes) {
        const fsrs = createInitialFsrsState(now);
        draftCards.push({
          id: crypto.randomUUID(),
          deckId: targetDeckId,
          sourceId,
          cardType: "image_occlusion",
          status: "draft",
          front: `Identify the occluded label on **${params.fileName}**`,
          back: `**${box.label}**${item.back ? ` — ${item.back}` : ""}`,
          hint: item.hint ?? null,
          sourceRef: item.sourceRef ?? params.fileName,
          tags: item.tags ?? [],
          occlusionImageId: savedImageMediaId,
          occlusionBoxes: boxes,
          activeOcclusionBoxId: box.id,
          fsrs,
          due: fsrs.due,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
          dirty: true,
        });
      }
    } else {
      const fsrs = createInitialFsrsState(now);
      draftCards.push({
        id: crypto.randomUUID(),
        deckId: targetDeckId,
        sourceId,
        cardType: item.cardType,
        status: "draft",
        front: item.front,
        back: item.back,
        clozeText:
          item.clozeText ?? (item.cardType === "cloze" ? item.front : null),
        hint: item.hint ?? null,
        sourceRef: item.sourceRef ?? params.fileName,
        tags: item.tags ?? [],
        occlusionImageId:
          item.cardType === "image_occlusion" ? savedImageMediaId : null,
        occlusionBoxes: boxes,
        activeOcclusionBoxId: boxes?.[0]?.id ?? null,
        fsrs,
        due: fsrs.due,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        dirty: true,
      });
    }
  }

  await db.cards.bulkPut(draftCards);

  return {
    deckId: targetDeckId,
    sourceId,
    cardCount: draftCards.length,
  };
}
