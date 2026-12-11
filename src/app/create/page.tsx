"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import {
  Camera as CameraIcon,
  FileText,
  HardDrive,
  Inbox,
  Layers,
  ListTree,
  Sparkles,
  Upload,
} from "lucide-react";
import { queueOfflineCapture } from "@/lib/db/dexie";
import {
  MAX_UPLOAD_BYTES,
  VERCEL_RECOMMENDED_BYTES,
  resolveMediaInfo,
  SUPPORTED_FILE_ACCEPT,
} from "@/lib/ai/mime";
import {
  generateAndSaveToDexie,
  requestOutlineFromServer,
} from "@/lib/ai/clientActions";
import { useSync } from "@/components/SyncProvider";
import { useAppData } from "@/components/AppDataProvider";
import {
  CreateSkeleton,
  GeneratingCardsSkeleton,
} from "@/components/Skeletons";
import type {
  DensityLevel,
  OutlineSection,
  SubjectLens,
} from "@/types/flippyy";

function CreateInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedDeckId = searchParams.get("deckId");
  const { online } = useSync();
  const { decks, createUi, setCreateUi } = useAppData();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [mimeType, setMimeType] = useState<string>("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const targetDeckId = preselectedDeckId || createUi.targetDeckId;
  const newDeckTitle = createUi.newDeckTitle;
  const lens = createUi.lens;
  const density = createUi.density;
  const maxCards = createUi.maxCards;
  const keepOffline = createUi.keepOffline;

  const setTargetDeckId = (val: string) =>
    setCreateUi((prev) => ({ ...prev, targetDeckId: val }));
  const setNewDeckTitle = (val: string) =>
    setCreateUi((prev) => ({ ...prev, newDeckTitle: val }));
  const setLens = (val: React.SetStateAction<SubjectLens>) =>
    setCreateUi((prev) => ({
      ...prev,
      lens: typeof val === "function" ? val(prev.lens) : val,
    }));
  const setDensity = (val: DensityLevel) =>
    setCreateUi((prev) => ({ ...prev, density: val }));
  const setMaxCards = (val: number) =>
    setCreateUi((prev) => ({ ...prev, maxCards: val }));
  const setKeepOffline = (val: boolean) =>
    setCreateUi((prev) => ({ ...prev, keepOffline: val }));

  const [outlineLoading, setOutlineLoading] = useState(false);
  const [sections, setSections] = useState<OutlineSection[] | null>(null);
  const [selectedSectionIds, setSelectedSectionIds] = useState<Set<string>>(
    new Set()
  );

  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offerOutboxFallback, setOfferOutboxFallback] = useState(false);

  useEffect(() => {
    if (preselectedDeckId) {
      setCreateUi((prev) =>
        prev.targetDeckId === preselectedDeckId
          ? prev
          : { ...prev, targetDeckId: preselectedDeckId }
      );
    }
  }, [preselectedDeckId, setCreateUi]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearSelectedMedia = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setFileName("");
    setMimeType("");
    setPreviewUrl(null);
    setNewDeckTitle("");
    setSections(null);
    setSelectedSectionIds(new Set());
    setOfferOutboxFallback(false);
  };

  const acceptBlob = (blob: Blob, name: string, typeHint?: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setSections(null);
    setSelectedSectionIds(new Set());
    setOfferOutboxFallback(false);

    if (blob.size === 0) {
      setErrorMsg(`"${name}" is empty.`);
      return;
    }
    if (blob.size > MAX_UPLOAD_BYTES) {
      setErrorMsg(
        `"${name}" is ${(blob.size / (1024 * 1024)).toFixed(1)} MB (limit is 20 MB).`
      );
      return;
    }

    const info = resolveMediaInfo(name, typeHint || blob.type);
    if (!info) {
      setErrorMsg(
        `Unsupported file "${name}". Use PDF, PPTX, DOCX, or a raster image (PNG/JPG/WebP/HEIC).`
      );
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(blob);
    setFileName(name);
    setMimeType(info.mimeType);
    setNewDeckTitle(name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    if (info.category === "image") {
      setPreviewUrl(URL.createObjectURL(blob));
      setLens((prev) => (prev === "auto" ? "visual" : prev));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) acceptBlob(file, file.name, file.type);
    e.target.value = "";
  };

  const handleSnapPhoto = async () => {
    setErrorMsg(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const photo = await Camera.getPhoto({
          quality: 85,
          resultType: CameraResultType.DataUrl,
          source: CameraSource.Prompt,
        });
        if (!photo.dataUrl) return;
        const res = await fetch(photo.dataUrl);
        const blob = await res.blob();
        const ext = photo.format || "jpeg";
        acceptBlob(blob, `flippyy-snap-${Date.now()}.${ext}`, blob.type);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes("cancel")) {
          setErrorMsg(`Camera error: ${msg}`);
        }
      }
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleScanOutline = async () => {
    if (!selectedFile || !fileName) return;
    setOutlineLoading(true);
    setErrorMsg(null);
    try {
      const outline = await requestOutlineFromServer(selectedFile, fileName);
      const mapped: OutlineSection[] = outline.sections.map((s, idx) => ({
        id: `sec-${idx + 1}`,
        title: s.title,
        startPage: s.startPage,
        endPage: s.endPage,
        summary: s.summary,
      }));
      setSections(mapped);
      setSelectedSectionIds(new Set(mapped.map((s) => s.id)));
      if (!newDeckTitle) setNewDeckTitle(outline.suggestedTitle);
      setLens(outline.detectedLens);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to scan outline.");
    } finally {
      setOutlineLoading(false);
    }
  };

  const saveCurrentToOutbox = async () => {
    if (!selectedFile || !fileName) return;
    await queueOfflineCapture({
      fileName,
      mimeType,
      size: selectedFile.size,
      blob: selectedFile,
      deckId: targetDeckId || null,
      newDeckTitle: newDeckTitle || fileName,
      lens,
      density,
      maxCards,
      keepOffline,
    });
    setStatusMsg(
      `Saved "${fileName}" to your Offline Outbox! Process it from Library once back online.`
    );
    clearSelectedMedia();
  };

  const handleGenerate = async () => {
    if (!selectedFile || !fileName) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setOfferOutboxFallback(false);

    if (!online) {
      await saveCurrentToOutbox();
      return;
    }

    setGenerating(true);
    try {
      let startPage: number | undefined;
      let endPage: number | undefined;
      if (sections && selectedSectionIds.size > 0) {
        const picked = sections.filter((s) => selectedSectionIds.has(s.id));
        if (picked.length > 0 && picked.length < sections.length) {
          startPage = Math.min(...picked.map((s) => s.startPage));
          endPage = Math.max(...picked.map((s) => s.endPage));
        }
      }

      const res = await generateAndSaveToDexie({
        file: selectedFile,
        fileName,
        mimeType,
        deckId: targetDeckId || null,
        newDeckTitle: newDeckTitle || null,
        lens,
        density,
        maxCards,
        startPage,
        endPage,
        keepOffline,
        outline: sections ?? undefined,
      });

      router.push(
        `/studio?deckId=${encodeURIComponent(res.deckId)}&draft=1&sourceId=${encodeURIComponent(res.sourceId)}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Generation failed.";
      setErrorMsg(msg);
      setOfferOutboxFallback(true);
    } finally {
      setGenerating(false);
    }
  };

  const isDocument = Boolean(selectedFile) && !mimeType.startsWith("image/");
  const isLargeForVercel =
    Boolean(selectedFile) && selectedFile!.size > VERCEL_RECOMMENDED_BYTES;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight">
          Scan or Upload <span className="gradient-text">Study Material</span>
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Supports PDF, PowerPoint (.pptx), Word (.docx), and whiteboard or textbook photos.
        </p>
      </div>

      {/* Dropzone & Camera Capture */}
      <section className="neu-raised rounded-[1.75rem] p-5 sm:p-6 space-y-4">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) acceptBlob(file, file.name, file.type);
          }}
          className="neu-inset rounded-2xl p-6 text-center space-y-4"
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected preview"
              className="max-h-56 mx-auto rounded-xl object-contain shadow"
            />
          ) : selectedFile ? (
            <div className="flex flex-col items-center gap-2 py-3">
              <FileText className="h-10 w-10 text-indigo-500" />
              <div className="text-sm font-bold">{fileName}</div>
              <div className="text-xs text-[var(--text-muted)]">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • {mimeType}
              </div>
            </div>
          ) : (
            <div className="space-y-2 py-2">
              <Upload className="h-9 w-9 mx-auto text-indigo-400" />
              <div className="text-sm font-semibold">
                Drop a PDF, PPTX, DOCX, or Image here
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Or pick a file / snap a photo directly with your camera
              </div>
            </div>
          )}

          {isLargeForVercel && (
            <div className="text-[11px] font-medium text-amber-600 dark:text-amber-300">
              Heads up: files over 4 MB may hit Vercel serverless payload caps (works fine locally).
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSnapPhoto}
              className="neu-btn-gradient rounded-2xl px-5 py-2.5 text-sm font-bold flex items-center gap-2"
            >
              <CameraIcon className="h-4 w-4" />
              <span>Snap Photo</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="neu-btn rounded-2xl px-4 py-2.5 text-sm font-semibold flex items-center gap-2"
            >
              <Upload className="h-4 w-4 text-indigo-500" />
              <span>Choose File</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORTED_FILE_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Optional Outline Scoping */}
        {isDocument && online && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Long slide deck or textbook? Scan its outline first to pick specific pages.
              </span>
              <button
                type="button"
                disabled={outlineLoading || generating}
                onClick={handleScanOutline}
                className="neu-btn rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <ListTree className="h-3.5 w-3.5 text-indigo-500" />
                <span>{outlineLoading ? "Scanning..." : "Scan Outline"}</span>
              </button>
            </div>

            {sections && (
              <div className="neu-inset rounded-2xl p-3.5 space-y-2 max-h-60 overflow-y-auto scroll-contain">
                {sections.map((sec) => {
                  const checked = selectedSectionIds.has(sec.id);
                  return (
                    <label
                      key={sec.id}
                      className="flex items-start gap-2.5 p-2 rounded-xl cursor-pointer hover:bg-white/20 dark:hover:bg-white/5"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = new Set(selectedSectionIds);
                          if (next.has(sec.id)) next.delete(sec.id);
                          else next.add(sec.id);
                          setSelectedSectionIds(next);
                        }}
                        className="mt-1 accent-indigo-500"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold">
                          {sec.title}{" "}
                          <span className="font-normal text-[var(--text-muted)]">
                            (p. {sec.startPage}–{sec.endPage})
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {sec.summary}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Generation Options */}
      <section className="neu-raised rounded-[1.75rem] p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-indigo-500" />
              Target Deck
            </span>
            <select
              value={targetDeckId}
              onChange={(e) => setTargetDeckId(e.target.value)}
              className="neu-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            >
              <option value="">+ Create New Deck</option>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </label>

          {!targetDeckId && (
            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                New Deck Title
              </span>
              <input
                type="text"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
                placeholder="e.g. Biology Chapter 5"
                className="neu-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
          )}
        </div>

        {/* Subject Lens */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            Subject Lens
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["auto", "Auto Detect"],
                ["general", "General"],
                ["stem", "STEM & Code"],
                ["visual", "Visual / Occlusion"],
                ["language", "Language"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-active={lens === val}
                onClick={() => setLens(val)}
                className="neu-pill rounded-full px-3.5 py-1.5 text-xs font-semibold"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Density & Max Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="space-y-2">
            <div className="text-xs font-bold text-[var(--text-secondary)]">
              Card Density
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["high_yield", "High-Yield"],
                  ["balanced", "Balanced"],
                  ["thorough", "Thorough"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  data-active={density === val}
                  onClick={() => setDensity(val)}
                  className="neu-pill rounded-full px-3 py-1.5 text-xs font-semibold"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="space-y-2 block">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)]">
              <span>Target Card Count</span>
              <span className="gradient-text font-extrabold">{maxCards} cards</span>
            </div>
            <input
              type="range"
              min={5}
              max={35}
              step={5}
              value={maxCards}
              onChange={(e) => setMaxCards(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </label>
        </div>

        {/* Keep Offline Toggle */}
        <label className="neu-inset rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-4 w-4 text-emerald-500 shrink-0" />
            <div>
              <div className="text-xs font-bold">Keep original source file offline</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Flashcards & diagram crops are always saved offline automatically.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={keepOffline}
            onChange={(e) => setKeepOffline(e.target.checked)}
            className="h-4 w-4 accent-indigo-500"
          />
        </label>

        {errorMsg && (
          <div className="neu-inset rounded-xl p-3.5 space-y-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
            <div>{errorMsg}</div>
            {offerOutboxFallback && selectedFile && (
              <button
                type="button"
                onClick={saveCurrentToOutbox}
                className="neu-btn rounded-xl px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Inbox className="h-3.5 w-3.5 text-amber-500" />
                <span>Save to Offline Outbox for Later</span>
              </button>
            )}
          </div>
        )}

        {statusMsg && (
          <div className="neu-inset rounded-xl p-3.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300 flex items-center gap-2">
            <Inbox className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={!selectedFile || generating}
          onClick={handleGenerate}
          className="neu-btn-gradient w-full rounded-2xl py-3.5 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Sparkles className="h-4.5 w-4.5" />
          <span>
            {generating
              ? "Generating Flashcards with Gemini..."
              : online
              ? "Generate Flashcards"
              : "Save to Offline Outbox"}
          </span>
        </button>
      </section>

      {(generating || outlineLoading) && <GeneratingCardsSkeleton />}
    </div>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={<CreateSkeleton />}>
      <CreateInner />
    </Suspense>
  );
}
