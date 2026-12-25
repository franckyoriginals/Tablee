// Affiche les notifications « à toi de jouer » et rouvre la bonne table.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) { }
  e.waitUntil(self.registration.showNotification(d.title || 'Tablée', { body: d.body || '', tag: d.tag || 'tablee', renotify: true, icon: '/icon-192.png', badge: '/badge.png', data: { code: d.code || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const code = e.notification.data.code;
  e.waitUntil((async () => {
    const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = l.find(x => x.url.includes('#' + code)) || l[0];
    if (c) { await c.focus(); c.postMessage({ code }); } else await self.clients.openWindow('/#' + code);
  })());
});
