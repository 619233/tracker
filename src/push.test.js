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
