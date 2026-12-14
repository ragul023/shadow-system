const CACHE_NAME = 'soul-society-bleach-v16';
const APP_SHELL = ['/', '/index.html', '/manifest.json', '/icon-192.webp', '/icon-512.webp', '/apple-touch-icon.webp', '/notification-icon.webp', '/notification-badge.webp', '/notification-frame.webp', '/notification-icons/ichigo.webp', '/notification-icons/rukia.webp', '/notification-icons/aizen.webp', '/notification-icons/yhwach.webp', '/notification-icons/hollow-ichigo.webp', '/assets/progression/progression-icons/substitute-soulreaper.webp', '/assets/progression/progression-icons/bankai.webp', '/assets/progression/progression-icons/inner-hollow-awakening.webp', '/assets/progression/progression-icons/vizard-ichigo.webp', '/assets/progression/progression-icons/vastro-lorde.webp', '/assets/progression/progression-icons/mugetsu.webp', '/assets/progression/progression-icons/fullbringer.webp', '/assets/progression/progression-icons/fullbringer-bankai.webp', '/assets/progression/progression-icons/shikai-tybw.webp', '/assets/progression/progression-icons/true-shikai.webp', '/assets/progression/progression-icons/hollow-shikai.webp', '/assets/progression/progression-icons/horn-of-salvation.webp', '/assets/progression/progression-icons/true-bankai.webp'];
const IS_LOCAL_DEVELOPMENT = new URL(self.location.href).searchParams.get('dev') === '1';

self.addEventListener('install', (event) => {
  if (!IS_LOCAL_DEVELOPMENT) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
    );
  }
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  if (!IS_LOCAL_DEVELOPMENT) {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
    );
  }
  self.clients.claim();
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data?.text() || '' };
  }
  const title = payload.title || 'Soul Society';
  const options = {
    body: payload.body || 'A new dispatch is waiting.',
    icon: payload.icon || '/notification-icons/ichigo.webp',
    badge: '/notification-badge.webp',
    image: payload.image || '/notification-frame.webp',
    color: '#E10600',
    vibrate: [100, 60, 100, 60, 180],
    tag: payload.tag || `soul-society-${Date.now()}`,
    data: { url: payload.url || '/' },
    renotify: false,
    actions: [
      { action: 'open', title: 'Open Dispatch' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const requestedUrl = new URL(event.notification.data?.url || '/', self.location.origin);
  const targetUrl = requestedUrl.origin === self.location.origin ? requestedUrl.href : `${self.location.origin}/`;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if (client.navigate && client.url !== targetUrl) await client.navigate(targetUrl);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CLEAR_NOTIFICATIONS') return;
  event.waitUntil(self.registration.getNotifications().then((notifications) => {
    notifications.forEach((notification) => notification.close());
  }));
});

self.addEventListener('fetch', (event) => {
  // Let Vite handle modules, HMR, and source maps normally during local development.
  if (IS_LOCAL_DEVELOPMENT) return;

  const { request } = event;
  const url = new URL(request.url);

  // Never cache API mutations or auth callbacks
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) {
    return;
  }

  if (request.mode === 'navigate' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || caches.match('/index.html');
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || caches.match('/index.html'));

      return cached || fetchPromise;
    })
  );
});
