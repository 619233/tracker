// Етап 7: сервер нагадувань — підпис VAPID, що робимо з відповідями сервісів сповіщень; service worker показує текст
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { NOTIFY, swapEmoji } from './notify.js';
import { LANGS } from './i18n.js';

const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'eyJtest', CRON_SECRET: 'cron' };
const call = (h = { 'x-cron-secret': 'cron' }) => handle(new Request('https://db.test/functions/v1/remind', { method: 'POST', headers: h }));
let handle, vapid, pub;
beforeAll(async () => {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { x, y, d } = await crypto.subtle.exportKey('jwk', k.privateKey);
  env.KEY = `${x}.${y}.${d}`; pub = k.publicKey;
  globalThis.Deno = { env: { get: n => env[n] }, serve: () => {} };
  ({ handle, vapid } = await import('../supabase/functions/remind/index.ts'));
});
beforeEach(() => { env.VAPID_KEY = env.KEY; vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); });

describe('remind', () => {
  it('підпис VAPID справжній і для правильного сервісу', async () => {
    const [, jwt, k] = (await vapid('https://fcm.googleapis.com/fcm/send/abc', env.KEY)).match(/^vapid t=(\S+), k=(\S+)$/);
    const [h, p, s] = jwt.split('.');
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(s, 'base64url'), Buffer.from(`${h}.${p}`))).toBe(true);
    const c = JSON.parse(Buffer.from(p, 'base64url'));
    expect(c.aud).toBe('https://fcm.googleapis.com');
    expect(c.exp - Date.now() / 1000).toBeLessThan(86400);   // вимога RFC 8292: не більше доби
    expect(Buffer.from(k, 'base64url')).toEqual(Buffer.from(await crypto.subtle.exportKey('raw', pub)));
  });

  it('мертві підписки — видалити, збій — повторити, успішні — не чіпати; push порожній', async () => {
    const calls = [], st = { ok: 201, gone: 410, lost: 404, busy: 503 };
    globalThis.fetch = vi.fn(async (url, o) => {
      calls.push([url, o]);
      if (url.endsWith('/remind_due')) return Response.json(Object.keys(st).map(k => `https://fcm.googleapis.com/${k}`).concat('https://fcm.googleapis.com/net'));
      if (url.endsWith('/remind_fix')) return new Response(null, { status: 204 });
      if (url.endsWith('/net')) throw new Error('timeout');
      return new Response('', { status: st[url.split('/').pop()] });
    });
    expect((await call()).status).toBe(200);
    const fix = JSON.parse(calls.find(c => c[0].endsWith('/remind_fix'))[1].body);
    expect(fix.gone.map(u => u.split('/').pop()).sort()).toEqual(['gone', 'lost']);
    expect(fix.retry.map(u => u.split('/').pop()).sort()).toEqual(['busy', 'net']);
    expect(calls.find(c => c[0].endsWith('/ok'))[1].body).toBeUndefined();
  });

  it('без ключа не позначає день (remind_due не викликається)', async () => {
    delete env.VAPID_KEY; globalThis.fetch = vi.fn();
    expect((await call()).status).toBe(500);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('чужий виклик без секрету не доходить до бази; забутий секрет — теж закрито', async () => {
    globalThis.fetch = vi.fn();
    expect((await call({})).status).toBe(401);
    expect((await call({ 'x-cron-secret': 'undefined' })).status).toBe(401);
    delete env.CRON_SECRET;
    expect((await call({})).status).toBe(500);
    env.CRON_SECRET = 'cron';
    expect(fetch).not.toHaveBeenCalled();
  });

  it('адреса підписки не потрапляє в журнал', async () => {
    globalThis.fetch = vi.fn(async url => {
      if (url.endsWith('/remind_due')) return Response.json(['https://fcm.googleapis.com/fcm/send/TAJNE']);
      if (url.endsWith('/remind_fix')) return new Response(null, { status: 204 });
      throw new TypeError(`error sending request for url (${url})`);
    });
    await call();
    expect(console.error.mock.calls.flat().join()).not.toContain('TAJNE');
  });
});

