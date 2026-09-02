/* Phase 7 service worker.
 *
 * Caching policy:
 * - App shell (static CSS/JS/manifest/icons/offline page): cache-first,
 *   safe because none of it is per-user or sensitive.
 * - Navigation requests (HTML pages): network-first, falling back to a
 *   cached copy or the offline page when the network is unavailable.
 * - Everything under /api/ (all authenticated/private data — sessions,
 *   attendance, leave, payroll, employee records): NEVER cached. Always
 *   goes straight to the network so one user can never be served
 *   another user's cached response.
 */

const CACHE_VERSION = 'v5';
const APP_SHELL_CACHE = `sallerybox-app-shell-${CACHE_VERSION}`;

const APP_SHELL_URLS = [
  '/manifest.json',
  '/manifest-admin.json',
  '/css/style.css',
  '/js/authClient.js',
  '/js/pwaClient.js',
  '/offline.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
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
            .filter((key) => key.startsWith('sallerybox-app-shell-') && key !== APP_SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept/cache API calls — authenticated/private data.
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests: network-first, offline fallback last.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(request).then((cached) => cached || caches.match('/offline.html'))
      )
    );
    return;
  }

  // Static app-shell assets: cache-first, network fallback.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(APP_SHELL_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});

// ---------- Push notifications ----------

self.addEventListener('push', (event) => {
  let payload = { title: 'Notification', body: '', type: null, data: null };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch (err) {
    payload.body = event.data ? event.data.text() : '';
  }

  const title = payload.title || 'SalleryBox';
  const options = {
    body: payload.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: payload.data || null,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client && client.url.includes(targetUrl)) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});