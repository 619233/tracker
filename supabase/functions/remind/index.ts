// Етап 7: Edge Function «remind» — вечірнє нагадування. Викликає pg_cron щохвилини (див. ../../push.sql).
// Надсилає порожній push: записи людини через сервіси сповіщень не йдуть, текст показує public/sw.js.
// Кому час — вирішує база (remind_due) і одразу позначає «нагадано», тож зайвий чи чужий виклик нічого не надішле.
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

export async function handle(req: Request) {
  const secret = Deno.env.get('VAPID_KEY'), cron = Deno.env.get('CRON_SECRET');
  if (!cron) { console.error('remind: no CRON_SECRET'); return new Response('no key', { status: 500 }); }
  if (req.headers.get('x-cron-secret') !== cron) return new Response('no', { status: 401 });
  if (!secret) { console.error('remind: no VAPID_KEY'); return new Response('no key', { status: 500 }); }   // до remind_due: інакше день позначили б дарма
  const due: string[] = await (await rpc('remind_due', {})).json();
  const gone: string[] = [], retry: string[] = [];
  await Promise.all(due.map(async url => {
    try {
      const r = await fetch(url, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
        headers: { Authorization: await vapid(url, secret), TTL: '7200', Urgency: 'high' },   // телефон без мережі понад 2 год — уже пізно нагадувати
      });
      if (r.ok) return;
      console.error('remind:', new URL(url).host, r.status, (await r.text()).slice(0, 200));
      (r.status === 404 || r.status === 410 ? gone : retry).push(url);
    } catch (e) { console.error('remind:', new URL(url).host, (e as Error).name); retry.push(url); }
  }));
  if (gone.length || retry.length) await rpc('remind_fix', { gone, retry });
  if (due.length) console.log(`remind: due ${due.length}, gone ${gone.length}, retry ${retry.length}`);
  return new Response('ok');
}
Deno.serve(handle);
