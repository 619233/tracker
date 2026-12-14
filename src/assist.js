// Асистент дня (етап 6): вільна розповідь → поля дня.
// Головний спосіб — ШІ через Edge Function «assistant» (ключ ШІ лише на сервері, у Supabase Secrets).
// Запасний — прості правила нижче (українська й англійська), коли ШІ недоступний: немає входу, інтернету, ліміт.
import { clamp, addEmo, addDays, mondayOf, monthKey, yearKey } from './calc.js';
import { EMO_KEYS } from './i18n.js';
import { sb } from './sync.js';

// Результат: { sleep, water, stress, energy, mood 0–4 (0 — чудово), emo:[ключі EMO_KEYS], well 0–4 (0 — повно сил),
//              tasks:[id виконаних], habits:[id виконаних], thought } — чого не сказано, того немає (null / []).
//              ops:[зміни трекера] — їх застосунок спершу показує й робить лише після «Так» (applyOps).
// ctx = { date, tasks:[{id,text}], habits:[{id,n}], goals:{week,month,year:[{id,text}]}, regular:[{id,wd,text}] } —
//       що вже є в трекері, щоб ШІ і правила знали, що відмічати й що можна прибрати.

// назва функції в Supabase (редактор дав її сам, змінити не можна; код — supabase/functions/assistant)
const FN = 'hyper-handler';
const NUMS = { sleep: [0, 12, 0.5], water: [0, 4, 0.25], stress: [1, 10, 1], energy: [1, 5, 1] };

// Перевірка будь-якої відповіді (ШІ теж може помилитись): лише відомі поля, числа в межах, id — лише з наших списків
export function clean(r, ctx) {
  const o = { emo: [], tasks: [], habits: [], ops: [] };
  if (!r || typeof r !== 'object') return o;
  for (const [k, [a, b, s]] of Object.entries(NUMS)) if (typeof r[k] === 'number' && isFinite(r[k])) o[k] = clamp(Math.round(r[k] / s) * s, a, b);
  for (const k of ['mood', 'well']) if (Number.isInteger(r[k]) && r[k] >= 0 && r[k] <= 4) o[k] = r[k];
  const ids = (l, all) => (Array.isArray(l) ? all.map(x => x.id).filter(id => l.includes(id)) : []);
  o.emo = ids(r.emo, EMO_KEYS.map(id => ({ id })));
  o.tasks = ids(r.tasks, ctx.tasks); o.habits = ids(r.habits, ctx.habits);
  if (typeof r.thought === 'string' && r.thought.trim()) o.thought = r.thought.trim().slice(0, 500);
  o.ops = cleanOps(r.ops, ctx);
  return o;
}

// Зміни трекера від ШІ — лише відомі дії, тексти до 200 знаків, id — лише наявні, дата — ±1 рік від дня, не більше 10 змін.
const SCOPES = ['week', 'month', 'year'];
const up = t => t[0].toUpperCase() + t.slice(1);   // ШІ часто пише «біг» — у трекері назви з великої
const txt = x => (typeof x === 'string' && x.trim() ? up(x.trim().slice(0, 200)) : null);
export function cleanOps(ops, ctx) {
  if (!Array.isArray(ops)) return [];
  const has = (l, id) => (l || []).some(x => x.id === id);
  const near = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= addDays(ctx.date, -366) && d <= addDays(ctx.date, 366);
  const out = [];
  for (const o of ops.slice(0, 30)) {
    if (!o || typeof o !== 'object') continue;
    const t = txt(o.text);
    if (o.op === 'add_task' && t && near(o.date)) out.push({ op: o.op, date: o.date, text: t, done: o.done === true });
    else if (o.op === 'add_goal' && t && SCOPES.includes(o.scope)) out.push({ op: o.op, scope: o.scope, text: t });
    else if (o.op === 'done_goal' && SCOPES.includes(o.scope) && has(ctx.goals?.[o.scope], o.id)) out.push({ op: o.op, scope: o.scope, id: o.id });
    else if (o.op === 'add_habit' && txt(o.name) && !ctx.habits.some(h => h.n.toLowerCase() === o.name.trim().toLowerCase()))
      out.push({ op: o.op, name: txt(o.name), emoji: typeof o.emoji === 'string' && o.emoji.trim() && o.emoji.length <= 8 ? o.emoji.trim() : '✅' });
    else if (o.op === 'del_habit' && has(ctx.habits, o.id)) out.push({ op: o.op, id: o.id });
    else if (o.op === 'add_regular' && t && Number.isInteger(o.wd) && o.wd >= 0 && o.wd <= 6) out.push({ op: o.op, wd: o.wd, text: t });
    else if (o.op === 'del_regular' && has(ctx.regular, o.id)) out.push({ op: o.op, id: o.id });
  }
  return out.slice(0, 10);
}

