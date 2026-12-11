"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Network } from "@capacitor/network";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getMeta } from "@/lib/db/dexie";
import { ensureStarterDeck } from "@/lib/db/seed";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { syncWithCloud } from "@/lib/sync/syncEngine";
import type { SyncSummary } from "@/types/flippyy";

interface SyncContextValue extends SyncSummary {
  syncNow: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const pendingCount =
    useLiveQuery(async () => {
      const [d, c, l] = await Promise.all([
        db.decks.filter((x) => Boolean(x.dirty)).count(),
        db.cards.filter((x) => Boolean(x.dirty)).count(),
        db.reviewLogs.filter((x) => !x.synced).count(),
      ]);
      return d + c + l;
    }, []) ?? 0;

  const outboxCount = useLiveQuery(() => db.outbox.count(), []) ?? 0;

  const refreshAuth = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setUserEmail(null);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setUserEmail(user?.email ?? null);
  }, []);

  const syncNow = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    setLastError(null);
    try {
      const res = await syncWithCloud();
      if (res.syncedAt) {
        setLastSyncedAt(res.syncedAt);
      }
    } catch (err) {
      setLastError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }, [syncing]);

  useEffect(() => {
    ensureStarterDeck().catch(() => {});
    getMeta("last_synced_at").then((val) => {
      if (val) setLastSyncedAt(val);
    });
    refreshAuth().catch(() => {});

    if (typeof navigator !== "undefined") {
      setOnline(navigator.onLine);
    }

    const onOnline = () => {
      setOnline(true);
      syncNow().catch(() => {});
    };
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    let capCleanup: (() => void) | undefined;
    if (Capacitor.isNativePlatform()) {
      Network.getStatus()
        .then((s) => setOnline(s.connected))
        .catch(() => {});
      Network.addListener("networkStatusChange", (s) => {
        setOnline(s.connected);
        if (s.connected) {
          syncNow().catch(() => {});
        }
      })
        .then((handle) => {
          capCleanup = () => handle.remove();
        })
        .catch(() => {});
    }

    const supabase = getSupabaseClient();
    const authSub = supabase?.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      if (session?.user) {
        syncNow().catch(() => {});
      }
    });

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      capCleanup?.();
      authSub?.data.subscription.unsubscribe();
    };
  }, [refreshAuth, syncNow]);

  return (
    <SyncContext.Provider
      value={{
        online,
        configured,
        signedIn: Boolean(userEmail),
        userEmail,
        syncing,
        lastSyncedAt,
        pendingCount,
        outboxCount,
        lastError,
        syncNow,
        refreshAuth,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync must be used inside SyncProvider");
  return ctx;
}
