"use client";

import React from "react";

export function LibrarySkeleton() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading Flippyy library"
    >
      {/* Hero Banner Skeleton */}
      <div className="neu-raised rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2.5 flex-1">
          <div className="glass-skeleton h-4 w-36 rounded-full" />
          <div className="glass-skeleton h-7 w-64 max-w-full rounded-xl" />
          <div className="glass-skeleton h-4 w-72 max-w-full rounded-lg" />
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="glass-skeleton h-11 w-32 rounded-2xl" />
          <div className="glass-skeleton h-11 w-28 rounded-2xl" />
        </div>
      </div>

      {/* Search + New Deck Row Skeleton */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="neu-inset flex-1 h-12 rounded-2xl p-2 flex items-center">
          <div className="glass-skeleton h-5 w-48 rounded-lg ml-2" />
        </div>
        <div className="glass-skeleton h-12 w-32 rounded-2xl shrink-0" />
      </div>

      {/* Category Filter Pills Skeleton */}
      <div className="flex gap-2 overflow-hidden">
        {["w-16", "w-20", "w-20", "w-20", "w-20"].map((w, idx) => (
          <div key={idx} className={`glass-skeleton h-8 ${w} rounded-full`} />
        ))}
      </div>

      {/* Deck Cards Grid Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="neu-raised rounded-3xl p-5 space-y-4 overflow-hidden"
          >
            <div className="glass-skeleton h-2 w-full rounded-full" />
            <div className="space-y-2">
              <div className="glass-skeleton h-5 w-3/4 rounded-lg" />
              <div className="glass-skeleton h-3.5 w-full rounded-md" />
              <div className="glass-skeleton h-3.5 w-2/3 rounded-md" />
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="flex gap-2">
                <div className="glass-skeleton h-6 w-16 rounded-full" />
                <div className="glass-skeleton h-6 w-14 rounded-full" />
              </div>
              <div className="glass-skeleton h-9 w-24 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StudySkeleton() {
  return (
    <div
      className="max-w-2xl mx-auto space-y-5 pb-10"
      aria-busy="true"
      aria-label="Loading study session"
    >
      {/* Header Row Skeleton */}
      <div className="flex items-center justify-between gap-2">
        <div className="glass-skeleton h-9 w-24 rounded-full" />
        <div className="glass-skeleton h-4 w-32 rounded-full" />
        <div className="glass-skeleton h-8 w-20 rounded-full" />
      </div>

      {/* Progress Bar Skeleton */}
      <div className="neu-inset h-3 w-full rounded-full p-0.5">
        <div className="glass-skeleton h-full w-1/3 rounded-full" />
      </div>

      {/* 3D Card Skeleton */}
      <div className="neu-raised rounded-[2rem] p-6 sm:p-8 min-h-[340px] flex flex-col justify-between gap-6">
        <div className="flex items-center justify-between">
          <div className="glass-skeleton h-6 w-24 rounded-full" />
          <div className="glass-skeleton h-6 w-28 rounded-full" />
        </div>
        <div className="space-y-3 my-auto">
          <div className="glass-skeleton h-6 w-4/5 mx-auto rounded-xl" />
          <div className="glass-skeleton h-5 w-2/3 mx-auto rounded-lg" />
          <div className="glass-skeleton h-5 w-1/2 mx-auto rounded-lg" />
        </div>
        <div className="glass-skeleton h-4 w-40 mx-auto rounded-full" />
      </div>

      {/* Action / Rating Pills Skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass-skeleton h-14 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export function CreateSkeleton() {
  return (
    <div
      className="max-w-3xl mx-auto space-y-6"
      aria-busy="true"
      aria-label="Loading capture studio"
    >
      <div className="space-y-2">
        <div className="glass-skeleton h-7 w-64 rounded-xl" />
        <div className="glass-skeleton h-4 w-80 max-w-full rounded-lg" />
      </div>

      {/* Upload / Camera Dropzone Card */}
      <div className="neu-raised rounded-3xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="glass-skeleton h-28 rounded-2xl" />
          <div className="glass-skeleton h-28 rounded-2xl" />
        </div>
      </div>

      {/* Options Card */}
      <div className="neu-raised rounded-3xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="glass-skeleton h-12 rounded-xl" />
          <div className="glass-skeleton h-12 rounded-xl" />
          <div className="glass-skeleton h-12 rounded-xl" />
          <div className="glass-skeleton h-12 rounded-xl" />
        </div>
        <div className="glass-skeleton h-12 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function GeneratingCardsSkeleton() {
  return (
    <div
      className="neu-raised rounded-3xl p-5 space-y-3"
      aria-busy="true"
      aria-label="Generating flashcards"
    >
      <div className="flex items-center justify-between">
        <div className="glass-skeleton h-4 w-44 rounded-full" />
        <div className="glass-skeleton h-5 w-16 rounded-full" />
      </div>
      {[0, 1, 2].map((idx) => (
        <div key={idx} className="neu-inset rounded-2xl p-3.5 space-y-2">
          <div className="glass-skeleton h-4 w-3/4 rounded-md" />
          <div className="glass-skeleton h-3.5 w-1/2 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div
      className="max-w-3xl mx-auto space-y-6"
      aria-busy="true"
      aria-label="Loading settings"
    >
      <div className="space-y-2">
        <div className="glass-skeleton h-7 w-48 rounded-xl" />
        <div className="glass-skeleton h-4 w-72 max-w-full rounded-lg" />
      </div>

      <div className="neu-raised rounded-3xl p-5 space-y-3">
        <div className="glass-skeleton h-4 w-44 rounded-md" />
        <div className="flex gap-2.5">
          <div className="glass-skeleton h-9 w-20 rounded-full" />
          <div className="glass-skeleton h-9 w-20 rounded-full" />
          <div className="glass-skeleton h-9 w-20 rounded-full" />
        </div>
      </div>

      <div className="neu-raised rounded-3xl p-5 space-y-3">
        <div className="glass-skeleton h-4 w-40 rounded-md" />
        <div className="glass-skeleton h-11 w-full rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="glass-skeleton h-11 rounded-xl" />
          <div className="glass-skeleton h-11 rounded-xl" />
        </div>
      </div>

      <div className="neu-raised rounded-3xl p-5 space-y-3">
        <div className="glass-skeleton h-4 w-52 rounded-md" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="glass-skeleton h-16 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function DeckSkeleton() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading deck details"
    >
      <div className="glass-skeleton h-8 w-28 rounded-full" />
      <div className="neu-raised rounded-3xl p-6 space-y-4">
        <div className="glass-skeleton h-2 w-full rounded-full" />
        <div className="glass-skeleton h-7 w-64 max-w-full rounded-xl" />
        <div className="glass-skeleton h-4 w-80 max-w-full rounded-lg" />
        <div className="flex flex-wrap gap-2">
          <div className="glass-skeleton h-10 w-28 rounded-2xl" />
          <div className="glass-skeleton h-10 w-28 rounded-2xl" />
          <div className="glass-skeleton h-10 w-24 rounded-2xl" />
        </div>
      </div>
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="neu-raised rounded-2xl p-4 space-y-2">
            <div className="glass-skeleton h-4 w-4/5 rounded-md" />
            <div className="glass-skeleton h-3.5 w-2/3 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function StudioSkeleton() {
  return (
    <div
      className="space-y-5"
      aria-busy="true"
      aria-label="Loading card studio"
    >
      <div className="flex items-center justify-between">
        <div className="glass-skeleton h-8 w-36 rounded-full" />
        <div className="glass-skeleton h-10 w-32 rounded-2xl" />
      </div>
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="neu-raised rounded-3xl p-5 space-y-3">
            <div className="glass-skeleton h-4 w-32 rounded-md" />
            <div className="glass-skeleton h-20 w-full rounded-2xl" />
            <div className="glass-skeleton h-20 w-full rounded-2xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
