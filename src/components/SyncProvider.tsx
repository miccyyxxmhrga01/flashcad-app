"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Capacitor } from "@capacitor/core";
import { Network } from "@capacitor/network";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getMeta } from "@/lib/db/dexie";
import { ensureStarterDeck } from "@/lib/db/seed";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { syncWithCloud } from "@/lib/sync/syncEngine";
import { clearAppDataSnapshot } from "@/components/AppDataProvider";
import type { SyncSummary } from "@/types/flippyy";

interface UserMetaFields {
  userName: string | null;
  userAvatarUrl: string | null;
  authProvider: string | null;
}

function extractUserMeta(
  user:
    | {
        user_metadata?: Record<string, unknown>;
        app_metadata?: Record<string, unknown>;
      }
    | null
    | undefined
): UserMetaFields {
  if (!user) {
    return { userName: null, userAvatarUrl: null, authProvider: null };
  }
  const um = user.user_metadata ?? {};
  const am = user.app_metadata ?? {};
  const rawName = um.full_name ?? um.name;
  const userName =
    typeof rawName === "string" && rawName.trim() ? rawName.trim() : null;

  const rawAvatar = um.avatar_url ?? um.picture;
  const userAvatarUrl =
    typeof rawAvatar === "string" && rawAvatar.startsWith("https://")
      ? rawAvatar
      : null;

  const rawProvider = am.provider;
  const authProvider =
    typeof rawProvider === "string" && rawProvider.trim()
      ? rawProvider.trim()
      : null;

  return { userName, userAvatarUrl, authProvider };
}

interface SyncContextValue extends SyncSummary {
  syncNow: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  signInWithGoogle: () => Promise<{ error?: string }>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);
  const [authProvider, setAuthProvider] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const syncingRef = useRef(false);
  const initialSyncedRef = useRef(false);
  const configured = isSupabaseConfigured();

  const pendingCount =
    useLiveQuery(async () => {
      const [d, s, c, l] = await Promise.all([
        db.decks.filter((x) => Boolean(x.dirty)).count(),
        db.sources.filter((x) => Boolean(x.dirty)).count(),
        db.cards.filter((x) => Boolean(x.dirty)).count(),
        db.reviewLogs.filter((x) => !x.synced).count(),
      ]);
      return d + s + c + l;
    }, []) ?? 0;

  const outboxCount = useLiveQuery(() => db.outbox.count(), []) ?? 0;

  const refreshAuth = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setUserId(null);
      setUserEmail(null);
      setUserName(null);
      setUserAvatarUrl(null);
      setAuthProvider(null);
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const uid = session?.user?.id ?? null;
    const meta = extractUserMeta(session?.user);
    setUserId(uid);
    setUserEmail(session?.user?.email ?? null);
    setUserName(meta.userName);
    setUserAvatarUrl(meta.userAvatarUrl);
    setAuthProvider(meta.authProvider);
    if (uid) {
      const ts = await getMeta(`last_synced_at:${uid}`);
      setLastSyncedAt(ts);
    } else {
      setLastSyncedAt(null);
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<{
    error?: string;
  }> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        error:
          "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      };
    }

    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/settings`
        : undefined;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });

    if (error) {
      const msg = error.message || "Google sign-in failed.";
      if (/provider is not enabled|unsupported provider/i.test(msg)) {
        return {
          error:
            "Google sign-in is not enabled yet in Supabase. Enable the Google provider in Supabase Dashboard → Authentication → Providers.",
        };
      }
      return { error: msg };
    }

    return {};
  }, []);

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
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
      syncingRef.current = false;
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let disposed = false;

    ensureStarterDeck().catch(() => {});
    refreshAuth()
      .then(() => {
        if (!disposed && !initialSyncedRef.current) {
          initialSyncedRef.current = true;
          syncNow().catch(() => {});
        }
      })
      .catch(() => {});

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
        .then((s) => {
          if (!disposed) setOnline(s.connected);
        })
        .catch(() => {});
      Network.addListener("networkStatusChange", (s) => {
        if (disposed) return;
        setOnline(s.connected);
        if (s.connected) {
          syncNow().catch(() => {});
        }
      })
        .then((handle) => {
          if (disposed) {
            handle.remove();
          } else {
            capCleanup = () => handle.remove();
          }
        })
        .catch(() => {});
    }

    const supabase = getSupabaseClient();
    const authSub = supabase?.auth.onAuthStateChange((event, session) => {
      const uid = session?.user?.id ?? null;
      const meta = extractUserMeta(session?.user);
      setUserId(uid);
      setUserEmail(session?.user?.email ?? null);
      setUserName(meta.userName);
      setUserAvatarUrl(meta.userAvatarUrl);
      setAuthProvider(meta.authProvider);
      if (event === "SIGNED_IN" && session?.user) {
        syncNow().catch(() => {});
      }
      if (event === "SIGNED_OUT") {
        clearAppDataSnapshot();
        setLastSyncedAt(null);
        setLastError(null);
      }
    });

    return () => {
      disposed = true;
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
        signedIn: Boolean(userId),
        userEmail,
        userName,
        userAvatarUrl,
        authProvider,
        syncing,
        lastSyncedAt,
        pendingCount,
        outboxCount,
        lastError,
        syncNow,
        refreshAuth,
        signInWithGoogle,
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
