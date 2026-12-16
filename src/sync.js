// Синхронізація з Supabase (етап 4). Головне сховище — localStorage (працює без інтернету),
// хмара — копія для інших пристроїв. Кожна частина стану — окремий рядок:
//   's' → settings, 'd:2026-12-14' → days, 'w:2026-12-14' → weeks (data = той самий обʼєкт, що й у localStorage).
// Зміни позначаються «брудними» й відправляються; нове з хмари забираємо раз на 10 с і при поверненні в застосунок.
// Конфлікт: якщо рядок змінено тут і ще не відправлено — перемагає цей пристрій.
// Перший вхід на пристрої: що вже є в хмарі — перемагає хмара; чого в хмарі немає — відправляємо.
import { createClient } from '@supabase/supabase-js';
import { load, migrate, save } from './store.js';
import { pushOff } from './push.js';
import { addFinds } from './calc.js';

const URL = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_KEY;   // лише Project URL і publishable/anon key
// вхід лише кодом: сесію з адреси сторінки не беремо, інакше чужим посиланням можна непомітно ввести людину в акаунт зловмисника
export const sb = URL && KEY ? createClient(URL, KEY, { auth: { detectSessionInUrl: false } }) : null;
// прийшли за посиланням зі старого листа: прибираємо ключі з адреси, а «Акаунт» просить код
export const oldLink = /error_code=|access_token=/.test(globalThis.location?.hash || '');
if (oldLink) history.replaceState(null, '', location.pathname);
const MK = 'tracker-sync';   // { uid, since (час сервера останньої отриманої зміни), dirty: {ключ: номер зміни}, n }
const TABLES = { s: ['settings'], d: ['days', 'day'], w: ['weeks', 'week'] };

// стан → Map(ключ → JSON)
export function split(s) {
  const m = new Map([['s', JSON.stringify(s.settings)]]);
  for (const [d, v] of Object.entries(s.days)) m.set('d:' + d, JSON.stringify(v));
  for (const [w, v] of Object.entries(s.weeks || {})) m.set('w:' + w, JSON.stringify(v));
  return m;
}
const put = (s, k, data) => { if (k === 's') s.settings = data; else (k[0] === 'd' ? s.days : (s.weeks ??= {}))[k.slice(2)] = data; };
const get_ = (s, k) => (k === 's' ? s.settings : (k[0] === 'd' ? s.days : s.weeks)?.[k.slice(2)]);

// накласти рядки з хмари [{k, data}] на стан s (мутує s і dirty); повертає, чи щось змінилось
export function merge(s, rows, dirty, first, nextN) {
  let ch = false;
  const remote = new Set();
  for (const r of rows) {
    remote.add(r.k);
    // локальна невідправлена правка — важливіша; але знахідки з іншого пристрою доливаємо
    if (dirty[r.k] && !first) { if (r.k === 's' && addFinds(s.settings, r.data)) ch = true; continue; }
    delete dirty[r.k];
    if (r.k === 's' && addFinds(r.data, s.settings)) dirty.s = nextN();   // у хмарі бракує знахідок цього пристрою — відправимо обʼєднане
    if (JSON.stringify(get_(s, r.k)) !== JSON.stringify(r.data)) { put(s, r.k, r.data); ch = true; }
  }
  if (first) for (const k of split(s).keys()) if (!remote.has(k)) dirty[k] = nextN();
  if (ch) migrate(s);
  return ch;
}

let meta, snap, getS, setS, inform = () => {}, uid = null, email = '', busy = false, again = false, timer, synced = null;   // synced — чий акаунт уже звіряли з хмарою від запуску
const readMeta = () => { try { return JSON.parse(localStorage.getItem(MK)) || {}; } catch { return {}; } };
const writeMeta = () => { try { localStorage.setItem(MK, JSON.stringify(meta)); } catch {} };
const nextN = () => (meta.n = (meta.n || 0) + 1);
const report = st => inform({ first: !!uid && synced !== uid,   // після запуску чи входу з хмарою ще не звірялись
  st: navigator.onLine === false && st !== 'out' ? 'offline' : st, email, unsent: Object.keys(meta.dirty).length,
  member: !!(email || meta.uid) });   // meta.uid — тут уже входили: без інтернету токен може не оновитись, але людину не замикаємо

// після кожної правки (App.update): позначити змінені частини й відправити за 1,5 с
export function track(s) {
  if (!sb || !snap) return;
  const now = split(s);
  for (const [k, v] of now) if (snap.get(k) !== v) meta.dirty[k] = nextN();
  snap = now; writeMeta();
  clearTimeout(timer); timer = setTimeout(run, 1500);
}

