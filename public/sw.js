/* Nexus AI service worker: shows phone alerts sent by the owner's push sender, even when the app is closed.
   It keeps no data and caches nothing. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  const title = String(d.title || 'Nexus AI').slice(0, 120);
  event.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || '').slice(0, 300),
    tag: String(d.tag || 'nexus'),
    icon: '/icon-512.png',
    badge: '/icon-512.png',
    requireInteraction: d.tag === 'fireAlert',
    data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/alerts' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/alerts';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
