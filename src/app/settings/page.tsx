"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Cloud,
  Database,
  Download,
  RefreshCw,
  Server,
  Smartphone,
  Upload,
} from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/ThemeProvider";
import { useSync } from "@/components/SyncProvider";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  clearSyncedLocalData,
  exportFullBackupJson,
  getOfflineStorageStats,
  importFullBackupJson,
} from "@/lib/db/dexie";
import { downloadOrShareBlob } from "@/lib/export/exporters";
import {
  getApiBaseUrl,
  setCustomApiBaseUrl,
  testServerConnection,
} from "@/lib/api/client";

export default function SettingsPage() {
  const { preference, setPreference } = useTheme();
  const {
    configured,
    signedIn,
    userEmail,
    syncing,
    lastSyncedAt,
    pendingCount,
    lastError,
    syncNow,
    refreshAuth,
  } = useSync();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [apiUrl, setApiUrl] = useState("");
  const [connStatus, setConnStatus] = useState<{
    text: string;
    tone: "ok" | "err" | "info";
  } | null>(null);

  const [stats, setStats] = useState<{
    deckCount: number;
    cardCount: number;
    mediaCount: number;
    mediaBytes: number;
    outboxCount: number;
    pendingSyncCount: number;
  } | null>(null);
  const [backupMsg, setBackupMsg] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const loadStats = () => {
    getOfflineStorageStats().then(setStats).catch(() => {});
  };

  useEffect(() => {
    setApiUrl(getApiBaseUrl());
    loadStats();
  }, []);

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
      await refreshAuth();
      loadStats();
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
      loadStats();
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

      {/* Theme */}
      <section className="neu-raised rounded-3xl p-5 space-y-3">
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
            <div>
              <div className="font-bold">Signed in as {userEmail}</div>
              <div className="text-[var(--text-muted)]">
                Pending changes: {pendingCount} • Last synced:{" "}
                {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : "Never"}
              </div>
              {lastError && (
                <div className="text-rose-600 dark:text-rose-300 mt-1">
                  {lastError}
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignOut}
              className="neu-btn rounded-xl px-3.5 py-2 font-semibold"
            >
              Sign Out
            </button>
          </div>
        ) : (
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
                disabled={authBusy}
                className="neu-btn-gradient rounded-xl px-4 py-2 text-xs font-bold"
              >
                {authBusy ? "Working..." : "Sign In"}
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => handleAuth("signup")}
                className="neu-btn rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Create Account
              </button>
            </div>
          </form>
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

        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">{stats.deckCount}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Decks</div>
            </div>
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">{stats.cardCount}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Cards</div>
            </div>
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">
                {(stats.mediaBytes / (1024 * 1024)).toFixed(2)} MB
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {stats.mediaCount} Cached Files
              </div>
            </div>
            <div className="neu-inset rounded-2xl p-3">
              <div className="text-base font-extrabold">{stats.outboxCount}</div>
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
