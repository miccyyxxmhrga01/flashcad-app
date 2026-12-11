const SHELL_CACHE = "flippyy-shell-v1";
const RUNTIME_CACHE = "flippyy-runtime-v1";

const PRECACHE_URLS = [
  "/",
  "/create",
  "/deck",
  "/studio",
  "/study",
  "/settings",
  "/manifest.json",
  "/sql-wasm.js",
  "/sql-wasm.wasm",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/flippyy-logo.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Navigation requests: network-first, fallback by pathname ignoring query string
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => {
              cache.put(url.pathname, copy);
            });
          }
          return response;
        })
        .catch(async () => {
          const shell = await caches.open(SHELL_CACHE);
          const cleanPath =
            url.pathname.length > 1 && url.pathname.endsWith("/")
              ? url.pathname.slice(0, -1)
              : url.pathname;
          return (
            (await shell.match(cleanPath)) ||
            (await shell.match(url.pathname)) ||
            (await shell.match("/")) ||
            Response.error()
          );
        })
    );
    return;
  }

  // Static assets: cache-first with background refresh
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/sql-wasm.js" ||
    url.pathname === "/sql-wasm.wasm" ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(RUNTIME_CACHE).then((c) => c.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
