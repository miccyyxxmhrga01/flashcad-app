"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import {
  Check,
  Cloud,
  Database,
  Download,
  RefreshCw,
  Server,
  Smartphone,
  Sparkles,
  Upload,
} from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/ThemeProvider";
import { useSync } from "@/components/SyncProvider";
import {
  clearAppDataSnapshot,
  useAppData,
} from "@/components/AppDataProvider";
import { SettingsSkeleton } from "@/components/Skeletons";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  clearSyncedLocalData,
  exportFullBackupJson,
  importFullBackupJson,
} from "@/lib/db/dexie";
import { downloadOrShareBlob } from "@/lib/export/exporters";
import {
  getApiBaseUrl,
  setCustomApiBaseUrl,
  testServerConnection,
} from "@/lib/api/client";

function GoogleGlyph() {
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

function SettingsInner() {
  const { preference, setPreference } = useTheme();
  const {
    configured,
    signedIn,
    userEmail,
    userName,
    userAvatarUrl,
    authProvider,
    syncing,
    lastSyncedAt,
    pendingCount,
    lastError,
    syncNow,
    refreshAuth,
    signInWithGoogle,
  } = useSync();
  const { hydrated, storageStats } = useAppData();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);

  const [apiUrl, setApiUrl] = useState("");
  const [connStatus, setConnStatus] = useState<{
    text: string;
    tone: "ok" | "err" | "info";
  } | null>(null);

  const [backupMsg, setBackupMsg] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setApiUrl(getApiBaseUrl());
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const oauthErr = params.get("error_description") || params.get("error");
      if (oauthErr) {
        setAuthMsg({ text: oauthErr, tone: "err" });
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
  }, []);

  useEffect(() => {
    setAvatarBroken(false);
  }, [userAvatarUrl]);

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setAuthMsg(null);
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        setAuthMsg({ text: res.error, tone: "err" });
        setGoogleBusy(false);
      }
    } catch (err) {
      setAuthMsg({
        text: err instanceof Error ? err.message : "Google sign-in failed.",
        tone: "err",
      });
      setGoogleBusy(false);
    }
  };

  const handleAuth = async (mode: "signin" | "signup") => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    if (!email.trim() || !password) {
      setAuthMsg({
        text: "Please enter both email and password.",
        tone: "err",
      });
      return;
    }

    setAuthBusy(true);
    setAuthMsg(null);
    try {
      const res =
        mode === "signin"
          ? await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            })
          : await supabase.auth.signUp({ email: email.trim(), password });
      if (res.error) throw res.error;
      await refreshAuth();
      setAuthMsg({
        text:
          mode === "signup"
            ? res.data.session
              ? "Account created and signed in!"
              : "Account created! Check your inbox to confirm your email before signing in."
            : "Signed in and syncing!",
        tone: "ok",
      });
      if (res.data.session) {
        syncNow().catch(() => {});
      }
    } catch (err) {
      setAuthMsg({
        text: err instanceof Error ? err.message : "Authentication failed.",
        tone: "err",
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await clearSyncedLocalData();
      clearAppDataSnapshot();
      await refreshAuth();
      setAuthMsg({
        text: "Signed out and cleared account cache on this device.",
        tone: "ok",
      });
    } catch (err) {
      setAuthMsg({
        text: err instanceof Error ? err.message : "Sign out failed.",
        tone: "err",
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTestServer = async () => {
    setConnStatus({ text: "Validating and testing connection...", tone: "info" });
    try {
      const normalized = setCustomApiBaseUrl(apiUrl);
      setApiUrl(normalized);
      const res = await testServerConnection(normalized);
      if (res.ok) {
        setConnStatus({
          text: `Connected!${res.model ? ` Model: ${res.model}` : ""}${
            res.geminiConfigured !== undefined
              ? ` • Gemini Key: ${res.geminiConfigured ? "Configured" : "Missing"}`
              : ""
          }`,
          tone: "ok",
        });
      } else {
        setConnStatus({
          text: `Connection failed: ${res.error || "Unknown error"}`,
          tone: "err",
        });
      }
    } catch (err) {
      setConnStatus({
        text: err instanceof Error ? err.message : "Invalid server URL.",
        tone: "err",
      });
    }
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackupJson();
    await downloadOrShareBlob(
      `flippyy-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      "application/json"
    );
    setBackupMsg({ text: "Backup exported.", tone: "ok" });
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importFullBackupJson(text);
      setBackupMsg({
        text: `Imported ${res.decks} decks and ${res.cards} cards.`,
        tone: "ok",
      });
    } catch (err) {
      setBackupMsg({
        text: err instanceof Error ? err.message : "Import failed.",
        tone: "err",
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">
          Flippyy <span className="gradient-text">Settings</span>
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Theme, cloud sync, offline storage, and Android backend connection.
        </p>
      </div>

      {/* Theme & Opening Tour */}
      <section className="neu-raised rounded-3xl p-5 space-y-4">
        <div className="space-y-3">
          <div className="text-sm font-bold">Appearance (Periwinkle Dawn)</div>
          <div className="flex flex-wrap gap-2.5">
            {(["light", "dark", "system"] as ThemePreference[]).map((opt) => (
              <button
                key={opt}
                type="button"
                data-active={preference === opt}
                onClick={() => setPreference(opt)}
                className="neu-pill rounded-full px-4 py-2 text-xs font-bold capitalize"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--neu-border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold">Splash & Intro Tour</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Preview the opening animation and 3-slide welcome guide.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("flippyy:replay-intro"));
              }
            }}
            className="neu-btn rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            <span>Replay Intro</span>
          </button>
        </div>
      </section>

      {/* Cloud Sync (Supabase) */}
      <section className="neu-raised rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Cloud className="h-4.5 w-4.5 text-indigo-500" />
            <span>Cloud Sync (Supabase)</span>
          </div>
          {signedIn && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => syncNow()}
              className="neu-btn-gradient rounded-xl px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Sync Now"}</span>
            </button>
          )}
        </div>

        {!configured ? (
          <div className="neu-inset rounded-2xl p-4 text-xs text-[var(--text-secondary)] space-y-1.5">
            <div className="font-bold text-[var(--text-primary)]">
              Running in Local-First Offline Mode
            </div>
            <p>
              To enable multi-device cloud sync, add{" "}
              <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
              <code className="font-mono">.env.local</code> and run{" "}
              <code className="font-mono">supabase/schema.sql</code>.
            </p>
          </div>
        ) : signedIn ? (
          <div className="neu-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 min-w-0">
              {userAvatarUrl && !avatarBroken ? (
                <img
                  src={userAvatarUrl}
                  alt={userName || userEmail || "Account"}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarBroken(true)}
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-[var(--neu-rim)] shrink-0"
                />
              ) : (
                <div
                  className="h-10 w-10 rounded-full flex items-center justify-center text-white font-extrabold text-sm shrink-0"
                  style={{ background: "var(--grad-primary)" }}
                >
                  {(userName || userEmail || "F").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold truncate">
                    {userName || userEmail}
                  </span>
                  {authProvider && (
                    <span className="neu-pill rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-600 dark:text-sky-300">
                      {authProvider}
                    </span>
                  )}
                </div>
                {userName && userEmail && (
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    {userEmail}
                  </div>
                )}
                <div className="text-[var(--text-muted)] mt-0.5">
                  Pending changes: {pendingCount} • Last synced:{" "}
                  {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : "Never"}
                </div>
                {lastError && (
                  <div className="text-rose-600 dark:text-rose-300 mt-1">
                    {lastError}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignOut}
              className="neu-btn rounded-xl px-3.5 py-2 font-semibold shrink-0"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              disabled={googleBusy || authBusy}
              onClick={handleGoogleSignIn}
              className="neu-btn w-full rounded-2xl px-4 py-3 text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-60"
            >
              <GoogleGlyph />
              <span>
                {googleBusy ? "Redirecting to Google..." : "Continue with Google"}
              </span>
            </button>

            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <div className="h-px flex-1 bg-[var(--neu-border)]" />
              <span>or use email &amp; password</span>
              <div className="h-px flex-1 bg-[var(--neu-border)]" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAuth("signin");
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="neu-input rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="neu-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={authBusy || googleBusy}
                  className="neu-btn-gradient rounded-xl px-4 py-2 text-xs font-bold"
                >
                  {authBusy ? "Working..." : "Sign In"}
                </button>
                <button
                  type="button"
                  disabled={authBusy || googleBusy}
                  onClick={() => handleAuth("signup")}
                  className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        )}

        {authMsg && (
          <div
            className={`neu-inset rounded-xl px-3.5 py-2 text-xs font-medium ${
              authMsg.tone === "err"
                ? "text-rose-600 dark:text-rose-300"
                : "text-emerald-600 dark:text-emerald-300"
            }`}
          >
            {authMsg.text}
          </div>
        )}
      </section>

      {/* Android & AI Backend Endpoint */}
      <section className="neu-raised rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Smartphone className="h-4.5 w-4.5 text-sky-500" />
          <span>AI Server Endpoint (Web & Android)</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Leave blank on the web app. In the Android APK, enter your deployed Vercel URL (or local laptop LAN IP like{" "}
          <code className="font-mono">http://192.168.1.10:3000</code> in debug builds) for AI generation.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="https://your-flippyy-app.vercel.app"
            className="neu-input flex-1 rounded-xl px-3.5 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleTestServer}
            className="neu-btn rounded-xl px-4 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Server className="h-3.5 w-3.5 text-indigo-500" />
            <span>Save & Test</span>
          </button>
        </div>
        {connStatus && (
          <div
            className={`neu-inset rounded-xl px-3.5 py-2 text-xs font-medium ${
              connStatus.tone === "err"
                ? "text-rose-600 dark:text-rose-300"
                : connStatus.tone === "ok"
                ? "text-emerald-600 dark:text-emerald-300"
                : "text-[var(--text-secondary)]"
            }`}
          >
            {connStatus.text}
          </div>
        )}
      </section>

      {/* Offline Storage & Backup */}
      <section className="neu-raised rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Database className="h-4.5 w-4.5 text-emerald-500" />
          <span>Offline Device Storage & Backup</span>
        </div>

        {!hydrated ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="glass-skeleton h-16 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">{storageStats.deckCount}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Decks</div>
            </div>
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">{storageStats.cardCount}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Cards</div>
            </div>
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">
                {(storageStats.mediaBytes / (1024 * 1024)).toFixed(2)} MB
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {storageStats.mediaCount} Cached Files
              </div>
            </div>
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">{storageStats.outboxCount}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Outbox</div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="neu-btn rounded-xl px-4 py-2 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5 text-indigo-500" />
            <span>Export JSON Backup</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="neu-btn rounded-xl px-4 py-2 text-xs font-bold flex items-center gap-1.5"
          >
            <Upload className="h-3.5 w-3.5 text-emerald-500" />
            <span>Restore JSON Backup</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>

        {backupMsg && (
          <div
            className={`neu-inset rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              backupMsg.tone === "err"
                ? "text-rose-600 dark:text-rose-300"
                : "text-emerald-600 dark:text-emerald-300"
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            <span>{backupMsg.text}</span>
          </div>
        )}
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsInner />
    </Suspense>
  );
}
