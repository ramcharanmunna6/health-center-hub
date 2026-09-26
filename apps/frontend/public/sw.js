// Health Center Hub - Service Worker (M56 PWA & Safe Asset Caching)
// SECURITY PRINCIPLE: NEVER cache authenticated API responses (/api/*) or healthcare data.

const CACHE_NAME = 'hch-pwa-v1';
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/globals.css'
];

// Install event - Cache static app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('PWA Service Worker: Static asset pre-caching partial fail:', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate event - Cleanup old cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch event - Network-first for dynamic content, cache-fallback ONLY for static assets
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // STRICT SAFETY RULE: Never intercept or cache API endpoints or websocket connections
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/v1') || url.port === '4000') {
    return; // Pass through to network directly without caching
  }

  // Handle HTML navigation and static assets safely
  if (event.request.method === 'GET') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // If valid static asset response, update cache in background
          if (response && response.status === 200 && response.type === 'basic') {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return response;
        })
        .catch(async () => {
          // Fallback to cache for app shell when offline
          const cachedResponse = await caches.match(event.request);
          if (cachedResponse) {
            return cachedResponse;
          }
          // If HTML navigation failed and no cache, return static offline notice
          if (event.request.mode === 'navigate') {
            return caches.match('/') || new Response('Offline - Health Center Hub', {
              headers: { 'Content-Type': 'text/html' }
            });
          }
        })
    );
  }
});
