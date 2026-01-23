// Service Worker - Dump.do
// Caching strategy: Stale-while-revalidate for API, Cache-first for assets

const CACHE_VERSION = 'v1.0.0';
const STATIC_CACHE = `dump-static-${CACHE_VERSION}`;
const DYNAMIC_CACHE = `dump-dynamic-${CACHE_VERSION}`;
const API_CACHE = `dump-api-${CACHE_VERSION}`;

// Assets to cache immediately on install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/offline.html', // Fallback page
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// API routes to cache
const API_ROUTES = ['/api/user', '/api/usage', '/api/dumps'];

// ============================================================================
// INSTALL - Cache static assets
// ============================================================================

self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');

  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      console.log('[SW] Caching static assets');
      return cache.addAll(STATIC_ASSETS);
    })
  );

  // Force waiting service worker to become active
  self.skipWaiting();
});

// ============================================================================
// ACTIVATE - Clean up old caches
// ============================================================================

self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');

  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => {
            // Delete old versions
            return (
              name.startsWith('dump-') &&
              name !== STATIC_CACHE &&
              name !== DYNAMIC_CACHE &&
              name !== API_CACHE
            );
          })
          .map((name) => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    })
  );

  // Take control of all pages immediately
  return self.clients.claim();
});

// ============================================================================
// FETCH - Handle requests with caching strategies
// ============================================================================

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip chrome-extension requests
  if (url.protocol === 'chrome-extension:') {
    return;
  }

  // API requests - Stale-while-revalidate
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(staleWhileRevalidate(request, API_CACHE));
    return;
  }

  // Static assets - Cache-first
  if (
    url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|woff2|woff)$/) ||
    STATIC_ASSETS.includes(url.pathname)
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // HTML pages - Network-first with cache fallback
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(networkFirstWithOffline(request, DYNAMIC_CACHE));
    return;
  }

  // Default - Network-first
  event.respondWith(networkFirst(request, DYNAMIC_CACHE));
});

// ============================================================================
// CACHING STRATEGIES
// ============================================================================

/**
 * Stale-while-revalidate: Serve from cache, update in background
 * Best for: API responses that can be slightly stale
 */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  // Fetch fresh data in background
  const fetchPromise = fetch(request).then((response) => {
    // Only cache successful responses
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  });

  // Return cached version immediately if available
  return cachedResponse || fetchPromise;
}

/**
 * Cache-first: Serve from cache, fallback to network
 * Best for: Static assets that rarely change
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  // Not in cache, fetch and cache
  const response = await fetch(request);
  if (response.ok) {
    cache.put(request, response.clone());
  }
  return response;
}

/**
 * Network-first: Try network, fallback to cache
 * Best for: Dynamic content that should be fresh
 */
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);

  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    throw error;
  }
}

/**
 * Network-first with offline fallback page
 * Best for: HTML pages
 */
async function networkFirstWithOffline(request, cacheName) {
  try {
    return await networkFirst(request, cacheName);
  } catch (error) {
    // Show offline page if network fails
    const cache = await caches.open(STATIC_CACHE);
    return cache.match('/offline.html');
  }
}

// ============================================================================
// BACKGROUND SYNC (for offline dump creation)
// ============================================================================

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-dumps') {
    event.waitUntil(syncDumps());
  }
});

async function syncDumps() {
  console.log('[SW] Syncing offline dumps...');

  // Get pending dumps from IndexedDB
  const pendingDumps = await getPendingDumps();

  for (const dump of pendingDumps) {
    try {
      const response = await fetch('/api/dump', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dump),
      });

      if (response.ok) {
        await removePendingDump(dump.id);
        console.log('[SW] Synced dump:', dump.id);
      }
    } catch (error) {
      console.error('[SW] Failed to sync dump:', error);
    }
  }
}

// ============================================================================
// PUSH NOTIFICATIONS (future feature)
// ============================================================================

self.addEventListener('push', (event) => {
  const data = event.data?.json() || {};

  const options = {
    body: data.body || 'New notification from Dump.do',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    vibrate: [200, 100, 200],
    tag: data.tag || 'default',
    data: data.url || '/',
    actions: [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title || 'Dump.do', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'open') {
    event.waitUntil(clients.openWindow(event.notification.data));
  }
});

// ============================================================================
// INDEXEDDB HELPERS (for offline storage)
// ============================================================================

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('DumpDB', 1);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('pendingDumps')) {
        db.createObjectStore('pendingDumps', { keyPath: 'id' });
      }
    };
  });
}

async function getPendingDumps() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('pendingDumps', 'readonly');
    const store = transaction.objectStore('pendingDumps');
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function removePendingDump(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('pendingDumps', 'readwrite');
    const store = transaction.objectStore('pendingDumps');
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// ============================================================================
// MESSAGING (communicate with client)
// ============================================================================

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data?.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(cacheNames.map((name) => caches.delete(name)));
      })
    );
  }
});

console.log('[SW] Service Worker loaded');
