import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SyncProvider } from "@/components/SyncProvider";
import { AppDataProvider } from "@/components/AppDataProvider";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { SplashOverlay } from "@/components/SplashOverlay";
import { OnboardingFlow } from "@/components/OnboardingFlow";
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
    { media: "(prefers-color-scheme: light)", color: "#E5ECF7" },
    { media: "(prefers-color-scheme: dark)", color: "#111526" },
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
    icon: [
      { url: "/icons/flippyy-logo.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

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
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <SplashOverlay />
          <SyncProvider>
            <AppDataProvider>
              <OnboardingFlow />
              <PwaRegistrar />
              <AppShell>{children}</AppShell>
            </AppDataProvider>
          </SyncProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
