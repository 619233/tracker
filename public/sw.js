// Service worker: робота без інтернету.
// Сторінка — спершу мережа (щоб оновлення приходили одразу), без мережі — збережена копія.
// Файли й шрифти — з кешу, а в фоні оновлюються (stale-while-revalidate). Нову версію кешу — зміною VER.
const VER = 'tracker-v4', MSG = 'tracker-msg';   // MSG — текст нагадування від застосунку (src/push.js)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(['./', './manifest.webmanifest', './icon-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER && k !== MSG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || !/^https?:$/.test(url.protocol)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(VER).then(k => k.put('./', c)); return res; })
      .catch(() => caches.match('./')));
    return;
  }
  // лише свій сайт і Google Fonts (шрифт Comfortaa)
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  e.respondWith(caches.open(VER).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});

// нагадування від сервера (порожній push): текст мовою інтерфейсу зберіг застосунок. Показати треба обовʼязково — вимога браузерів
self.addEventListener('push', e => {
  e.waitUntil(caches.open(MSG).then(c => c.match('./remind')).then(r => r?.json()).catch(() => null)
    .then(m => self.registration.showNotification(m?.title || 'Tracker', { body: m?.body || '', icon: './icon-192.png', tag: 'evening' })));
});

// тап по нагадуванню відкриває застосунок — одразу з асистентом дня
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => {
    if (!l[0]) return self.clients.openWindow('./?assist=1');
    l[0].postMessage({ assist: true }); return l[0].focus();
  }));
});
