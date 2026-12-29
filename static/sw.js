/* Minimal pass-through service worker so TabKeys satisfies PWA installability. */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always hit the live local PC server; never cache API responses or pairing state.
  event.respondWith(fetch(event.request));
});
