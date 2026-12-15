// Етап 7: сервер нагадувань — підпис VAPID, що робимо з відповідями сервісів сповіщень; service worker показує текст
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'eyJtest' };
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
    expect((await handle()).status).toBe(200);
    const fix = JSON.parse(calls.find(c => c[0].endsWith('/remind_fix'))[1].body);
    expect(fix.gone.map(u => u.split('/').pop()).sort()).toEqual(['gone', 'lost']);
    expect(fix.retry.map(u => u.split('/').pop()).sort()).toEqual(['busy', 'net']);
    expect(calls.find(c => c[0].endsWith('/ok'))[1].body).toBeUndefined();
  });

  it('без ключа не позначає день (remind_due не викликається)', async () => {
    delete env.VAPID_KEY; globalThis.fetch = vi.fn();
    expect((await handle()).status).toBe(500);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('sw.js', () => {
  const run = async saved => {
    const on = {}, shown = [];
    const self = { addEventListener: (k, f) => { on[k] = f; }, registration: { showNotification: (...a) => shown.push(a) } };
    const caches = { open: async () => ({ match: async () => saved }) };
    new Function('self', 'caches', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(self, caches);
    let p; on.push({ waitUntil: x => { p = x; } }); await p;
    return shown;
  };
  it('push показує збережений текст, а без нього — хоч щось', async () => {
    expect((await run(Response.json({ title: 'Трекер', body: 'Розкажи' })))[0]).toMatchObject(['Трекер', { body: 'Розкажи', tag: 'evening' }]);
    expect(await run(undefined)).toHaveLength(1);
    expect(await run(new Response('не json'))).toHaveLength(1);
  });
});
