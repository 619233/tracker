// Синхронізація з Supabase (етап 4). Головне сховище — localStorage (працює без інтернету),
// хмара — копія для інших пристроїв. Кожна частина стану — окремий рядок:
//   's' → settings, 'd:2026-12-14' → days, 'w:2026-12-14' → weeks (data = той самий обʼєкт, що й у localStorage).
// Зміни позначаються «брудними» й відправляються; нове з хмари забираємо раз на 10 с і при поверненні в застосунок.
// Конфлікт (рядок змінено і тут, і на іншому пристрої) — обʼєднуємо зміни обох (merge3); одне й те саме поле — перемагає цей пристрій.
// Перший вхід на пристрої: що вже є в хмарі — перемагає хмара; чого в хмарі немає — відправляємо.
import { createClient } from '@supabase/supabase-js';
import { load, migrate, save } from './store.js';
import { pushOff } from './push.js';
import { addFinds, regId } from './calc.js';

const URL = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_KEY;   // лише Project URL і publishable/anon key
// вхід лише кодом: сесію з адреси сторінки не беремо, інакше чужим посиланням можна непомітно ввести людину в акаунт зловмисника
export const sb = URL && KEY ? createClient(URL, KEY, { auth: { detectSessionInUrl: false } }) : null;
// прийшли за посиланням зі старого листа: прибираємо ключі з адреси, а «Акаунт» просить код
export const oldLink = /error_code=|access_token=/.test(globalThis.location?.hash || '');
if (oldLink) history.replaceState(null, '', location.pathname);
const MK = 'tracker-sync';   // { uid, since (час сервера останньої отриманої зміни), dirty: {ключ: номер зміни}, base: {ключ: JSON, яким він був у хмарі до правки}, n }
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