// де лежать цілі: ключ у s.weeks і поле (як у «Тижні» й «Році»)
export const goalSlot = (scope, date) => {
  const y = +date.slice(0, 4), m = +date.slice(5, 7) - 1;
  return scope === 'week' ? [mondayOf(date), 'goals'] : scope === 'month' ? [monthKey(y, m), 'mgoals'] : [yearKey(y), 'ygoals'];
};

// Застосовує зміни до всього стану n (мутує) — після «Так» у вікні асистента. date — день, відкритий в асистенті.
export function applyOps(n, ops, date, mkId) {
  for (const o of ops) {
    if (o.op === 'add_task') ((n.days[o.date] ??= { tasks: [] }).tasks ??= []).push({ id: mkId(), text: o.text, done: !!o.done });
    else if (o.op === 'add_goal' || o.op === 'done_goal') {
      const [k, f] = goalSlot(o.scope, date), l = ((n.weeks ??= {})[k] ??= {})[f] ??= [];
      if (o.op === 'add_goal') l.push({ id: mkId(), text: o.text, done: false });
      else { const g = l.find(x => x.id === o.id); if (g) g.done = true; }
    }
    else if (o.op === 'add_habit') n.settings.habits.push({ id: mkId(), e: o.emoji, n: o.name });
    else if (o.op === 'del_habit') n.settings.habits = n.settings.habits.filter(h => h.id !== o.id);   // відмітки в днях лишаються, як у «Профілі»
    else if (o.op === 'add_regular') n.settings.regular.push({ id: mkId(), wd: o.wd, text: o.text });
    else if (o.op === 'del_regular') n.settings.regular = n.settings.regular.filter(r => r.id !== o.id);
  }
}

// Записує результат у день d (мутує). Повертає ключі полів, які змінились — для рядків «✓ …».
export function applyDay(d, r) {
  const got = [];
  for (const k of [...Object.keys(NUMS), 'mood', 'well']) if (r[k] != null) { d[k] = r[k]; got.push(k); }
  if (r.emo.length) { d.emo = r.emo.reduce(addEmo, d.emo || []); got.push('emo'); }
  if (r.tasks.length) { (d.tasks || []).forEach(t => { if (r.tasks.includes(t.id)) t.done = true; }); got.push('tasks'); }
  if (r.habits.length) { d.habits ??= {}; r.habits.forEach(id => { d.habits[id] = true; }); got.push('habits'); }
  if (r.thought) { d.thought = d.thought ? d.thought + '\n' + r.thought : r.thought; got.push('thought'); }
  return got;
}

// ШІ, а якщо не вийшло — правила. why: null (ШІ) | 'off' (немає входу) | 'limit' | 'error'
export async function understand(text, lang, ctx) {
  let why = 'off';
  if (sb && (await sb.auth.getSession()).data.session) {
    try {
      const { data, error } = await sb.functions.invoke(FN, { body: { text, lang, ...ctx }, timeout: 25000 });
      if (!error && data?.result) return { r: clean(data.result, ctx), why: null };
      why = error?.context?.status === 429 ? 'limit' : 'error';
    } catch { why = 'error'; }
  }
  return { r: clean(parseRules(text, ctx), ctx), why };
}

