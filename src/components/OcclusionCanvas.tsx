"use client";

import React, { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db/dexie";
import type { OcclusionBox } from "@/types/flippyy";

interface OcclusionCanvasProps {
  mediaId?: string | null;
  boxes: OcclusionBox[];
  activeBoxId?: string | null;
  revealed?: boolean;
  editable?: boolean;
  onSelectBox?: (boxId: string) => void;
  onChangeBoxes?: (boxes: OcclusionBox[]) => void;
}

export function OcclusionCanvas({
  mediaId,
  boxes,
  activeBoxId,
  revealed = false,
  editable = false,
  onSelectBox,
  onChangeBoxes,
}: OcclusionCanvasProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mediaId) {
      setImageUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;

    db.mediaBlobs.get(mediaId).then((row) => {
      if (cancelled) return;
      if (!row) {
        setImageUrl(null);
        return;
      }
      objectUrl = URL.createObjectURL(row.blob);
      setImageUrl(objectUrl);
    });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);

  const toNormalizedCoords = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, Math.round(((clientX - rect.left) / rect.width) * 1000)));
    const y = Math.max(0, Math.min(1000, Math.round(((clientY - rect.top) / rect.height) * 1000)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable || !drawMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalizedCoords(e.clientX, e.clientY);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable || !drawMode || !dragStart) return;
    setDragCurrent(toNormalizedCoords(e.clientX, e.clientY));
  };

  const handlePointerUp = () => {
    if (!editable || !drawMode || !dragStart || !dragCurrent) return;
    const ymin = Math.min(dragStart.y, dragCurrent.y);
    const ymax = Math.max(dragStart.y, dragCurrent.y);
    const xmin = Math.min(dragStart.x, dragCurrent.x);
    const xmax = Math.max(dragStart.x, dragCurrent.x);

    setDragStart(null);
    setDragCurrent(null);

    if (xmax - xmin < 25 || ymax - ymin < 25) return;

    const nextBox: OcclusionBox = {
      id: `occ-${crypto.randomUUID().slice(0, 6)}`,
      label: `Label ${boxes.length + 1}`,
      box2d: [ymin, xmin, ymax, xmax],
    };
    onChangeBoxes?.([...boxes, nextBox]);
    onSelectBox?.(nextBox.id);
    setDrawMode(false);
  };

  if (!imageUrl) {
    return (
      <div className="neu-inset rounded-2xl p-6 text-center text-xs text-[var(--text-muted)]">
        Diagram image unavailable locally. Sync or re-attach source to view.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 w-full">
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {drawMode
              ? "Drag across the image to draw a mask box"
              : `${boxes.length} occlusion mask${boxes.length === 1 ? "" : "s"}`}
          </span>
          <button
            type="button"
            onClick={() => setDrawMode((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${
              drawMode ? "neu-btn-gradient" : "neu-btn text-[var(--text-primary)]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{drawMode ? "Drawing..." : "Add Mask Box"}</span>
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={editable && drawMode ? { touchAction: "none" } : undefined}
        className={`relative w-full overflow-hidden rounded-2xl neu-inset ${
          editable && drawMode ? "cursor-crosshair" : ""
        }`}
      >
        <img
          src={imageUrl}
          alt="Diagram occlusion"
          draggable={false}
          className="block w-full h-auto select-none"
        />

        {boxes.map((box) => {
          const [ymin, xmin, ymax, xmax] = box.box2d;
          const isTarget = !activeBoxId || box.id === activeBoxId;
          const top = `${ymin / 10}%`;
          const left = `${xmin / 10}%`;
          const height = `${Math.max(2, (ymax - ymin) / 10)}%`;
          const width = `${Math.max(2, (xmax - xmin) / 10)}%`;

          const shouldMask = isTarget && !revealed;

          return (
            <div
              key={box.id}
              onClick={(e) => {
                if (!editable) return;
                e.stopPropagation();
                onSelectBox?.(box.id);
              }}
              style={{
                top,
                left,
                width,
                height,
                background: shouldMask
                  ? isTarget
                    ? "linear-gradient(135deg, #6366F1 0%, #38BDF8 100%)"
                    : "rgba(99, 102, 241, 0.25)"
                  : "rgba(16, 185, 129, 0.14)",
              }}
              className={`absolute rounded-lg transition-all duration-200 flex items-center justify-center ${
                editable ? "cursor-pointer" : ""
              } ${
                shouldMask
                  ? "border-2 border-white/80 shadow-md"
                  : "border-2 border-emerald-400"
              }`}
            >
              {shouldMask ? (
                <span className="text-[11px] font-bold text-white drop-shadow px-1 truncate">
                  {editable ? box.label : "?"}
                </span>
              ) : (
                <span className="rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                  {box.label}
                </span>
              )}

              {editable && activeBoxId === box.id && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeBoxes?.(boxes.filter((b) => b.id !== box.id));
                  }}
                  aria-label={`Remove ${box.label}`}
                  className="absolute -top-2.5 -right-2.5 h-5 w-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        {dragStart && dragCurrent && (
          <div
            style={{
              top: `${Math.min(dragStart.y, dragCurrent.y) / 10}%`,
              left: `${Math.min(dragStart.x, dragCurrent.x) / 10}%`,
              width: `${Math.abs(dragCurrent.x - dragStart.x) / 10}%`,
              height: `${Math.abs(dragCurrent.y - dragStart.y) / 10}%`,
            }}
            className="absolute rounded-lg border-2 border-dashed border-white bg-indigo-500/40 pointer-events-none"
          />
        )}
      </div>
    </div>
  );
}
