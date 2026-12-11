"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Camera,
  Cloud,
  CloudOff,
  Layers,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useSync } from "@/components/SyncProvider";

const NAV_ITEMS = [
  { href: "/", label: "Library", icon: Layers },
  { href: "/create", label: "Scan & Add", icon: Camera },
  { href: "/study", label: "Study", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname === "/deck" || pathname === "/studio";
  return pathname.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { resolved, toggleTheme } = useTheme();
  const { online, syncing, signedIn, pendingCount, outboxCount, syncNow } = useSync();

  const statusBadge = (
    <button
      type="button"
      onClick={() => syncNow()}
      title={online ? "Tap to sync" : "Offline mode — local storage active"}
      className="neu-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
    >
      {syncing ? (
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-500" />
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
        <span className="ml-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
          {outboxCount}
        </span>
      )}
    </button>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Left Rail */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:justify-between md:p-5 md:sticky md:top-0 md:h-[100dvh]">
        <div className="flex flex-col gap-6">
          <Link href="/" className="neu-raised rounded-2xl p-4 flex items-center gap-3">
            <img
              src="/icons/flippyy-logo.svg"
              alt="Flippyy"
              className="h-10 w-10 rounded-xl shrink-0"
            />
            <div>
              <div className="text-lg font-bold tracking-tight gradient-text">
                Flippyy
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                AI Flashcard Studio
              </div>
            </div>
          </Link>

          <nav className="flex flex-col gap-2.5" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActiveRoute(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all ${
                    active
                      ? "neu-btn-gradient"
                      : "neu-btn text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            {statusBadge}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="neu-btn rounded-full p-2.5 text-[var(--text-secondary)]"
            >
              {resolved === "dark" ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-500" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header
        className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 pb-3 pt-3 bg-[var(--bg-canvas)]/90 backdrop-blur-md"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <Link href="/" className="flex items-center gap-2.5">
          <img
            src="/icons/flippyy-logo.svg"
            alt="Flippyy"
            className="h-8 w-8 rounded-lg"
          />
          <span className="text-lg font-bold tracking-tight gradient-text">
            Flippyy
          </span>
        </Link>

        <div className="flex items-center gap-2">
          {statusBadge}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="neu-btn rounded-full p-2 text-[var(--text-secondary)]"
          >
            {resolved === "dark" ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-500" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-2 md:pt-7 pb-28 md:pb-10">
        {children}
      </main>

      {/* Mobile Bottom Neumorphic Dock */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 px-3 pt-2 bg-[var(--bg-canvas)]/92 backdrop-blur-md border-t border-[var(--neu-border)]"
        style={{ paddingBottom: "max(0.6rem, env(safe-area-inset-bottom))" }}
      >
        <div className="max-w-md mx-auto grid grid-cols-4 items-center gap-2">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold ${
              isActiveRoute(pathname, "/")
                ? "neu-inset text-indigo-500 dark:text-sky-300"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Layers className="h-4.5 w-4.5" />
            <span>Library</span>
          </Link>

          <Link
            href="/create"
            className="neu-btn-gradient flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-bold"
          >
            <Camera className="h-4.5 w-4.5" />
            <span>Scan</span>
          </Link>

          <Link
            href="/study"
            className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold ${
              isActiveRoute(pathname, "/study")
                ? "neu-inset text-indigo-500 dark:text-sky-300"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <BookOpen className="h-4.5 w-4.5" />
            <span>Study</span>
          </Link>

          <Link
            href="/settings"
            className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold ${
              isActiveRoute(pathname, "/settings")
                ? "neu-inset text-indigo-500 dark:text-sky-300"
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
