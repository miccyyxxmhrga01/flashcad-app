import { createInitialFsrsState } from "@/lib/fsrs/scheduler";
import { db, getMeta, setMeta } from "@/lib/db/dexie";
import type { Deck, Flashcard, MediaBlob, OcclusionBox } from "@/types/flippyy";

const STARTER_DIAGRAM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 620" width="1000" height="620">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1000" y2="620" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#EDF2FA"/>
      <stop offset="100%" stop-color="#DFE6F1"/>
    </linearGradient>
    <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#38BDF8"/>
    </linearGradient>
    <linearGradient id="g2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FB7185"/>
      <stop offset="100%" stop-color="#FDBA74"/>
    </linearGradient>
    <linearGradient id="g3" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#10B981"/>
      <stop offset="100%" stop-color="#2DD4BF"/>
    </linearGradient>
  </defs>
  <rect width="1000" height="620" rx="36" fill="url(#bg)"/>
  <text x="500" y="76" text-anchor="middle" font-family="system-ui, sans-serif" font-size="30" font-weight="700" fill="#1C2333">Active Recall &amp; FSRS Memory Loop</text>
  <path d="M 330 220 C 430 140, 570 140, 670 220" stroke="#6366F1" stroke-width="6" fill="none" stroke-dasharray="10 8"/>
  <path d="M 730 350 C 700 470, 590 520, 500 520 C 410 520, 300 470, 270 350" stroke="#10B981" stroke-width="6" fill="none" stroke-dasharray="10 8"/>

  <!-- Box 1: Encoding -->
  <rect x="90" y="190" width="250" height="140" rx="26" fill="url(#g1)"/>
  <text x="215" y="252" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="700" fill="#FFFFFF">Encoding</text>
  <text x="215" y="292" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" fill="#E0F2FE">Atomic chunking</text>

  <!-- Box 2: Retrieval -->
  <rect x="660" y="190" width="250" height="140" rx="26" fill="url(#g2)"/>
  <text x="785" y="252" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="700" fill="#FFFFFF">Active Retrieval</text>
  <text x="785" y="292" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" fill="#FFF1F2">Self-testing effort</text>

  <!-- Box 3: Consolidation -->
  <rect x="365" y="420" width="270" height="140" rx="26" fill="url(#g3)"/>
  <text x="500" y="482" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="700" fill="#FFFFFF">Spaced FSRS</text>
  <text x="500" y="522" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" fill="#ECFDF5">Optimal intervals</text>
</svg>`;

let seedPromise: Promise<void> | null = null;

export async function ensureStarterDeck(): Promise<void> {
  if (typeof window === "undefined") return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const alreadySeeded = await getMeta("seeded_v1");
    if (alreadySeeded) return;

    const existingCount = await db.decks.count();
    if (existingCount > 0) {
      await setMeta("seeded_v1", "1");
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const deckId = "starter-welcome-flippyy";
    const diagramBlobId = "starter-diagram-memory-loop";

    const deck: Deck = {
      id: deckId,
      title: "Welcome to Flippyy",
      description:
        "A 5-card tour showing Q&A, Cloze blanks, KaTeX math, syntax-highlighted code, and interactive Image Occlusion—stored 100% offline.",
      lens: "general",
      gradient: "indigo_sky",
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      dirty: false,
    };

    const diagramBlob: MediaBlob = {
      id: diagramBlobId,
      sourceId: null,
      fileName: "memory-loop.svg",
      mimeType: "image/svg+xml",
      blob: new Blob([STARTER_DIAGRAM_SVG], { type: "image/svg+xml" }),
      size: STARTER_DIAGRAM_SVG.length,
      isRawDocument: false,
      createdAt: nowIso,
    };

    const occlusionBoxes: OcclusionBox[] = [
      {
        id: "occ-1",
        label: "Encoding",
        // Normalized 0..1000 matching viewBox 1000x620
        box2d: [306, 90, 532, 340],
      },
      {
        id: "occ-2",
        label: "Active Retrieval",
        box2d: [306, 660, 532, 910],
      },
      {
        id: "occ-3",
        label: "Spaced FSRS",
        box2d: [677, 365, 903, 635],
      },
    ];

    const mkFsrs = () => createInitialFsrsState(now);

    const cards: Flashcard[] = [
      {
        id: "starter-card-1",
        deckId,
        cardType: "basic",
        status: "approved",
        front: "Why does **Flippyy** keep flashcards atomic (one idea per card)?",
        back: "Atomic cards isolate a single memory cue so **FSRS** can accurately measure stability and prevent one forgotten sub-fact from failing the whole card.",
        hint: "Think about precision during spaced repetition.",
        sourceRef: "Flippyy Guide • Card Craft",
        tags: ["study-skills", "fsrs"],
        fsrs: mkFsrs(),
        due: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        dirty: false,
      },
      {
        id: "starter-card-2",
        deckId,
        cardType: "cloze",
        status: "approved",
        front:
          "In spaced repetition, {{c1::active recall::retrieval practice}} strengthens memory far more than {{c2::passive rereading}}.",
        back: "Testing yourself forces retrieval pathways to fire before seeing the answer.",
        clozeText:
          "In spaced repetition, {{c1::active recall::retrieval practice}} strengthens memory far more than {{c2::passive rereading}}.",
        hint: "What are you doing right now instead of skimming?",
        sourceRef: "Flippyy Guide • Cloze Demo",
        tags: ["cloze", "memory"],
        fsrs: mkFsrs(),
        due: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        dirty: false,
      },
      {
        id: "starter-card-3",
        deckId,
        cardType: "basic",
        status: "approved",
        front:
          "State the time complexity recurrence for binary search and its closed form:\n\n$$T(n) = T(n/2) + O(1)$$",
        back: "By Master Theorem Case 2 ($a=1, b=2, f(n)=O(1)$):\n\n$$T(n) = \\Theta(\\log n)$$",
        hint: "Each comparison halves the search space.",
        sourceRef: "STEM KaTeX Demo",
        tags: ["math", "algorithms"],
        fsrs: mkFsrs(),
        due: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        dirty: false,
      },
      {
        id: "starter-card-4",
        deckId,
        cardType: "basic",
        status: "approved",
        front:
          "What does this Python function return for `nums = [2, 7, 11, 15]`, `target = 9`?\n\n```python\ndef two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n```",
        back: "`[0, 1]` in **$O(n)$** time and **$O(n)$** space using a hash map lookup.",
        hint: "Check index `0` (`2`) and index `1` (`7`).",
        sourceRef: "Code Trace Demo",
        tags: ["code", "python"],
        fsrs: mkFsrs(),
        due: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        dirty: false,
      },
      {
        id: "starter-card-5",
        deckId,
        cardType: "image_occlusion",
        status: "approved",
        front: "Identify the hidden **retrieval** stage in the memory loop diagram.",
        back: "**Active Retrieval** — self-testing before checking the answer.",
        hint: "Occurs right after encoding.",
        sourceRef: "Image Occlusion Demo",
        tags: ["visual", "occlusion"],
        occlusionImageId: diagramBlobId,
        occlusionBoxes,
        activeOcclusionBoxId: "occ-2",
        fsrs: mkFsrs(),
        due: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        dirty: false,
      },
    ];

    await db.transaction("rw", db.decks, db.cards, db.mediaBlobs, async () => {
      await db.decks.put(deck);
      await db.mediaBlobs.put(diagramBlob);
      await db.cards.bulkPut(cards);
    });
    await setMeta("seeded_v1", "1");
  })();

  return seedPromise;
}
