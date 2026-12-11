const SHELL_CACHE = "flippyy-shell-v3";
const RUNTIME_CACHE = "flippyy-runtime-v3";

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

function normalizeCleanPath(pathname) {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function isOAuthCallback(url) {
  return (
    url.searchParams.has("code") ||
    url.searchParams.has("error") ||
    url.searchParams.has("access_token")
  );
}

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

  // Navigation requests: network-first for OAuth callbacks, Stale-While-Revalidate otherwise
  if (request.mode === "navigate") {
    const cleanPath = normalizeCleanPath(url.pathname);

    if (isOAuthCallback(url)) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok && !response.redirected) {
              const copy = response.clone();
              event.waitUntil(
                caches.open(SHELL_CACHE).then((cache) => cache.put(cleanPath, copy))
              );
            }
            return response;
          })
          .catch(async () => {
            const shell = await caches.open(SHELL_CACHE);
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

    event.respondWith(
      caches.open(SHELL_CACHE).then(async (shell) => {
        const cached =
          (await shell.match(cleanPath)) || (await shell.match(url.pathname));

        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && !response.redirected) {
              const copy = response.clone();
              event.waitUntil(shell.put(cleanPath, copy));
            }
            return response;
          })
          .catch(async () => cached || (await shell.match("/")) || Response.error());

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        return networkPromise;
      })
    );
    return;
  }

  // Next.js App Router RSC payload requests: Stale-While-Revalidate for instant tab taps
  if (request.headers.get("RSC") === "1") {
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
