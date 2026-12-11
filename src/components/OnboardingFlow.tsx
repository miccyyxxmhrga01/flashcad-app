"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Cloud,
  FileText,
  Layers,
  RotateCw,
  Smartphone,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { useSync } from "@/components/SyncProvider";

const ONBOARDING_KEY = "flippyy:onboarding:done";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function isOAuthReturnUrl(): boolean {
  if (typeof window === "undefined") return false;
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash || "";
  return (
    search.has("code") ||
    search.has("error") ||
    search.has("error_description") ||
    hash.includes("access_token=")
  );
}

export function OnboardingFlow() {
  const { configured, signedIn, signInWithGoogle } = useSync();

  const [open, setOpen] = useState(false);
  const [slide, setSlide] = useState(0);
  const [demoFlipped, setDemoFlipped] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [oauthErr, setOauthErr] = useState<string | null>(null);

  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const forcedReplayRef = useRef(false);

  const markDoneAndClose = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDING_KEY, "1");
    } catch {
      // Ignore storage access errors.
    }
    forcedReplayRef.current = false;
    setOpen(false);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const maybeOpenAfterSplash = () => {
      if (forcedReplayRef.current) {
        forcedReplayRef.current = false;
        setSlide(0);
        setDemoFlipped(false);
        setOauthErr(null);
        setOpen(true);
        return;
      }
      if (isOAuthReturnUrl()) return;
      try {
        const done = localStorage.getItem(ONBOARDING_KEY) === "1";
        if (!done) {
          setSlide(0);
          setDemoFlipped(false);
          setOauthErr(null);
          setOpen(true);
        }
      } catch {
        // Ignore storage errors.
      }
    };

    const handleReplay = () => {
      forcedReplayRef.current = true;
    };

    window.addEventListener("flippyy:splash-done", maybeOpenAfterSplash);
    window.addEventListener("flippyy:replay-intro", handleReplay);

    // If splash was already done on mount, check immediately.
    if (document.documentElement.dataset.splash === "done") {
      maybeOpenAfterSplash();
    }

    return () => {
      window.removeEventListener("flippyy:splash-done", maybeOpenAfterSplash);
      window.removeEventListener("flippyy:replay-intro", handleReplay);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setSlide((s) => Math.min(2, s + 1));
      } else if (e.key === "ArrowLeft") {
        setSlide((s) => Math.max(0, s - 1));
      } else if (e.key === "Escape") {
        markDoneAndClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, markDoneAndClose]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length === 0) return;

    const end = e.changedTouches[0];
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dy) > Math.abs(dx)) return;

    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = Math.abs(dx) / elapsed;
    if (Math.abs(dx) >= 48 || velocity > 0.15) {
      if (dx < 0) {
        setSlide((s) => Math.min(2, s + 1));
      } else {
        setSlide((s) => Math.max(0, s - 1));
      }
    }
  };

  const handleGoogleContinue = async () => {
    setGoogleBusy(true);
    setOauthErr(null);
    try {
      localStorage.setItem(ONBOARDING_KEY, "1");
    } catch {
      // Ignore storage access errors.
    }
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        setOauthErr(res.error);
        setGoogleBusy(false);
      }
    } catch (err) {
      setOauthErr(
        err instanceof Error ? err.message : "Could not open Google sign-in."
      );
      setGoogleBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Flippyy"
      className="flippyy-sheet-backdrop fixed inset-0 z-[55] flex items-center justify-center p-4 sm:p-6 bg-slate-900/35 backdrop-blur-xl"
      style={{
        paddingTop: "max(1rem, env(safe-area-inset-top))",
        paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
      }}
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{ touchAction: "pan-y" }}
        className="flippyy-sheet-panel glass-neu relative w-full max-w-md rounded-[2rem] p-5 sm:p-6 space-y-5 overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="neu-brand-tile h-8 w-8 rounded-xl p-1 flex items-center justify-center">
              <img
                src="/icons/flippyy-logo.svg"
                alt="Flippyy"
                className="h-full w-full object-contain"
              />
            </span>
            <span className="neu-pill rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-600 dark:text-sky-300">
              {slide + 1} / 3
            </span>
          </div>

          <button
            type="button"
            onClick={markDoneAndClose}
            className="neu-pill rounded-full px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]"
          >
            Skip
          </button>
        </div>

        {/* Slide Stage */}
        <div
          key={slide}
          className="flippyy-reveal-up min-h-[295px] flex flex-col justify-between gap-4"
        >
          {slide === 0 && (
            <>
              <div className="neu-inset rounded-3xl p-5 flex flex-col items-center justify-center gap-4 min-h-[188px]">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {[
                    { label: "PDF", icon: FileText, color: "text-rose-500" },
                    { label: "PPTX", icon: Layers, color: "text-amber-500" },
                    { label: "DOCX", icon: FileText, color: "text-sky-500" },
                    { label: "Photo", icon: Camera, color: "text-indigo-500" },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <span
                        key={item.label}
                        className="neu-raised-sm rounded-2xl px-3 py-2 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                        <span>{item.label}</span>
                      </span>
                    );
                  })}
                </div>

                <div
                  className="neu-btn-gradient rounded-2xl px-4 py-2.5 text-xs font-extrabold flex items-center gap-2"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Gemini AI Card Studio</span>
                </div>
              </div>

              <div className="space-y-1.5 text-center">
                <h2 className="text-xl font-extrabold tracking-tight">
                  Scan Docs, Slides &amp;{" "}
                  <span className="gradient-text">Photos</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  Upload PDFs, PowerPoint lectures, Word notes, or snap whiteboards. Flippyy turns them into Q&amp;A, Cloze, and Image Occlusion flashcards automatically.
                </p>
              </div>
            </>
          )}

          {slide === 1 && (
            <>
              <div className="flex flex-col items-center justify-center gap-2.5 min-h-[188px]">
                <div className="neu-card-3d w-full max-w-[300px]">
                  <button
                    type="button"
                    onClick={() => setDemoFlipped((v) => !v)}
                    aria-label="Tap to flip sample flashcard"
                    className="neu-card-inner w-full text-left cursor-pointer"
                    data-flipped={demoFlipped ? "true" : "false"}
                  >
                    <div className="neu-card-face glass-neu rounded-3xl p-4 min-h-[148px] flex flex-col justify-between">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-indigo-500 dark:text-sky-300">
                        <span>Tap Card to Flip</span>
                        <RotateCw className="h-3.5 w-3.5" />
                      </div>
                      <div className="text-sm font-extrabold text-center py-2">
                        Why does Big-O measure asymptotic growth?
                      </div>
                      <div className="text-[11px] text-center text-[var(--text-muted)]">
                        Interactive 3D FSRS Preview
                      </div>
                    </div>

                    <div className="neu-card-face neu-card-back glass-neu rounded-3xl p-4 min-h-[148px] flex flex-col justify-between absolute inset-0">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                        <span>Answer Revealed</span>
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-center leading-snug">
                        It compares runtime scaling as input <code className="font-mono">n</code> grows large, independent of hardware speed.
                      </div>
                      <div className="text-[11px] text-center text-[var(--text-muted)]">
                        Saved 100% offline with FSRS
                      </div>
                    </div>
                  </button>
                </div>

                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  <WifiOff className="h-3 w-3 text-emerald-500" />
                  <span>Works on planes, subways &amp; offline Android</span>
                </div>
              </div>

              <div className="space-y-1.5 text-center">
                <h2 className="text-xl font-extrabold tracking-tight">
                  Study Anywhere{" "}
                  <span className="gradient-text">Offline</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  Your decks, source docs, and smart FSRS review intervals live locally on your device—instant loading, zero internet required.
                </p>
              </div>
            </>
          )}

          {slide === 2 && (
            <>
              <div className="neu-inset rounded-3xl p-5 flex flex-col items-center justify-center gap-3 min-h-[188px]">
                <div className="flex items-center justify-center gap-3">
                  <span className="neu-raised-sm h-12 w-12 rounded-2xl flex items-center justify-center text-indigo-500">
                    <Layers className="h-5 w-5" />
                  </span>
                  <div className="h-1 w-6 rounded-full opacity-70" style={{ background: "var(--grad-primary)" }} />
                  <span className="neu-btn-gradient h-14 w-14 rounded-2xl flex items-center justify-center">
                    <Cloud className="h-6 w-6" />
                  </span>
                  <div className="h-1 w-6 rounded-full opacity-70" style={{ background: "var(--grad-primary)" }} />
                  <span className="neu-raised-sm h-12 w-12 rounded-2xl flex items-center justify-center text-sky-500">
                    <Smartphone className="h-5 w-5" />
                  </span>
                </div>

                <div className="text-[11px] font-bold text-center text-[var(--text-secondary)]">
                  Web PWA &harr; Cloud Sync &harr; Android App
                </div>

                {oauthErr && (
                  <div className="w-full rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-[11px] font-medium text-rose-600 dark:text-rose-300 text-center">
                    {oauthErr}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 text-center">
                <h2 className="text-xl font-extrabold tracking-tight">
                  Save &amp; Sync with{" "}
                  <span className="gradient-text">Google</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {configured
                    ? "Sign in with Google to back up your flashcards and review progress across your laptop and phone, or start offline anytime."
                    : "Your flashcards are saved offline locally on this device. You can enable Google / Supabase sync later in Settings."}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Interactive Slide Dots */}
        <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Onboarding slides">
          {[0, 1, 2].map((idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={slide === idx}
              aria-label={`Go to slide ${idx + 1}`}
              onClick={() => setSlide(idx)}
              className={`h-2 rounded-full transition-[width,background-color,opacity] duration-200 ease-[var(--ease-out)] ${
                slide === idx
                  ? "w-7 opacity-100"
                  : "w-2 bg-[var(--neu-border)] opacity-75"
              }`}
              style={slide === idx ? { background: "var(--grad-primary)" } : undefined}
            />
          ))}
        </div>

        {/* Footer Controls */}
        {slide < 2 ? (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={slide === 0}
              onClick={() => setSlide((s) => Math.max(0, s - 1))}
              className="neu-btn rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={() => setSlide((s) => Math.min(2, s + 1))}
              className="neu-btn-gradient rounded-2xl px-5 py-2.5 text-xs font-bold flex items-center gap-1.5"
            >
              <span>Next</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {configured && !signedIn && (
              <button
                type="button"
                disabled={googleBusy}
                onClick={handleGoogleContinue}
                className="neu-btn w-full rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-60"
              >
                <GoogleIcon />
                <span>
                  {googleBusy ? "Redirecting to Google..." : "Continue with Google"}
                </span>
              </button>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSlide(1)}
                className="neu-btn rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={markDoneAndClose}
                className="neu-btn-gradient flex-1 rounded-2xl px-5 py-3 text-xs sm:text-sm font-bold"
              >
                {signedIn || !configured ? "Start Studying" : "Start Studying Offline"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
