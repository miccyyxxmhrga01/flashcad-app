"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export function SplashOverlay() {
  const [visible, setVisible] = useState(true);
  const [exitingEarly, setExitingEarly] = useState(false);
  const [cycle, setCycle] = useState(0);
  const finishedRef = useRef(false);

  const finishSplash = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (typeof document !== "undefined") {
      document.documentElement.dataset.splash = "done";
    }
    try {
      sessionStorage.setItem("flippyy-splash-seen", "1");
    } catch {
      // Ignore storage errors.
    }
    setVisible(false);
    setExitingEarly(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("flippyy:splash-done"));
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleReplay = () => {
      finishedRef.current = false;
      document.documentElement.dataset.splash = "ready";
      setExitingEarly(false);
      setVisible(true);
      setCycle((c) => c + 1);
    };
    window.addEventListener("flippyy:replay-intro", handleReplay);
    return () => window.removeEventListener("flippyy:replay-intro", handleReplay);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined" || !visible) return;
    if (document.documentElement.dataset.splash === "done" && cycle === 0) {
      finishedRef.current = true;
      setVisible(false);
      window.dispatchEvent(new CustomEvent("flippyy:splash-done"));
      return;
    }

    try {
      sessionStorage.setItem("flippyy-splash-seen", "1");
    } catch {
      // Ignore storage access errors.
    }

    const duration = exitingEarly ? 240 : 1260;
    const timer = window.setTimeout(finishSplash, duration);
    return () => window.clearTimeout(timer);
  }, [visible, exitingEarly, cycle, finishSplash]);

  if (!visible) return null;

  return (
    <div
      key={cycle}
      role="status"
      aria-label="Opening Flippyy"
      data-exiting={exitingEarly ? "true" : "false"}
      onClick={() => {
        if (!exitingEarly) setExitingEarly(true);
      }}
      onAnimationEnd={(e) => {
        if (e.currentTarget === e.target) {
          finishSplash();
        }
      }}
      className={`flippyy-splash fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5 px-6 ${
        exitingEarly ? "pointer-events-none" : "cursor-pointer"
      }`}
    >
      <div className="flippyy-aurora" aria-hidden="true" />

      <div className="flippyy-splash-emblem neu-brand-tile h-28 w-28 rounded-[2.1rem] p-4 flex items-center justify-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 128 128"
          fill="none"
          className="h-full w-full"
        >
          <defs>
            <linearGradient
              id="splash-warm"
              x1="18"
              y1="22"
              x2="86"
              y2="104"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="52%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#FDBA74" />
            </linearGradient>
            <linearGradient
              id="splash-primary"
              x1="40"
              y1="20"
              x2="106"
              y2="106"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="48%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>

          <g className="flippyy-splash-card-back">
            <rect
              x="20"
              y="22"
              width="58"
              height="78"
              rx="16"
              transform="rotate(-11 49 61)"
              fill="url(#splash-warm)"
            />
          </g>
          <g className="flippyy-splash-card-front">
            <g transform="rotate(6 74 63)">
              <rect
                x="44"
                y="22"
                width="60"
                height="82"
                rx="16"
                fill="url(#splash-primary)"
                stroke="#FFFFFF"
                strokeOpacity="0.7"
                strokeWidth="1.25"
              />
              <rect
                x="54"
                y="56"
                width="38"
                height="6.5"
                rx="3.25"
                fill="#FFFFFF"
                fillOpacity="0.94"
              />
              <rect
                x="54"
                y="69"
                width="28"
                height="6"
                rx="3"
                fill="#FFFFFF"
                fillOpacity="0.68"
              />
              <path
                d="M89 31 L91.3 36.7 L97 39 L91.3 41.3 L89 47 L86.7 41.3 L81 39 L86.7 36.7 Z"
                fill="#FFFFFF"
              />
            </g>
          </g>
        </svg>
      </div>

      <div className="flippyy-splash-wordmark text-center space-y-1">
        <div className="text-3xl font-extrabold tracking-tight gradient-text">
          Flippyy
        </div>
        <div className="text-xs font-semibold tracking-wider uppercase text-[var(--text-muted)]">
          AI Flashcard Studio
        </div>
      </div>

      <div className="neu-inset h-2 w-40 rounded-full p-0.5 overflow-hidden">
        <div
          className="flippyy-splash-progress-fill h-full w-full rounded-full"
          style={{ background: "var(--grad-primary)" }}
        />
      </div>
    </div>
  );
}
