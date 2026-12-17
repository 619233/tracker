// Етап 7: Edge Function «remind» — вечірнє нагадування й плани. Викликає pg_cron щохвилини (див. ../../push.sql).
// Вечірнє — порожній push, текст показує public/sw.js. План — з текстом, зашифрованим так, що прочитає лише пристрій людини.
// Кому час — вирішує база (remind_due, plan_due) і одразу позначає «нагадано», тож зайвий чи чужий виклик нічого не надішле.
// «Verify JWT» вимкнено, а чужих відсіює секрет CRON_SECRET (той самий, що cron_secret у Vault, див. push.sql): без нього до бази не йдемо.
// Секрет VAPID_KEY («x.y.d») створює scripts/vapid.mjs.
const SUB = 'https://619233.github.io/tracker/';   // контакт для сервісів сповіщень (вимога VAPID)

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));

// підпис VAPID (RFC 8292): ним сервіс сповіщень переконується, що надсилаємо саме ми
export async function vapid(endpoint: string, secret: string) {
  const [x, y, d] = secret.trim().split('.');
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const jwt = `${json({ typ: 'JWT', alg: 'ES256' })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUB })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(jwt));
  return `vapid t=${jwt}.${b64(new Uint8Array(sig))}, k=${b64(new Uint8Array([4, ...bytes(x), ...bytes(y)]))}`;
}

async function rpc(fn: string, args: unknown) {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS'), key = (keys && JSON.parse(keys).default) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST', body: JSON.stringify(args),
    // старий ключ — це JWT, він іде і в Authorization; новий sb_secret_… — лише в apikey
    headers: { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) },
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
}

type Plan = { endpoint: string; p256dh: string; auth: string; lang: string; list: unknown[] };

export async function handle(req: Request) {
  const secret = Deno.env.get('VAPID_KEY'), cron = Deno.env.get('CRON_SECRET');
  if (!cron) { console.error('remind: no CRON_SECRET'); return new Response('no key', { status: 500 }); }
  if (req.headers.get('x-cron-secret') !== cron) return new Response('no', { status: 401 });
  if (!secret) { console.error('remind: no VAPID_KEY'); return new Response('no key', { status: 500 }); }   // до remind_due: інакше день позначили б дарма
  // вечірнє: порожній push; plan_due — плани з текстом, зашифрованим для пристрою. Збій одного не зупиняє другого
  const due: string[] = await (await rpc('remind_due', {})).json();
  const plans: Plan[] = await rpc('plan_due', {}).then(r => r.json()).catch(e => { console.error('plans:', (e as Error).message); return []; });
  const gone = new Set<string>(), retry: string[] = [], again = new Set<string>();
  await Promise.all([
    ...due.map(async url => { const r = await push(url, secret, 7200); if (r === 'gone') gone.add(url); else if (r) retry.push(url); }),   // телефон без мережі понад 2 год — уже пізно нагадувати
    ...plans.flatMap(p => Array.from({ length: Math.ceil(p.list.length / 4) }, async (_, i) => {   // по 4 плани: межа push — 4 КБ
      const r = await push(p.endpoint, secret, 21600, () => seal(JSON.stringify({ lang: p.lang, list: p.list.slice(i * 4, i * 4 + 4) }), p.p256dh, p.auth));
      if (r === 'gone') gone.add(p.endpoint); else if (r) again.add(p.endpoint);
    })),
  ]);
  if (gone.size || retry.length) await rpc('remind_fix', { gone: [...gone], retry });
  if (again.size) await rpc('plan_retry', { urls: [...again] });
  if (due.length || plans.length) console.log(`remind: due ${due.length}, plans ${plans.length}, gone ${gone.size}, retry ${retry.length + again.size}`);
  return new Response('ok');
}

// один push; null — надіслано, 'gone' — підписки вже немає, 'retry' — спробувати ще
async function push(url: string, secret: string, ttl: number, body?: () => Promise<Uint8Array>) {
  try {
    const r = await fetch(url, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000), body: await body?.(),
      headers: { Authorization: await vapid(url, secret), TTL: String(ttl), Urgency: 'high', ...(body && { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' }) },
    });
    if (r.ok) return null;
    console.error('remind:', new URL(url).host, r.status, (await r.text()).slice(0, 200));
    return r.status === 404 || r.status === 410 ? 'gone' : 'retry';
  } catch (e) { console.error('remind:', new URL(url).host, (e as Error).name); return 'retry'; }
}

// Шифрування тексту для одного пристрою (RFC 8291, aes128gcm): сервіс сповіщень (Google, Apple…) його не прочитає
const cat = (...l: (string | Uint8Array)[]) => { const p = l.map(x => (typeof x === 'string' ? new TextEncoder().encode(x) : x)), o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
export async function seal(text: string, p256dh: string, auth: string) {
  const EC = { name: 'ECDH', namedCurve: 'P-256' }, ua = bytes(p256dh), my = await crypto.subtle.generateKey(EC, true, ['deriveBits']) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', my.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, EC, false, []) }, my.privateKey, 256));
  const ikm = await hkdf(bytes(auth), shared, cat('WebPush: info\0', ua, as), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, cat('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, cat('Content-Encoding: nonce\0'), 12) }, key, cat(text, new Uint8Array([2])));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), as, new Uint8Array(enc));   // розмір запису 4096, довжина ключа 65
}
Deno.serve(handle);
