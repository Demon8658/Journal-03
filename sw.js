
/* Journal 03 service worker: app-shell caching only. */

const CACHE_PREFIX = 'journal03-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;

const APP_ROOT = new URL('./', self.registration.scope);
const INDEX_URL = new URL('index.html', APP_ROOT).href;
const MANIFEST_URL = new URL('manifest.webmanifest', APP_ROOT).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([INDEX_URL, MANIFEST_URL]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(
          (key) =>
            key.startsWith(CACHE_PREFIX) &&
            key !== CACHE_NAME
        )
        .map((key) => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  // Network-first navigation with offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);

        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(INDEX_URL, response.clone());
        }

        return response;
      } catch {
        return (
          (await caches.match(INDEX_URL)) ||
          Response.error()
        );
      }
    })());

    return;
  }

  // Cache the manifest and image assets only.
  const isManifest = url.href === MANIFEST_URL;

  const isImage =
    /\.(?:png|jpe?g|webp|svg|ico|avif)$/i.test(
      url.pathname
    );

  if (!isManifest && !isImage) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    if (cached) return cached;

    try {
      const response = await fetch(request);

      if (response && response.ok) {
        await cache.put(request, response.clone());
      }

      return response;
    } catch {
      return Response.error();
    }
  })());
});
