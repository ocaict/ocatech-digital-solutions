// OCATECH Student Portal — Service Worker
// Caches only build-hashed CSS/JS. Pages, API calls and images always use the
// network, so private portal HTML is never stored on the device.
// Scope: / (registered from /portal-sw.js at the root)

const CACHE = 'ocatech-portal-v3';

// On activate: remove old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Fetch strategy:
// - Build-hashed CSS/JS (/assets/*.abc123.css) → cache first (immutable by hash)
// - Everything else, including portal HTML, API calls and images → not handled
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin GET requests
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (/^\/assets\/[^/]+\.[0-9a-f]{12}\.(?:css|js)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
          }
          return response;
        });
      })
    );
  }
});
