<div align="center">

<img src="public/icons/flippyy-logo.svg" width="88" height="88" alt="Flippyy Logo" />

# Flippyy

**AI Flashcards from PDFs, Slides, Docs & Snapped Photos — Periwinkle Dawn Neumorphic PWA & Native Android App**

[![version](https://img.shields.io/badge/version-v0.1.0-38bdf8?style=flat-square&labelColor=1e293b)](package.json)
[![next.js](https://img.shields.io/badge/next.js-15.5-0ea5e9?style=flat-square&logo=nextdotjs&logoColor=white&labelColor=1e293b)](next.config.ts)
[![react](https://img.shields.io/badge/react-19-06b6d4?style=flat-square&logo=react&logoColor=white&labelColor=1e293b)](package.json)
[![android](https://img.shields.io/badge/Android-APK%20(Capacitor%207)-3ddc84?style=flat-square&logo=android&logoColor=white&labelColor=1e293b)](capacitor.config.ts)
[![ai](https://img.shields.io/badge/Gemini-4%20Hydrogen-6366f1?style=flat-square&logo=googlegemini&logoColor=white&labelColor=1e293b)](src/lib/ai/gemini.ts)
[![backend](https://img.shields.io/badge/Supabase-Auth%20%2B%20Sync-10b981?style=flat-square&logo=supabase&logoColor=white&labelColor=1e293b)](supabase/schema.sql)
<br />
[![platform](https://img.shields.io/badge/platform-Android%20APK%20%7C%20PWA%20%7C%20Web-60a5fa?style=flat-square&labelColor=1e293b)](public/manifest.json)
[![fsrs](https://img.shields.io/badge/FSRS-Offline%20Spaced%20Repetition-8b5cf6?style=flat-square&labelColor=1e293b)](src/lib/fsrs/scheduler.ts)
[![export](https://img.shields.io/badge/export-Anki%20.apkg%20%7C%20TSV%20%7C%20CSV%20%7C%20MD-22c55e?style=flat-square&labelColor=1e293b)](src/lib/export/ankiApkg.ts)

[Quick Start](#quick-start) · [Features](#features) · [Android App (.apk)](#android-app-apk--capacitor-build) · [Security](#security--api-protection) · [Offline & Supabase](#offline-first-storage--supabase-sync) · [Deploy to Vercel](#deploy-to-vercel)

</div>

---

**Flippyy** is a general-purpose AI flashcard studio and spaced-repetition study app designed with **Periwinkle Dawn Neumorphism** and soft **Indigo-to-Sky gradients** (in both Light and Dark mode), available as an **offline-first Progressive Web App** and a **native Android APK**. Upload **`.pdf`**, **`.pptx`**, **`.docx`**, or **snap photos of whiteboards and textbook pages** to generate atomic Q&A, Cloze, KaTeX math, code-trace, and **Image Occlusion** cards—then study offline with **FSRS** or export cleanly to **Anki (`.apkg`)**.

<div align="center">

| Multimodal AI | Smart Card Craft | Hybrid Study & Export | Cloud + Offline Native |
| :---: | :---: | :---: | :---: |
| **PDF · PPTX · DOCX · Snap** | **Basic · Cloze · Occlusion** | **FSRS + Anki `.apkg`** | **PWA + Android APK** |
| Native Gemini 4 Hydrogen parsing + outline page-range scoping | Atomic cards with KaTeX math, syntax code wells & 2D `box_2d` diagram masks | 3D flip arena, Exam Cram, AI Coach + offline `.apkg`, TSV, CSV, MD & AnkiConnect | Local IndexedDB mirror, Offline Outbox & optional Supabase multi-device sync |

</div>

<p align="center">
  <img src="docs/flippyy-preview.svg" alt="Flippyy — Periwinkle Dawn Neumorphic Flashcard Studio & Android Preview" width="100%" />
</p>

## Quick Start

**Requirements:** Node.js `>= 20` and npm.

```bash
git clone https://github.com/miccyyxxmhrga01/flashcad-app.git
cd flashcad-app
npm install
cp .env.example .env.local
npm run dev
```

Add your `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) to `.env.local` and open `http://localhost:3000/` on desktop—or install Flippyy as a **PWA** on mobile or build the **Android APK** directly from this repository. Even without any environment keys configured, Flippyy boots immediately in **Local-First mode** with a 5-card interactive starter tour.

---

## Features

- **Native Document & Photo Ingestion:** Accepts `.pdf`, `.pptx`/`.ppt`/`.odp`, `.docx`/`.doc`/`.odt`, and camera-snapped images directly via the **Gemini Interactions API** (`gemini-4-hydrogen`), with optional **Scan Outline** scoping so you can pick exact slide or page ranges before generating.
- **Subject-Agnostic Study Lenses:** Switch between `Auto Detect`, `General`, `STEM & Code` (KaTeX math + syntax-highlighted `.neu-code-well` blocks), `Visual / Occlusion`, and `Language`.
- **Interactive Image Occlusion Editor:** Gemini detects labeled regions on uploaded diagrams and whiteboards (`box_2d` coordinates scaled `0–1000`), and Flippyy lets you draw, select, or remove mask boxes right inside the split-screen [Triage Studio](src/app/studio/page.tsx).
- **Signature 3D FSRS Study & Cram Arena:** Tactile **Periwinkle Dawn** 3D flip cards backed by [`ts-fsrs`](src/lib/fsrs/scheduler.ts) (`Again`, `Hard`, `Good`, `Easy` with live interval previews and keyboard shortcuts `Space`, `1–4`, `H`), plus **Exam Cram Mode**, **Source Peek**, and an on-demand **Flippyy Coach** (`Hint`, `Explain`, `Mnemonic`).
- **True Offline-First Architecture:** All decks, cards, FSRS review logs, and diagram images are mirrored locally in **IndexedDB** via [Dexie.js](src/lib/db/dexie.ts), paired with a query-normalized [Service Worker](public/sw.js) and an **Offline Outbox** that queues snapped photos or documents captured without signal until you reconnect.
- **Client-Side Hybrid Export (Works Offline):** Generate full Anki packages (`.apkg` with bundled SQLite via `sql.js`, Cloze note types, MathJax delimiters, and occlusion media), Anki TSV, RFC-4180 CSV, Obsidian/Notion Markdown, or push straight to desktop Anki via **AnkiConnect**.
- **Periwinkle Dawn Neumorphism + Light/Dark Toggle:** Crisp dual-shadow extruded cards, recessed wells, semantic FSRS gradients, and mobile-native touch ergonomics (`100dvh`, `env(safe-area-inset-*)`, `-webkit-tap-highlight-color: transparent`, hover capability gating).

---

## Android App (`.apk`) & Capacitor Build

Flippyy wraps its static Next.js export (`out/`) into a native Android project (`app.flippyy.study`) using **Capacitor 7** with native bridges across [Create](src/app/create/page.tsx), [ThemeProvider](src/components/ThemeProvider.tsx), [SyncProvider](src/components/SyncProvider.tsx), and [Exporters](src/lib/export/exporters.ts):

- **Native integrations included inside the APK:**
  - **Camera & Gallery Capture:** `@capacitor/camera` for snapping whiteboard or textbook photos directly inside the app.
  - **Native Export Share Sheet:** `@capacitor/filesystem` + `@capacitor/share` for saving or sharing `.apkg`, `.tsv`, `.csv`, `.md`, and `.json` backups.
  - **Live Network & Sync Detection:** `@capacitor/network` triggers background Supabase sync and Outbox readiness when reconnecting.
  - **Status Bar Theme Sync:** `@capacitor/status-bar` adapts between `#E8EDF5` (Light) and `#1A1E2E` (Dark).
- **Custom AI Endpoint Setting:** In the Android app under **Settings → AI Server Endpoint**, enter your deployed Vercel URL (or local LAN IP such as `http://192.168.1.10:3000`) and tap **Save & Test**.

To export static web assets and sync into `android/`:

```bash
npm run build:android
```

To compile the debug APK (`android/app/build/outputs/apk/debug/app-debug.apk`):

```bash
npm run apk:debug
```

---

## Security & API Protection

- **Zero Secrets in the Browser or APK:** `GEMINI_API_KEY` stays strictly on the server inside Next.js Route Handlers ([`/api/ai/outline`](src/app/api/ai/outline/route.ts), [`/api/ai/generate`](src/app/api/ai/generate/route.ts), [`/api/ai/coach`](src/app/api/ai/coach/route.ts)) and is excluded from Capacitor static exports (`CAPACITOR_BUILD=true`).
- **Gitignored Local Credentials:** `.env.local` and Android local SDK configs (`android/local.properties`) are excluded by [.gitignore](.gitignore).
- **Row-Level Security (RLS):** Every deck, source document, flashcard, review log, and uploaded Storage object in `flippyy-sources` is scoped to `auth.uid()` in [schema.sql](supabase/schema.sql).

---

## Offline-First Storage & Supabase Sync

Flippyy works out of the box with zero cloud setup. When you want multi-device sync between your laptop and Android phone:

1. Create a project at [supabase.com](https://supabase.com) and run [schema.sql](supabase/schema.sql) in the **SQL Editor** (creates `decks`, `sources`, `cards`, `review_logs`, RLS policies, and the private `flippyy-sources` bucket).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local` (alongside `GEMINI_API_KEY`).
3. Open **Settings → Cloud Sync (Supabase)** inside Flippyy to sign in—append-only `review_logs`, dirty edits, and diagram occlusion blobs sync bidirectionally while heavy raw PDF/PPTX files obey your per-source **Keep offline** toggle.

---

## Deploy to Vercel

1. Push this repository to GitHub (`.env.local` and build outputs are excluded by [.gitignore](.gitignore)).
2. Import the repository on [vercel.com](https://vercel.com) using the **Next.js** preset.
3. Add your environment variables in **Vercel → Project Settings → Environment Variables**:
   - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-4-hydrogen`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(optional, for cloud sync)*
4. Deploy—Vercel serves the full Flippyy web/PWA app and powers `/api/ai/*` for your installed Android APK.
