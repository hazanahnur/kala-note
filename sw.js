const CACHE_NAME = 'kala-note-static-v7';
const PRECACHE_URLS = [
  '/',
  '/kala-note.ico',
  '/kala-note-16.png',
  '/kala-note-32.png',
  '/kala-note.svg',
  '/kala-note-apple-touch-180.png',
  '/kala-note-icon-192.png',
  '/kala-note-icon-512.png',
  '/kala-note-maskable-192.png',
  '/kala-note-maskable-512.png',
];

const STATIC_EXTENSIONS = /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|woff2?)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFonts =
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com';

  // Never intercept Firebase Auth, Firestore, or any non-font external API traffic
  if (!isSameOrigin && !isGoogleFonts) {
    return;
  }

  // Never intercept backend APIs, Firebase reserved auth routes, SW itself, or Vite dev modules
  if (
    isSameOrigin &&
    (url.pathname === '/sw.js' ||
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/__/') ||
      url.pathname.startsWith('/@') ||
      url.pathname.startsWith('/src/') ||
      url.pathname.startsWith('/node_modules/'))
  ) {
    return;
  }

  // Web App Manifest: Always Network-First so metadata & icons stay fresh
  if (isSameOrigin && url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Navigation requests: Network-first so auth state, ?share= links, and fresh HTML always stay reliable
  if (request.mode === 'navigate') {
    if (
      url.searchParams.has('code') ||
      url.searchParams.has('state') ||
      url.searchParams.has('firebaseError')
    ) {
      return;
    }
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && url.pathname === '/' && !url.search) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Static assets & Google Fonts: Cache-first / stale-while-revalidate for fast loading
  if (isGoogleFonts || (isSameOrigin && STATIC_EXTENSIONS.test(url.pathname))) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, copy))
                .catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