const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
// порядок ключів не важить: база повертає їх у своєму порядку
const str = x => JSON.stringify(x, (_, v) => (plain(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
// Три версії: b — спільна до правок, l — тут, r — у хмарі. Хто змінив — того й беремо; списки — за id, обʼєкти — за полями.
export function merge3(b, l, r) {
  const B = str(b), L = str(l), R = str(r);
  if (L === R || R === B) return l;
  if (L === B) return r;
  if (plain(l) && plain(r)) {
    const o = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = merge3(b?.[k], l[k], r[k]); if (v !== undefined) o[k] = v; }
    return o;
  }
  if (Array.isArray(l) && Array.isArray(r)) {
    const [mb, ml, mr] = [b, l, r].map(a => new Map((Array.isArray(a) ? a : []).map(x => [x?.id ?? str(x), x])));
    return [...new Set([...ml.keys(), ...mr.keys()])].map(k => merge3(mb.get(k), ml.get(k), mr.get(k))).filter(x => x !== undefined);
  }
  return l;
}
// Регулярні задачі додались самі, коли день відкрили, — це не правка людини. Вважаємо їх частиною b,
// щоб такий «порожній» день не змагався з днем, заповненим на іншому пристрої, і видалена там задача не поверталась.
function withAuto(b, day, date) {
  if (!day?.reg) return b;
  const auto = (day.tasks || []).filter(x => !x.done && day.reg.some(id => x.id === regId(id, date)) && !b?.tasks?.some(y => y.id === x.id));
  return { ...b, tasks: [...(b?.tasks || []), ...auto], reg: day.reg };
}

// накласти рядки з хмари [{k, data}] на стан s (мутує s, dirty і base); повертає, чи щось змінилось
export function merge(s, rows, dirty, first, nextN, base = {}) {
  let ch = false;
  const remote = new Set();
  for (const r of rows) {
    remote.add(r.k);
    if (dirty[r.k] && !first) {   // змінено і тут, і там
      const l = get_(s, r.k), b = base[r.k] && JSON.parse(base[r.k]), v = merge3(r.k[0] === 'd' ? withAuto(b, l, r.k.slice(2)) : b, l, r.data);
      const was = str(l); if (r.k === 's') addFinds(v, r.data);
      if (str(v) !== was) { put(s, r.k, v); ch = true; }
      if (str(v) === str(r.data)) { delete dirty[r.k]; delete base[r.k]; } else base[r.k] = JSON.stringify(r.data);
      continue;
    }
    delete dirty[r.k]; delete base[r.k];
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
  for (const [k, v] of now) if (snap.get(k) !== v) {
    if (meta.since && !meta.dirty[k] && snap.has(k)) meta.base[k] = snap.get(k);   // до першого входу порівнювати нема з чим
    meta.dirty[k] = nextN();
  }
  snap = now; writeMeta();
  clearTimeout(timer); timer = setTimeout(run, 1500);
}

// стан змінила інша вкладка (App) — це не наша правка
export const adopt = s => { if (snap) snap = split(s); };

const PAGE = 1000;   // більше рядків за один запит Supabase не віддає
async function pull(since) {
  const out = [];
  for (const [p, [table, col]] of Object.entries(TABLES)) for (let i = 0, n = PAGE; n === PAGE; i += PAGE) {
    let q = sb.from(table).select('*').order(col || 'user_id').range(i, i + PAGE - 1);
    if (since) q = q.gt('updated_at', new Date(Date.parse(since) - 60000).toISOString());   // запас 1 хв: повільні транзакції
    const { data, error } = await q;
    if (error) throw error;
    n = data.length;
    for (const r of data) out.push({ k: col ? `${p}:${r[col]}` : 's', data: r.data, at: r.updated_at });
  }
  return out;
}

// Інший пристрій міг записати той самий рядок між нашим читанням і відправкою. Тому чужого не перезаписуємо: нові рядки додаємо,
// а наявні міняємо, лише якщо їх не чіпали після останнього читання (updated_at ≤ since). Запізнились — за мить перечитаємо й обʼєднаємо
async function push() {
  const list = Object.entries(meta.dirty), s = getS(), by = {}, sent = {}, late = new Set();
  for (const [k] of list) {
    const data = get_(s, k); if (data === undefined) continue;
    sent[k] = JSON.stringify(data);
    const [table, col] = TABLES[k[0]];
    (by[table] ??= []).push(col ? { user_id: uid, [col]: k.slice(2), data } : { user_id: uid, data });
  }
  for (const [p, [table, col = 'user_id']] of Object.entries(TABLES)) {
    const rows = by[table]; if (!rows) continue;
    const { data, error } = await sb.from(table).upsert(rows, { ignoreDuplicates: true }).select(col); if (error) throw error;
    const added = new Set(data.map(r => r[col]));
    for (const r of rows) if (!added.has(r[col])) {
      const { data, error } = await sb.from(table).update({ data: r.data }).eq('user_id', uid).eq(col, r[col]).lte('updated_at', meta.since).select(col); if (error) throw error;
      if (!data.length) late.add(p === 's' ? 's' : `${p}:${r[col]}`);
    }
  }
  if (late.size) { clearTimeout(timer); timer = setTimeout(run, 500); }
  for (const [k, n] of list) if (late.has(k)) continue; else if (meta.dirty[k] === n) { delete meta.dirty[k]; delete meta.base[k]; } else meta.base[k] = sent[k];   // те, що змінили під час відправки, лишається
}

export async function run() {
  if (!uid) return report('out');
  if (busy) { again = true; return; }
  busy = true; report('sync');
  try {
    if (meta.uid !== uid) {
      // інший акаунт на цьому пристрої: дані попереднього тут не лишаємо й у новий акаунт не зливаємо
      if (meta.uid) { localStorage.removeItem('tracker-v1'); const f = load(); save(f); snap = split(f); setS(f); }
      meta = { uid, since: null, dirty: meta.uid ? {} : meta.dirty, base: {}, n: meta.n };
    }
    const first = !meta.since, rows = await pull(meta.since), s = structuredClone(getS());
    if (merge(s, rows, meta.dirty, first, nextN, meta.base)) { save(s); snap = split(s); setS(s); }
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
  meta = readMeta(); meta.dirty ??= {}; meta.base ??= {}; snap = split(getS());
  // дві вкладки: невідправлене з іншої не губимо, навіть якщо її закриють (зайва відправка того самого нічого не псує)
  addEventListener('storage', e => {
    const m = e.key === MK && e.newValue && JSON.parse(e.newValue); if (!m || m.uid !== meta.uid) return;
    meta.dirty = { ...m.dirty, ...meta.dirty }; meta.base = { ...m.base, ...meta.base };
  });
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
  while (busy) await new Promise(r => setTimeout(r, 100));   // триває попередня спроба — інакше сказали б «не все відправлено» дарма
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
