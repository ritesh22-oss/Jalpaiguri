const CACHE_NAME = 'myjpg-static-cache-v13';
const ASSETS_TO_CACHE = [
  '/manifest.json',
  '/logo.png',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-192-maskable.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/screenshots/screenshot-mobile.png',
  '/screenshots/screenshot-desktop.png'
];

// Install Event
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Pre-caching static assets');
      return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('[Service Worker] Pre-cache failed for some assets:', err);
      });
    })
  );
});

// Activate Event (Cleanup old caches)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache.startsWith('myjpg-static-cache-') && cache !== CACHE_NAME) {
            console.log('[Service Worker] Deleting old cache:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Handle skipWaiting message
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Fetch Event
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // CRITICAL SECURITY RULE: Do NOT cache non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Strictly skip caching Firebase Auth, Firestore, Google APIs, auth handlers, and backend API routes
  if (
    url.origin.includes('googleapis.com') ||
    url.origin.includes('firebase') ||
    url.origin.includes('firestore') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/__/') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Navigation & HTML shell: always bypass HTTP cache to pick up new deployments immediately
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(new Request(request, { cache: 'no-store' }))
        .then(async (networkResponse) => {
          if (networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
            return networkResponse;
          }
          if (networkResponse.status === 429 || networkResponse.status >= 500) {
            const cachedHtml = await caches.match('/index.html');
            if (cachedHtml) return cachedHtml;
          }
          return networkResponse;
        })
        .catch(async () => (await caches.match('/index.html')) || new Response('MYJPG is offline. Reconnect and try again.', { status: 503, headers: { 'Content-Type': 'text/plain' } }))
    );
    return;
  }

  // Network-First, falling back to cache if offline or rate-limited
  event.respondWith(
    fetch(request)
      .then(async (networkResponse) => {
        // If it is a safe static asset or app asset, save a copy in the cache
        if (
          networkResponse.status === 200 &&
          (url.pathname.startsWith('/assets/') || 
           url.pathname.startsWith('/icons/') || 
           url.pathname.startsWith('/screenshots/') ||
           ASSETS_TO_CACHE.includes(url.pathname))
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseToCache);
          });
          return networkResponse;
        }
        if (networkResponse.status === 429 || networkResponse.status >= 500) {
          const cachedAsset = await caches.match(request);
          if (cachedAsset) return cachedAsset;
        }
        return networkResponse;
      })
      .catch(() => {
        // Fallback to cache for static assets or the main entry point (app-shell)
        return caches.match(request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          
          // For SPA navigation: route fallback to index.html if offline
          if (request.mode === 'navigate') {
            return caches.match('/index.html').then((html) => html || caches.match('/')).then((res) => res || new Response('MYJPG is offline. Reconnect and try again.', { status: 503, headers: { 'Content-Type': 'text/plain' } }));
          }
          return new Response('Resource temporarily unavailable.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
        });
      })
  );
});

