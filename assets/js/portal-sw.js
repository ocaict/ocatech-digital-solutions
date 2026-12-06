// OCATECH Student Portal — Service Worker
// Caches portal shell pages and static assets for offline and fast repeat visits.
// Scope: / (registered from /portal-sw.js at the root)

const CACHE = 'ocatech-portal-v2';

// Resources we always want cached after the first visit
const STATIC_SHELL = [
  '/portal/',
  '/portal/login/',
  '/portal/admin/',
];

// On install: pre-cache the portal shells
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(STATIC_SHELL).catch(() => {
        // Non-fatal: network may be unavailable during install
      })
    )
  );
  self.skipWaiting();
});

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
// - API calls (/api/*)                 → Network only (always fresh, never cache)
// - Portal HTML shells                 → Network first, fall back to cache
// - Build-hashed CSS/JS (/assets/*.abc123.css) → Cache first (immutable by hash)
// - Everything else, including images  → Network first, fall back to cache
//   (images, fonts and video keep stable names, so they must not be cache-first)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin GET requests
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // API: always network only
  if (url.pathname.startsWith('/api/')) return;

  // Build-hashed CSS/JS only: cache first. Stable image/font/video URLs fall
  // through to the network-first branch below so owner updates reach visitors.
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
    return;
  }

  // Portal shells and other pages: network first, fall back to cache
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