async function pull(since) {
  const out = [];
  for (const [p, [table, col]] of Object.entries(TABLES)) {
    let q = sb.from(table).select('*');
    if (since) q = q.gt('updated_at', new Date(Date.parse(since) - 60000).toISOString());   // запас 1 хв: повільні транзакції
    const { data, error } = await q;
    if (error) throw error;
    for (const r of data) out.push({ k: col ? `${p}:${r[col]}` : 's', data: r.data, at: r.updated_at });
  }
  return out;
}

async function push() {
  const list = Object.entries(meta.dirty), s = getS(), by = {};
  for (const [k] of list) {
    const data = get_(s, k); if (data === undefined) continue;
    const [table, col] = TABLES[k[0]];
    (by[table] ??= []).push(col ? { user_id: uid, [col]: k.slice(2), data } : { user_id: uid, data });
  }
  for (const [table, rows] of Object.entries(by)) { const { error } = await sb.from(table).upsert(rows); if (error) throw error; }
  for (const [k, n] of list) if (meta.dirty[k] === n) delete meta.dirty[k];   // те, що змінили під час відправки, лишається
}

export async function run() {
  if (!uid) return report('out');
  if (busy) { again = true; return; }
  busy = true; report('sync');
  try {
    if (meta.uid !== uid) {
      // інший акаунт на цьому пристрої: дані попереднього тут не лишаємо й у новий акаунт не зливаємо
      if (meta.uid) { localStorage.removeItem('tracker-v1'); const f = load(); save(f); snap = split(f); setS(f); }
      meta = { uid, since: null, dirty: meta.uid ? {} : meta.dirty, n: meta.n };
    }
    const first = !meta.since, rows = await pull(meta.since), s = structuredClone(getS());
    if (merge(s, rows, meta.dirty, first, nextN)) { save(s); snap = split(s); setS(s); }
    for (const r of rows) if (!meta.since || r.at > meta.since) meta.since = r.at;
    meta.since ??= new Date(0).toISOString();   // перший вхід із порожньою хмарою теж «відбувся»
    await push();
    writeMeta(); synced = uid; report('ok');
  } catch (e) {
    console.warn('sync', e); writeMeta(); synced = uid; report('err');
  } finally {
    busy = false;
    if (again) { again = false; run(); }
  }
}

// getState/setState — з App; onInfo({st:'out'|'sync'|'ok'|'err'|'offline', email, unsent, member}) — для «Профілю»
export function startSync(getState, setState, onInfo) {
  if (!sb) return;
  getS = getState; setS = setState; inform = onInfo;
  meta = readMeta(); meta.dirty ??= {}; snap = split(getS());
  // у колбеку не можна чекати запитів до Supabase — тому setTimeout
  sb.auth.onAuthStateChange((ev, session) => { uid = session?.user.id || null; email = session?.user.email || ''; setTimeout(run, 0);
    if (ev === 'SIGNED_OUT') setTimeout(() => pushOff(sb), 0);   // вийшли на іншому пристрої чи акаунт видалено — сюди більше не нагадуємо
  });
  setInterval(() => document.visibilityState === 'visible' && run(), 10000);
  addEventListener('online', run);
  addEventListener('offline', () => report('offline'));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && run());
}

// вхід: лист із кодом (вводять у застосунку)
export const sendLink = (mail, captchaToken) => sb.auth.signInWithOtp({ email: mail, options: { captchaToken } });

// вихід: спершу відправити все; дані з пристрою прибираємо (щоб наступний не бачив чужого щоденника)
export const verifyCode = (mail, token) => sb.auth.verifyOtp({ email: mail, token, type: 'email' });

export async function signOut() {
  await run();
  if (Object.keys(meta.dirty).length) return false;
  await pushOff(sb);
  await leave();
  return true;
}

async function leave(scope) {
  await sb.auth.signOut(scope);
  // лише свої ключі: адреса github.io спільна для всіх сайтів акаунта.
  // Ключ входу теж: якщо сервер не відповів, supabase-js лишає його — і після «Вийти» людина була б досі в акаунті
  for (const k of Object.keys(localStorage)) if (k.startsWith('tracker') || k.startsWith(sb.auth.storageKey)) localStorage.removeItem(k);
  location.reload();
}

// видалення акаунта назавжди: спершу сервер (якщо не вийшло — нічого не змінюється), потім цей пристрій
export async function deleteAccount() {
  const { error } = await sb.rpc('delete_me');
  if (error) throw error;
  await pushOff(sb);
  await leave({ scope: 'local' });
}
