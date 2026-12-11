"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";

export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (Capacitor.isNativePlatform()) return;
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js")
      .catch(() => {
        // Ignore SW registration failures in unsupported contexts.
      });
  }, []);

  return null;
}
