// Service worker: робота без інтернету.
// Сторінка — спершу мережа (щоб оновлення приходили одразу), без мережі — збережена копія.
// Файли й шрифти — з кешу, а в фоні оновлюються (stale-while-revalidate). Нову версію кешу — зміною VER.
const VER = 'tracker-v9', MSG = 'tracker-msg';   // MSG — текст нагадування від застосунку (src/push.js)

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    await c.addAll(['./', './manifest.webmanifest', './icon-192.png'].map(u => new Request(u, { cache: 'reload' })));
    // код і стилі цієї сторінки: вона завантажила їх раніше, ніж ми запрацювали, — без цього перше відкриття без інтернету було б порожнім
    await c.addAll([...(await (await c.match('./')).text()).matchAll(/"(\.\/assets\/[^"]+)"/g)].map(m => m[1]));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER && k !== MSG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || !/^https?:$/.test(url.protocol)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      // зберігаємо лише саму сторінку трекера: посилання на неіснуючу адресу не має підмінити копію без інтернету
      if (res.ok && url.pathname === new URL('./', location).pathname) { const c = res.clone(); caches.open(VER).then(k => k.put('./', c)); }
      return res; })
      .catch(() => caches.match('./')));
    return;
  }
  // маніфест — завжди свіжий: за ним телефон оновлює іконку встановленого трекера
  if (url.pathname.endsWith('/manifest.webmanifest')) {
    e.respondWith(fetch(r.url, { cache: 'no-cache' }).then(res => { if (!res.ok) throw 0; const c = res.clone(); caches.open(VER).then(k => k.put('./manifest.webmanifest', c)); return res; })
      .catch(() => caches.match('./manifest.webmanifest')));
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

// Вечірнє сповіщення. Тексти мовою інтерфейсу зберіг застосунок ('./remind' — список «заголовок|текст»).
// './left' — номери ще не показаних: беремо випадковий, а коли скінчаться — починаємо коло знову. Тож повторів немає, доки не покажуться всі.
async function remind() {
  let text = 'Tracker|';   // показати треба обовʼязково (вимога браузерів), навіть якщо текстів немає
  try {
    const c = await caches.open(MSG), read = async k => (await c.match(k))?.json().catch(() => null);
    const list = await read('./remind');
    let left = ((await read('./left')) || []).filter(i => i < list.length);
    if (!left.length) left = list.map((_, i) => i);
    text = list[left.splice(Math.floor(Math.random() * left.length), 1)[0]] ?? text;
    await c.put('./left', new Response(JSON.stringify(left)));
  } catch {}
  const [title, body] = text.split('|');
  return self.registration.showNotification(title, { body, icon: './icon-192.png', tag: 'evening' });
}
// План («Ресторан · Завтра, 17:00»). Власного звуку сайтам браузери не дають, тож відрізняємо інакше: сигнал лунає ДВІЧІ
// (вечірнє — один раз), своя вібрація, і сповіщення не зникає саме. Другий сигнал — лише де браузер уміє renotify, інакше була б копія.
async function plans({ lang, list }) {
  const R = self.registration, day = d => new Date(d + 'T00:00').setHours(12), cap = s => s[0].toUpperCase() + s.slice(1);
  // e — емодзі звички
  // вода (id 'w-…') — тихіше: не висить на екрані й не дзвонить двічі; нове замінює попереднє
  const w = p => p.id.startsWith('w-');
  const show = p => R.showNotification(`${p.e || (p.yearly ? '🎉' : '⏰')} ${p.text}`, { icon: './icon-192.png', tag: w(p) ? 'water' : 'plan-' + p.id, renotify: !w(p), requireInteraction: !w(p), vibrate: w(p) ? [200] : [300, 150, 300, 150, 600], data: { day: p.date },
    body: cap(new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(Math.round((day(p.date) - new Date().setHours(12, 0, 0, 0)) / 864e5), 'day')) + (p.at ? ', ' + p.at : '') });
  for (const p of list) await show(p);
  if (!('renotify' in (self.Notification?.prototype || {}))) return;
  await new Promise(r => setTimeout(r, 3000));
  const last = list.filter(p => !w(p)).at(-1); if (last && (await R.getNotifications({ tag: 'plan-' + last.id })).length) await show(last);
}
self.addEventListener('push', e => { let d; try { d = e.data?.json(); } catch {} e.waitUntil(d?.list?.length ? plans(d) : remind()); });   // від сервера: план або порожній (вечірнє)
self.addEventListener('message', e => { if (e.data?.remind) e.waitUntil(remind()); if (e.data?.plans) e.waitUntil(plans(e.data.plans)); });   // від таймера у відкритому трекері

// тап по вечірньому нагадуванню відкриває асистента дня, по плану — його день
self.addEventListener('notificationclick', e => {
  e.notification.close(); const day = e.notification.data?.day;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => {
    if (!l[0]) return self.clients.openWindow(day ? './?day=' + day : './?assist=1');
    l[0].postMessage(day ? { day } : { assist: true }); return l[0].focus();
  }));
});
