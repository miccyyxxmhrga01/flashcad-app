const SHELL_CACHE = "flippyy-shell-v2";
const RUNTIME_CACHE = "flippyy-runtime-v2";

const PRECACHE_ROUTES = [
  "/",
  "/create",
  "/deck",
  "/studio",
  "/study",
  "/settings",
];

const PRECACHE_STATIC = [
  "/manifest.json",
  "/theme-init.js",
  "/sql-wasm.js",
  "/sql-wasm.wasm",
  "/icons/flippyy-logo.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.allSettled([
      caches.open(SHELL_CACHE).then((cache) =>
        Promise.allSettled(PRECACHE_ROUTES.map((url) => cache.add(url)))
      ),
      caches.open(RUNTIME_CACHE).then((cache) =>
        Promise.allSettled(PRECACHE_STATIC.map((url) => cache.add(url)))
      ),
    ])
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
          if (response && response.ok && !response.redirected) {
            const copy = response.clone();
            const cleanPath =
              url.pathname.length > 1 && url.pathname.endsWith("/")
                ? url.pathname.slice(0, -1)
                : url.pathname;
            event.waitUntil(
              caches.open(SHELL_CACHE).then((cache) => cache.put(cleanPath, copy))
            );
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

  // Next.js App Router RSC payload requests: network-first with runtime cache fallback
  if (request.headers.get("RSC") === "1") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && !response.redirected) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(RUNTIME_CACHE).then((c) => c.put(request, copy))
            );
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
    return;
  }

  // Static assets: cache-first from RUNTIME_CACHE with background refresh
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/sql-wasm.js" ||
    url.pathname === "/sql-wasm.wasm" ||
    url.pathname === "/theme-init.js" ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && !response.redirected) {
              const copy = response.clone();
              event.waitUntil(cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || Response.error());

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        return networkPromise;
      })
    );
  }
});
