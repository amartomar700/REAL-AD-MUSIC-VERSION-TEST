const CACHE_NAME = "ad-music-v11.1.3";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.json",
  "./logo.png",
  "./download.png",
  "./partials/player.html",
  "./partials/tracks.html",
  "./partials/eq.html",
  "./partials/settings.html",
  "./partials/radio.html",
  "./app.js",
  "./offline-db.js",
  "./radio-engine.js",
  "./eq-engine.js",
  "./drive-pro.js",
  "./drive-voice.js",
  "./admin-settings.js",
  "./visualizer.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isPartialOrHtml =
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.includes("/partials/");

  if (isPartialOrHtml) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then(cached => cached || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
