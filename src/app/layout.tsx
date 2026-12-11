import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SyncProvider } from "@/components/SyncProvider";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { AppShell } from "@/components/AppShell";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#E8EDF5" },
    { media: "(prefers-color-scheme: dark)", color: "#1A1E2E" },
  ],
};

export const metadata: Metadata = {
  title: "Flippyy — AI Flashcard Studio",
  description:
    "Turn PDFs, slides, docs, and snapped photos into spaced-repetition flashcards you can study offline anywhere.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Flippyy",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('flippyy-theme')||'light';var r=p==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;document.documentElement.dataset.theme=r;}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <SyncProvider>
            <PwaRegistrar />
            <AppShell>{children}</AppShell>
          </SyncProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
