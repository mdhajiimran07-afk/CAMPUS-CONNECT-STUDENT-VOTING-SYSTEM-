const CACHE_NAME = 'campusconnect-shell-v5';
const MODEL_CACHE = 'campusconnect-ai-models-v1';
const APP_SHELL_FILES = [
  './',
  './index.html',
  './adminpanel.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(APP_SHELL_FILES.map((asset) => cache.add(new Request(asset, { cache: 'reload' }))))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== MODEL_CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);

  // Cache-First for immutable @vladmandic/face-api model weights so 128-D AI scanner opens instantaneously
  if (reqUrl.href.includes('cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/')) {
    event.respondWith(
      caches.open(MODEL_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((res) => {
            if (res && res.ok) cache.put(event.request, res.clone()).catch(() => {});
            return res;
          });
        })
      )
    );
    return;
  }

  if (reqUrl.origin !== self.location.origin) return;

  // Never serve cached stale manifest or service worker; always fetch fresh metadata
  if (reqUrl.pathname.endsWith('/manifest.json') || reqUrl.pathname.endsWith('/sw.js')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Navigation requests (Phone WebAPK launch / PC PWA launch / deep route):
  // Ensure clean HTTP 200 standalone shell response both online and offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(event.request).then((hit) => hit || caches.match('./') || caches.match('./index.html'))
        )
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok && !res.redirected) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
