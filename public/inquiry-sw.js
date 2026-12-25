/*
 * Service worker for the trade inquiry page (scope: /inquiry).
 *
 * Keeps the inquiry page and the app's JavaScript and CSS on the device so the
 * form still opens without a connection. A visitor's entries are not cached
 * here: they are stored encrypted by the page itself, and the API is never cached.
 */

const CACHE_NAME = "osp-inquiry-v1";
const PAGE_PATH = "/inquiry";
const STATIC_PREFIX = "/_next/static/";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE_NAME) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && url.pathname === PAGE_PATH) {
    event.respondWith(networkThenCache(request));
    return;
  }
  if (url.pathname.startsWith(STATIC_PREFIX)) {
    event.respondWith(cacheThenNetwork(request));
  }
});

/** The page: the latest copy when online, the saved copy when not. */
async function networkThenCache(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(PAGE_PATH, response.clone());
    return response;
  } catch {
    const saved = await cache.match(PAGE_PATH);
    return saved ?? offlineResponse();
  }
}

/** Built scripts and styles do not change for a given URL, so the saved copy is used first. */
async function cacheThenNetwork(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request);
  if (saved) return saved;

  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

function offlineResponse() {
  const body =
    '<!doctype html><meta charset="utf-8"><title>Offline</title>' +
    '<p style="font-family:system-ui;padding:2rem">The trade inquiry page is not saved on this device yet. ' +
    "Open it once while you are online, then it will open without a connection.</p>";
  return new Response(body, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
