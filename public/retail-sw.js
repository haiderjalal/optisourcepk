/*
 * Service worker for the retail app (scope: /retail/).
 *
 * Caches only what is safe to keep on a shared shop computer:
 *   - the app's JavaScript, CSS and fonts (/_next/static), so pages open quickly;
 *   - the offline notice page and app icons.
 *
 * Shop data is never cached here. Page HTML, server data and server actions
 * always go to the network, so nothing private stays behind after sign-out.
 * When the network is down, navigations fall back to the offline notice.
 */

const CACHE_NAME = "retail-shell-v1";
const OFFLINE_URL = "/retail/offline";
const PRECACHE_URLS = [OFFLINE_URL, "/icons/retail-192.png"];
const STATIC_PREFIX = "/_next/static/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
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

// The page sends the offline viewer's files for the current build. Files from
// earlier builds are removed so the cache does not grow without bound.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache-shell" || !Array.isArray(event.data.urls)) return;
  event.waitUntil(cacheShell(event.data.urls));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith(STATIC_PREFIX)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  if (request.mode === "navigate" && url.pathname.startsWith("/retail")) {
    event.respondWith(networkThenOfflineNotice(request));
  }
});

/** Serve the cached copy at once and refresh it in the background. */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const refresh = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);

  return cached ?? refresh;
}

/** Pages need the live server. If it cannot be reached, show the offline notice. */
async function networkThenOfflineNotice(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(OFFLINE_URL)) ?? Response.error();
  }
}

async function cacheShell(urls) {
  const cache = await caches.open(CACHE_NAME);
  const wanted = new Set(urls);

  // Stylesheets reference their own fonts, which are needed offline too.
  for (const url of urls) {
    if (!url.endsWith(".css")) continue;
    const response = await fetch(url, { cache: "no-store" }).catch(() => null);
    if (!response?.ok) continue;
    for (const match of (await response.text()).matchAll(/\/_next\/static\/[^)"'\s]+/g)) {
      wanted.add(match[0]);
    }
  }

  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith(STATIC_PREFIX) && !wanted.has(path)) await cache.delete(request);
  }

  await Promise.all(
    [...wanted].map(async (url) => {
      const response = await fetch(url, { cache: "no-store" }).catch(() => null);
      if (response?.ok) await cache.put(url, response.clone());
    }),
  );
}