// розшифрування як у браузері (RFC 8291): перевіряємо ним і приклад зі стандарту, і власне шифрування
const u8 = s => new Uint8Array(Buffer.from(s, 'base64url')), b64u = b => Buffer.from(b).toString('base64url'), join = (...l) => new Uint8Array(Buffer.concat(l.map(x => Buffer.from(x))));
async function open(body, pub, d, auth) {
  const raw = u8(pub), key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33)), d }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const salt = body.slice(0, 16), as = body.slice(21, 86), their = await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const ikm = await hkdf(u8(auth), new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: their }, key, 256)), join('WebPush: info\0', raw, as), 32);
  const cek = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, join('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const out = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, join('Content-Encoding: nonce\0'), 12) }, cek, body.slice(86)));
  expect(out.at(-1)).toBe(2); return Buffer.from(out.slice(0, -1)).toString();
}
const UA = { p: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', d: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', a: 'BTBZMqHH6r4Tts7J_aSIgg' };
describe('remind: плани', () => {
  it('приклад зі стандарту RFC 8291 розшифровується (тобто перевірка чесна)', async () => {
    const body = u8('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
    expect(await open(body, UA.p, UA.d, UA.a)).toBe('When I grow up, I want to be a watermelon');
  });
  const plans = (list, extra = {}) => ({ endpoint: 'https://fcm.googleapis.com/ok', p256dh: UA.p, auth: UA.a, lang: 'uk', list, ...extra });
  const serve = (due, calls, push = () => 201) => { globalThis.fetch = vi.fn(async (url, o) => { calls.push([url, o]);
    if (url.endsWith('/remind_due')) return Response.json([]); if (url.endsWith('/plan_due')) return due === 'old' ? new Response('{}', { status: 404 }) : Response.json(due);
    if (/\/(remind_fix|plan_retry)$/.test(url)) return new Response(null, { status: 204 }); return new Response('', { status: push(url) }); }); };
  it('текст плану їде зашифрованим, людина отримує саме його', async () => {
    const calls = [], list = [{ id: 'p', text: 'Ресторан 🍝', date: '2027-04-27', at: '17:00' }]; serve([plans(list)], calls); await call();
    const o = calls.find(c => c[0].endsWith('/ok'))[1]; expect(o.headers['Content-Encoding']).toBe('aes128gcm'); expect(Buffer.from(o.body).toString('latin1')).not.toContain('2027');
    expect(JSON.parse(await open(new Uint8Array(o.body), UA.p, UA.d, UA.a))).toEqual({ lang: 'uk', list });
  });
  it('багато планів — кілька сповіщень, кожне в межах 4 КБ', async () => {
    const calls = []; serve([plans(Array.from({ length: 9 }, (_, i) => ({ id: 'id'.repeat(18), text: '🎉'.repeat(100) + i, date: '2027-04-27', at: null })))], calls); await call();
    const b = calls.filter(c => c[0].endsWith('/ok')).map(c => c[1].body); expect(b.length).toBe(3); for (const x of b) expect(x.length).toBeLessThanOrEqual(4096);
  });
  it('мертве — прибрати, збій — повторити план, а вечірнє не чіпати', async () => {
    const calls = []; serve([plans([], { endpoint: 'https://fcm.googleapis.com/gone', list: [{ id: 'a', text: 'a', date: '2027-01-01' }] }), plans([{ id: 'a', text: 'a', date: '2027-01-01' }], { endpoint: 'https://fcm.googleapis.com/busy' })], calls, u => (u.endsWith('gone') ? 410 : 503)); await call();
    expect(JSON.parse(calls.find(c => c[0].endsWith('/remind_fix'))[1].body)).toEqual({ gone: ['https://fcm.googleapis.com/gone'], retry: [] });
    expect(JSON.parse(calls.find(c => c[0].endsWith('/plan_retry'))[1].body)).toEqual({ urls: ['https://fcm.googleapis.com/busy'] });
  });
  it('зіпсовані ключі в одного чи стара база — інші нагадування йдуть', async () => {
    const calls = []; serve([plans([{ id: 'a', text: 'a' }], { p256dh: 'xx' }), plans([{ id: 'a', text: 'a' }])], calls); expect((await call()).status).toBe(200);
    expect(calls.filter(c => c[0].endsWith('/ok'))).toHaveLength(1);
    serve('old', calls); expect((await call()).status).toBe(200);
  });
});

describe('sw.js', () => {
  const run = async (texts, times = 1) => {
    const on = {}, shown = [], store = { './remind': texts };
    const self = { addEventListener: (k, f) => { on[k] = f; }, registration: { showNotification: (...a) => shown.push(a) } };
    const caches = { open: async () => ({ match: async k => (store[k] == null ? undefined : new Response(store[k])), put: async (k, r) => { store[k] = await r.text(); } }) };
    new Function('self', 'caches', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(self, caches);
    for (let i = 0; i < times; i++) { let p; on.push({ waitUntil: x => { p = x; } }); await p; }
    return shown;
  };
  it('тексти не повторюються, доки не покажуться всі', async () => {
    const shown = await run(JSON.stringify(NOTIFY.uk), NOTIFY.uk.length + 1);
    expect(new Set(shown.slice(0, -1).map(x => x[0])).size).toBe(NOTIFY.uk.length);
    expect(shown.at(-1)[1]).toMatchObject({ tag: 'evening' });   // коло почалось знову
  });
  it('план: свій заголовок, «завтра» мовою людини, другий сигнал; прибране між сигналами — не повертаємо', async () => {
    const sw = async (tags, data, renotify = true) => {
      const on = {}, shown = [], self = { addEventListener: (k, f) => { on[k] = f; }, Notification: { prototype: renotify ? { renotify: 1 } : {} }, registration: { showNotification: (...a) => shown.push(a), getNotifications: async () => tags } };
      new Function('self', 'caches', 'setTimeout', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(self, {}, f => f());
      let p; on.push({ data: { json: () => data }, waitUntil: x => { p = x; } }); await p; return shown;
    };
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
    const one = n => ({ lang: 'uk', list: [{ id: 'p', text: 'Ресторан', date: day(n), at: '17:00' }] });
    const a = await sw([1], one(1)); expect(a).toHaveLength(2); expect(a[0]).toEqual(['⏰ Ресторан', expect.objectContaining({ body: 'Завтра, 17:00', tag: 'plan-p', renotify: true, requireInteraction: true, data: { day: day(1) } })]);
    expect(await sw([], one(0))).toHaveLength(1); expect(await sw([1], one(0), false)).toHaveLength(1);
    expect((await sw([], { lang: 'uk', list: [{ id: 'y', text: 'Привітати Олю', date: day(0), at: null, yearly: true }] }))[0]).toMatchObject(['🎉 Привітати Олю', { body: 'Сьогодні' }]);
  });
  it('без текстів чи із зіпсованими — все одно показує (вимога браузерів)', async () => {
    for (const x of [null, 'не json', '[]']) expect((await run(x))[0][0]).toBe('Tracker');
  });
  it('список текстів: 4 мови, «заголовок|текст», без повторів', () => {
    expect(Object.keys(NOTIFY)).toEqual(LANGS);
    for (const l of LANGS) {
      for (const x of NOTIFY[l]) expect(x).toMatch(/^[^|]+\|[^|]+$/);
      expect(new Set(NOTIFY[l]).size).toBe(200);
      for (const x of NOTIFY[l]) expect(x).toMatch(/\p{Extended_Pictographic}|️⃣/u);   // смайлик є в кожному
    }
  });
  it('старий телефон: нові смайлики замінено старими, решту не чіпаємо', () => {
    const fresh = /[\u{1F900}-\u{1FAFF}\u{1F6D5}-\u{1F6DF}]|\u200D/u;   // Unicode 9+ і складені
    for (const l of LANGS) for (const x of NOTIFY[l]) {
      const y = swapEmoji(x, () => false); expect(y).not.toMatch(fresh); expect(y).toMatch(/\p{Extended_Pictographic}|️⃣/u);
      expect(swapEmoji(x, () => true)).toBe(x);
    }
  });
});