// Текст з усіх шматків розпізнавання (SpeechRecognitionResultList або [[{transcript}]]).
// Chrome на Android інколи повторює весь сказаний текст у новому шматку — тоді беремо новий замість старого, без дубля.
export function joinSpeech(results) {
  const parts = [];
  for (const r of Array.from(results)) {
    const t = r[0].transcript.trim(); if (!t) continue;
    const last = parts[parts.length - 1];
    if (last && t.toLowerCase().startsWith(last.toLowerCase())) parts[parts.length - 1] = t; else parts.push(t);
  }
  return parts.join(' ');
}

/* ═════════ Запасні правила ═════════
   shortcut: лише українська й англійська, числа й ключові слова (як у макеті); решту мов розуміє тільки ШІ */
const low = s => s.toLowerCase().replace(/[’'`ʼ]/g, 'ʼ');
// слово починається з одного з коренів (а не трапляється всередині іншого слова)
const rx = stems => new RegExp('(?<![\\p{L}ʼ])(' + stems.join('|') + ')', 'u');
const has = (s, stems) => rx(stems).test(s);

const WORDNUM = { один: 1, одна: 1, одну: 1, одного: 1, два: 2, дві: 2, двох: 2, три: 3, чотири: 4, 'пʼять': 5, шість: 6, сім: 7, 'вісім': 8, 'девʼять': 9,
  десять: 10, одинадцять: 11, дванадцять: 12, 'півтора': 1.5, 'півтори': 1.5, 'пів': 0.5, 'половину': 0.5, 'половиною': 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5 };
function num(s) {
  const m = s.replace(/(\d),(\d)/g, '$1.$2').match(/\d+(\.\d+)?/);
  if (m) return +m[0];
  let v = 0, f = false;
  for (const w of s.split(/[^\p{L}ʼ]+/u)) if (w in WORDNUM) { v += WORDNUM[w]; f = true; }
  if (!f && has(s, ['літр', 'литр', 'liter', 'litre'])) return 1;   // «випив літр»
  return f ? v : null;
}

// поля з числом; порядок важливий: «енергія» перевіряємо до «сну», бо «спав» ≠ «енергія», а «вод» — після «сну»
const FIELD = [
  ['stress', ['стрес', 'stress']],
  ['energy', ['енергі', 'energy']],
  ['sleep', ['спав', 'спала', 'сон(?!\\p{L})', 'сну', 'проспа', 'поспа', 'slept', 'sleep']],
  ['water', ['вод', 'випив', 'випила', 'літр', 'water', 'drank', 'drink', 'liter', 'litre']],
];
const MOOD_KEY = ['настр', 'mood'], WELL_KEY = ['самопоч', 'почува', 'wellbeing', 'feel'];
// рівні настрою 0–4; спершу «дуже погано» (у ньому є «погано»); «непогано» ≠ «погано», бо корінь шукаємо з початку слова
const MOOD_WORDS = [['чудов', 'супер', 'класн', 'відмінн', 'круто', 'кайф', 'щаслив', 'great', 'amazing', 'awesome', 'excellent'],
  ['непога', 'добр', 'гарн', 'not bad', 'good', 'fine'], ['норм', 'так собі', 'звичайн', 'нейтрал', 'so-so', 'so so', 'okay', 'ok(?!\\p{L})', 'normal'],
  ['пога', 'кепськ', 'паршив', 'bad'], ['дуже пога', 'жах', 'very bad', 'terrible', 'awful']];
const MOOD_ORDER = [4, 1, 0, 2, 3];
const WELL_WORDS = [['сильн', 'бадьор', 'енергійн', 'full of energy', 'energetic'], ['добр', 'непога', 'good', 'fine'], ['норм', 'так собі', 'okay', 'ok(?!\\p{L})'],
  ['болить', 'боліла', 'болів', 'травм', 'нездуж', 'пога', 'втом', 'unwell', 'hurt', 'headache', 'tired'], ['хвор', 'застуд', 'темпер', 'sick', 'ill(?!\\p{L})', 'fever', 'flu']];
const WELL_ORDER = [4, 3, 0, 1, 2];
const SICK = [...WELL_WORDS[4], ...WELL_WORDS[3].slice(0, 4), 'headache'];   // хвороба чи біль — самопочуття навіть без слова «самопочуття»
const EMO_WORDS = { 'спокій': ['спок', 'calm', 'relaxed'], 'радість': ['радіс', 'радий', 'рада(?!\\p{L})', 'весел', 'happy', 'joy'], 'вдячність': ['вдяч', 'grateful', 'thankful'],
  'натхнення': ['натхн', 'inspired'], 'втома': ['втом', 'tired', 'exhausted'], 'тривога': ['тривож', 'тривог', 'хвилю', 'anxious', 'anxiety', 'worried'],
  'стрес': ['стрес', 'stressed'], 'сум': ['сум(?!к)', 'sad'], 'злість': ['злий', 'зла(?!\\p{L})', 'злість', 'злюс', 'роздрат', 'бісит', 'angry', 'annoyed'],
  'самотність': ['самот', 'lonely'] };
const ALL = ['всі', 'усі', 'все', 'усе', 'all'], NONE = ['нічого', 'жодн', 'none', 'nothing'];

// за назвою задачі / звички: чи згадано її в частині (за початком слів від 4 літер: «Читання» ← «читав»)
const named = (name, s) => low(name).split(/[^\p{L}ʼ]+/u).filter(w => w.length >= 4).some(w => has(s, [w.slice(0, Math.max(3, Math.min(4, w.length - 1)))]));

export function parseRules(text, ctx) {
  const r = { emo: [], tasks: [], habits: [] };
  let s = low(text);
  // думка дня — усе після слів «думка (дня)», без розбору
  const th = s.match(rx(['думка', 'thought']));
  if (th) { r.thought = text.slice(th.index + th[0].length).replace(/^\s*(дня|of the day)?\s*[:—–-]?\s*/i, '').trim() || undefined; s = s.slice(0, th.index); }
  // частини розповіді: «спав сім годин, випив літр, настрій так собі» (кома між цифрами — це «6,5», не межа)
  for (const p of s.split(/(?:(?<!\d)[,.]|[,.](?!\d)|[;!?\n])+|\s(?:і|й|та|а|але|and|but)\s/u).map(x => x.trim()).filter(Boolean)) {
    const f = FIELD.find(([, st]) => has(p, st));
    if (f) {
      if (f[0] === 'stress' && !/\d/.test(p) && !Object.keys(WORDNUM).some(w => has(p, [w]))) { r.emo.push('стрес'); continue; }   // «стрес» без числа — емоція
      const v = num(p); if (v != null) r[f[0]] = v;
      continue;
    }
    const lv = (W, O) => O.find(i => has(p, W[i]));
    if (has(p, MOOD_KEY)) r.mood ??= lv(MOOD_WORDS, MOOD_ORDER);
    else if (has(p, WELL_KEY) || has(p, SICK)) r.well ??= lv(WELL_WORDS, WELL_ORDER);
    // задачі й звички: «всі задачі», «звички всі», або за назвою
    const tk = has(p, ['задач', 'справ', 'task']), hb = has(p, ['звичк', 'habit']), all = has(p, ALL) && !has(p, NONE);
    if (all && tk) r.tasks.push(...ctx.tasks.map(x => x.id));
    if (all && hb) r.habits.push(...ctx.habits.map(x => x.id));
    if (!all) {
      ctx.tasks.forEach(x => named(x.text, p) && r.tasks.push(x.id));
      ctx.habits.forEach(x => named(x.n, p) && r.habits.push(x.id));
    }
    // емоції; «не тривожно» — не рахуємо
    for (const [e, st] of Object.entries(EMO_WORDS)) {
      const m = p.match(rx(st));
      if (m && !/(?:^|\s)(не|not|ні)\s*$/.test(p.slice(0, m.index))) r.emo.push(e);
    }
    // настрій без слова «настрій»: «день чудовий» (а не частина про самопочуття)
    if (!has(p, MOOD_KEY) && !has(p, WELL_KEY) && !has(p, SICK) && has(p, ['день', 'day'])) r.mood ??= lv(MOOD_WORDS, MOOD_ORDER);
  }
  return r;
}
