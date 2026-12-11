"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import {
  BookOpen,
  Camera,
  Cloud,
  CloudOff,
  Download,
  Layers,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useSync } from "@/components/SyncProvider";
import { useAppData } from "@/components/AppDataProvider";
import { PageTransition } from "@/components/PageTransition";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function normalizePath(path: string): string {
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

function isActiveRoute(pathname: string, href: string): boolean {
  const clean = normalizePath(pathname);
  if (href === "/") return clean === "/" || clean === "/deck" || clean === "/studio";
  return clean === href || clean.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { resolved, toggleTheme } = useTheme();
  const {
    online,
    syncing,
    signedIn,
    userEmail,
    userName,
    userAvatarUrl,
    pendingCount,
    outboxCount,
    syncNow,
  } = useSync();
  const { dueCount } = useAppData();

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  // Eagerly prefetch core dock routes on idle so tab taps feel instant with zero reload.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const routes = ["/", "/create", "/study", "/settings"];
    const run = () => {
      for (const r of routes) {
        router.prefetch(r);
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (
        cb: IdleRequestCallback,
        opts?: IdleRequestOptions
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(run, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 300);
    return () => window.clearTimeout(timer);
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (Capacitor.isNativePlatform()) return;
    if (window.matchMedia("(display-mode: standalone)").matches) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="isolate relative min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Ambient Periwinkle Aurora Mesh Behind Frosted Glass */}
      <div className="flippyy-aurora" aria-hidden="true" />

      {/* Sculpted Clay-Glass Top App Bar */}
      <header
        className="glass-bar sticky top-0 z-30 w-full px-4 sm:px-6 pb-3 pt-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <span className="neu-brand-tile h-10 w-10 rounded-[0.9rem] p-1.5 flex items-center justify-center shrink-0">
              <img
                src="/icons/flippyy-logo.svg"
                alt="Flippyy"
                className="h-full w-full object-contain"
              />
            </span>
            <div className="min-w-0">
              <div className="text-lg font-extrabold tracking-tight leading-tight gradient-text">
                Flippyy
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                AI Flashcards
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="neu-nav-pill rounded-full px-3 py-1.5 text-xs font-bold text-indigo-600 dark:text-sky-300 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            <button
              type="button"
              data-pressed={syncing ? "true" : "false"}
              onClick={() => syncNow()}
              title={
                signedIn
                  ? `${userName || userEmail || "Cloud"} — tap to sync`
                  : online
                  ? "Tap to sync"
                  : "Offline mode — local storage active"
              }
              className="neu-nav-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap"
            >
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-500" />
              ) : signedIn && userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt={userName || "Account"}
                  referrerPolicy="no-referrer"
                  className="h-4 w-4 rounded-full object-cover"
                />
              ) : online ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-amber-500" />
              )}
              <span>
                {syncing
                  ? "Syncing"
                  : !online
                  ? "Offline"
                  : signedIn
                  ? pendingCount > 0
                    ? `${pendingCount} pending`
                    : "Synced"
                  : "Local"}
              </span>
              {outboxCount > 0 && (
                <span className="ml-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                  {outboxCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="neu-nav-icon-btn h-10 w-10 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
            >
              {resolved === "dark" ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-500" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Focused Centered App Viewport (no z-index trap so z-50 sheets rise above dock) */}
      <main className="relative flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-36">
        <PageTransition>{children}</PageTransition>
      </main>

      {/* Glassmorphic Bottom Navigation Dock with Floating Raised Active Pill */}
      <nav
        aria-label="App navigation"
        className="fixed bottom-0 inset-x-0 z-40 px-4 pointer-events-none"
        style={{ paddingBottom: "max(0.85rem, env(safe-area-inset-bottom))" }}
      >
        <div className="glass-dock pointer-events-auto max-w-md mx-auto rounded-[1.85rem] p-2 grid grid-cols-4 items-center gap-1.5">
          <Link
            href="/"
            prefetch={true}
            data-active={isActiveRoute(pathname, "/") ? "true" : "false"}
            className={`neu-dock-tab min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] pt-1.5 pb-2.5 text-[11px] font-bold ${
              isActiveRoute(pathname, "/")
                ? "text-indigo-600 dark:text-sky-300"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Layers className="h-4.5 w-4.5" />
            <span>Library</span>
          </Link>

          <Link
            href="/create"
            prefetch={true}
            data-active={isActiveRoute(pathname, "/create") ? "true" : "false"}
            className="neu-dock-scan min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] py-1.5 text-[11px] font-extrabold"
          >
            <Camera className="h-4.5 w-4.5" />
            <span>Scan</span>
          </Link>

          <Link
            href="/study"
            prefetch={true}
            data-active={isActiveRoute(pathname, "/study") ? "true" : "false"}
            className={`neu-dock-tab min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] pt-1.5 pb-2.5 text-[11px] font-bold ${
              isActiveRoute(pathname, "/study")
                ? "text-indigo-600 dark:text-sky-300"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <span className="relative inline-flex">
              <BookOpen className="h-4.5 w-4.5" />
              {dueCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-extrabold text-white flex items-center justify-center ring-2 ring-[var(--neu-dock-badge-ring)]"
                  style={{ background: "var(--grad-accent)" }}
                >
                  {dueCount > 99 ? "99+" : dueCount}
                </span>
              )}
            </span>
            <span>Study</span>
          </Link>

          <Link
            href="/settings"
            prefetch={true}
            data-active={isActiveRoute(pathname, "/settings") ? "true" : "false"}
            className={`neu-dock-tab min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] pt-1.5 pb-2.5 text-[11px] font-bold ${
              isActiveRoute(pathname, "/settings")
                ? "text-indigo-600 dark:text-sky-300"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Settings className="h-4.5 w-4.5" />
            <span>Settings</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
