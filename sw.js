const CACHE_NAME = 'headache-log-v2';

const APP_FILES = [
  './',
  'style.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/badge-96.png',
  'js/app.js',
  'js/config.js',
  'js/dom.js',
  'js/drive-backup.js',
  'js/drive.js',
  'js/entry.js',
  'js/format.js',
  'js/google-auth.js',
  'js/options.js',
  'js/reminders.js',
  'js/report.js',
  'js/store.js',
  'js/views/entry-form.js',
  'js/views/home.js',
  'js/views/report.js',
];

async function cacheAppFiles() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(APP_FILES);
}

async function deleteOlderCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)));
}

async function refreshInCache(request) {
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

async function cachedFirstThenRefreshed(event) {
  const cached = await caches.match(event.request, { ignoreSearch: true });
  const refreshed = refreshInCache(event.request);
  if (!cached) return refreshed;
  event.waitUntil(refreshed.catch(() => {}));
  return cached;
}

async function openAppAt(route) {
  const openWindows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  const appWindow = openWindows.find((client) => client.url.startsWith(registration.scope));
  if (!appWindow) return clients.openWindow(new URL(route, registration.scope).href);
  appWindow.postMessage({ route });
  return appWindow.focus();
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppFiles().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(deleteOlderCaches().then(() => clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const isOwnFile = new URL(event.request.url).origin === location.origin;
  if (event.request.method === 'GET' && isOwnFile) event.respondWith(cachedFirstThenRefreshed(event));
});

self.addEventListener('notificationclick', (event) => {
  event.waitUntil(openAppAt(event.notification.data.route));
});
