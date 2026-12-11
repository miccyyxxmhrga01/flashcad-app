"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = "flippyy-theme";

function sanitizePref(raw: string | null): ThemePreference {
  if (raw === "light" || raw === "dark" || raw === "system") return raw;
  return "light";
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyDomTheme(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  const bg = resolved === "dark" ? "#111526" : "#E5ECF7";

  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((m) => {
      (m as HTMLMetaElement).content = bg;
    });
  } else {
    const el = document.createElement("meta");
    el.name = "theme-color";
    el.content = bg;
    document.head.appendChild(el);
  }

  if (Capacitor.isNativePlatform()) {
    StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
    StatusBar.setStyle({
      style: resolved === "dark" ? Style.Dark : Style.Light,
    }).catch(() => {});
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>("light");
  const [resolved, setResolved] = useState<ResolvedTheme>("light");

  useEffect(() => {
    const saved = sanitizePref(localStorage.getItem(STORAGE_KEY));
    setPreferenceState(saved);
    const next = saved === "system" ? getSystemTheme() : saved;
    setResolved(next);
    applyDomTheme(next);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      const currentPref = sanitizePref(localStorage.getItem(STORAGE_KEY));
      if (currentPref === "system") {
        const sys = getSystemTheme();
        setResolved(sys);
        applyDomTheme(sys);
      }
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  const setPreference = (pref: ThemePreference) => {
    const clean = sanitizePref(pref);
    localStorage.setItem(STORAGE_KEY, clean);
    setPreferenceState(clean);
    const next = clean === "system" ? getSystemTheme() : clean;
    setResolved(next);
    applyDomTheme(next);
  };

  const toggleTheme = () => {
    const liveTheme =
      typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "dark"
        ? "dark"
        : resolved;
    setPreference(liveTheme === "dark" ? "light" : "dark");
  };

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
