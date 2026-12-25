// Асистент дня (етап 6): вільна розповідь → поля дня.
// Головний спосіб — ШІ через Edge Function «assistant» (ключ ШІ лише на сервері, у Supabase Secrets).
// Запасний — прості правила нижче (українська й англійська), коли ШІ недоступний: немає входу, інтернету, ліміт.
import { clamp, addEmo, addDays, isoDate, mondayOf, monthKey, yearKey, regId, sleepCap } from './calc.js';
import { EMO_KEYS } from './i18n.js';
import { iconFor } from './habitIcon.js';
import { DAWN, fixRem, findPlan, savePlan, removePlan, goalPlan, dropGoalPlan, setHabitAt, setRegAt, nextYearly, YEARLY_MAX } from './plans.js';
import { sb } from './sync.js';
import { cleanReply, cleanTalk, onlyNothing, isNothing, isLong, phoneNight, screenPain, braveAt, kindly, norm, parts } from './talk.js';

// Результат: { sleep, water, stress, energy, mood 0–4 (0 — чудово), emo:[ключі EMO_KEYS], well 0–4 (0 — повно сил),
//              tasks:[id виконаних], habits:[id виконаних], thought } — чого не сказано, того немає (null / []).
//              ops:[зміни трекера] — їх застосунок спершу показує й робить лише після «Так» (applyOps).
// ctx = { date, now:'YYYY-MM-DDTHH:MM', tasks:[{id,text}], habits:[{id,n}], goals:{week,month,year:[{id,text}]}, regular:[{id,wd,text}], plans:[{id,date,at,text,yearly}] } —
//       що вже є в трекері, щоб ШІ і правила знали, що відмічати й що можна прибрати.

// назва функції в Supabase (редактор дав її сам, змінити не можна; код — supabase/functions/assistant)
const FN = 'hyper-handler';
const NUMS = { sleep: [0, 24, 0.5], water: [0, 4, 0.25], stress: [1, 10, 1], energy: [1, 5, 1] };

// Перевірка будь-якої відповіді (ШІ теж може помилитись): лише відомі поля, числа в межах, id — лише з наших списків
export const NEEDS = ['support', 'advice', 'praise', 'listen'];   // що людині потрібно від відповіді: ШІ розуміє це сам, просити вона не буде
export function clean(r, ctx) {
  const o = { emo: [], tasks: [], habits: [], ops: [] };
  if (!r || typeof r !== 'object') return o;
  for (const [k, [a, b, s]] of Object.entries(NUMS)) if (typeof r[k] === 'number' && isFinite(r[k])) o[k] = clamp(Math.round(r[k] / s) * s, a, b);
  for (const k of ['mood', 'well']) if (Number.isInteger(r[k]) && r[k] >= 0 && r[k] <= 4) o[k] = r[k];
  const ids = (l, all) => (Array.isArray(l) ? all.map(x => x.id).filter(id => l.includes(id)) : []);
  o.emo = ids(r.emo, EMO_KEYS.map(id => ({ id }))).filter(e => e !== 'стрес' || o.stress == null);   // «стрес вісім» — це рівень, а не емоція
  o.tasks = ids(r.tasks, ctx.tasks); o.habits = ids(r.habits, ctx.habits);
  // саме «нічого не зробила» — не думка дня
  if (typeof r.thought === 'string' && r.thought.trim() && !onlyNothing(r.thought)) o.thought = r.thought.trim().slice(0, 500);
  o.ops = cleanOps(r.ops, ctx);
  // тепла відповідь і вчорашні задачі, про які сказано, що вони зроблені
  const reply = cleanReply(r.reply), yd = ids(r.yesterday_done, ctx.yesterday || []);
  if (reply) o.reply = reply; if (NEEDS.includes(r.need)) o.need = r.need; if (yd.length) o.ydone = yd;
  return o;
}

// Зміни трекера від ШІ — лише відомі дії, тексти до 200 знаків, id — лише наявні, дата — ±1 рік від дня, не більше 30 змін (дні народження часто диктують списком).
const SCOPES = ['week', 'month', 'year'];
const NORMS = { sleep: [5, 10, 0.5], water: [0.5, 4, 0.25], stress: [1, 10, 1] };   // межі — як повзунки норм у «Профілі»
const up = t => t[0].toUpperCase() + t.slice(1);   // ШІ часто пише «біг» — у трекері назви з великої
const txt = x => (typeof x === 'string' && x.trim() ? up(x.trim().slice(0, 200)) : null);
// план: at — 'HH:MM', rem — за скільки хвилин нагадати (до тижня), false — не нагадувати
const tm = x => { const m = typeof x === 'string' && x.match(/^(\d{1,2}):(\d\d)$/); return m && m[1] < 24 && m[2] < 60 ? m[1].padStart(2, '0') + ':' + m[2] : null; };
const mins = x => (Number.isInteger(x) && x >= 0 && x <= 10080 ? x : null);
const opt = (at, rem) => ({ ...(at && { at }), ...(rem != null && { rem }) });
export function cleanOps(ops, ctx) {
  if (!Array.isArray(ops)) return [];
  const has = (l, id) => (l || []).some(x => x.id === id);
  // addDays(d, 0) === d — день справжній: «30 лютого» база відхилила б, і синхронізація стала б
  const near = (d, any) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && addDays(d, 0) === d && (any || d >= addDays(ctx.date, -366) && d <= addDays(ctx.date, 366));
  const out = [], now = new Date(ctx.now || ctx.date + 'T00:00');
  // «27 квітня», а ШІ дав квітень, що вже минув, — це наступний рік
  const ahead = d => { const n = typeof d === 'string' && d < addDays(ctx.date, -31) ? String(+d.slice(0, 4) + 1) + d.slice(4) : d; return near(n) ? n : d; };
  for (let o of ops.slice(0, 30)) {
    if (!o || typeof o !== 'object') continue;
    const t = txt(o.text);
    // «нагадай через дві години»: ШІ інколи дає rem: 120 без часу — а «за 120 хв» без часу події нічого не означає, тож це від «зараз»
    if (o.op === 'add_task' && o.done !== true && !tm(o.at) && mins(o.rem) && ctx.now?.startsWith(o.date)) {
      const d = new Date(+now + o.rem * 6e4); o = { ...o, date: isoDate(d), at: d.toTimeString().slice(0, 5), rem: 0 };
    }
    // «резюме закінчив», а «Резюме» — ціль: це виконана ціль, а не нова задача
    const sc = o.op === 'add_task' && t && o.done === true && SCOPES.find(k => same(ctx.goals?.[k] || [], t));
    if (sc) out.push({ op: 'done_goal', scope: sc, id: ctx.goals[sc].find(g => same([g], t)).id });
    else if (o.op === 'add_task' && t && near(o.date)) {
      // записане наперед або з часом нагадуємо завжди, якщо не сказано «без нагадування»
      const done = o.done === true, date = done ? o.date : ahead(o.date), at = tm(o.at), rem = o.rem === false || done ? null : mins(o.rem) ?? (at || date > ctx.date ? 0 : null);
      out.push({ op: o.op, date, text: t, done, ...opt(at, fixRem(date, at, rem, now)) });
    }
    else if (o.op === 'add_yearly' && t && near(`2028-${o.md}`, true)) {   // 2028 — високосний: 29 лютого теж справжнє
      if (!(ctx.plans || []).some(p => p.yearly && p.date.slice(5) === o.md && same([p], t))) { const at = tm(o.at); out.push({ op: o.op, md: o.md, text: t, ...opt(at, o.rem === false ? null : fixRem(nextYearly(o.md, ctx.date), at, mins(o.rem) ?? 0, now)) }); }
    }
    else if (o.op === 'edit_plan' && has(ctx.plans, o.id)) {
      const e = { ...(near(ahead(o.date)) && { date: ahead(o.date) }), ...(tm(o.at) && { at: tm(o.at) }), ...(t && { text: t }), ...(o.rem === false ? { rem: false } : mins(o.rem) != null && { rem: o.rem }) };
      if (Object.keys(e).length) out.push({ op: o.op, id: o.id, ...e });
    }
    else if (o.op === 'del_plan' && has(ctx.plans, o.id)) out.push({ op: o.op, id: o.id });
    else if (o.op === 'add_goal' && t && SCOPES.includes(o.scope)) {
      const date = near(ahead(o.date)) && ahead(o.date), at = tm(o.at); out.push({ op: o.op, scope: o.scope, text: t, ...(date && { date, ...opt(at, fixRem(date, at, mins(o.rem) ?? 0, now)) }) }); }
    else if (o.op === 'remind_goal' && SCOPES.includes(o.scope) && has(ctx.goals?.[o.scope], o.id) && near(ahead(o.date))) {
      const date = ahead(o.date), at = tm(o.at); out.push({ op: o.op, scope: o.scope, id: o.id, date, ...opt(at, fixRem(date, at, mins(o.rem) ?? 0, now)) }); }
    else if ((o.op === 'done_goal' || o.op === 'del_goal') && SCOPES.includes(o.scope) && has(ctx.goals?.[o.scope], o.id)) out.push({ op: o.op, scope: o.scope, id: o.id });
    else if (o.op === 'add_habit' && txt(o.name) && !ctx.habits.some(h => h.n.toLowerCase() === o.name.trim().toLowerCase()))
      out.push({ op: o.op, name: txt(o.name), emoji: typeof o.emoji === 'string' && o.emoji.trim() && o.emoji.length <= 8 ? o.emoji.trim() : iconFor(txt(o.name) || ''), ...opt(tm(o.at)) });
    // нагадувати про наявну звичку щодня; at: null — більше не нагадувати
    else if ((o.op === 'habit_time' || o.op === 'add_habit') && (tm(o.at) || (o.op === 'habit_time' && o.at === null))) { const h = ctx.habits.find(x => (o.op === 'add_habit' ? x.n.toLowerCase() === o.name?.trim?.().toLowerCase() : x.id === o.id)); if (h) out.push({ op: 'habit_time', id: h.id, at: tm(o.at) }); }
    else if (o.op === 'del_habit' && has(ctx.habits, o.id)) out.push({ op: o.op, id: o.id });
    else if (o.op === 'add_regular' && t && Number.isInteger(o.wd) && o.wd >= 0 && o.wd <= 6) out.push({ op: o.op, wd: o.wd, text: t, ...opt(tm(o.at)) });
    else if (o.op === 'regular_time' && has(ctx.regular, o.id) && (tm(o.at) || o.at === null)) out.push({ op: o.op, id: o.id, at: tm(o.at) });
    // «не хочу сповіщень» / «нагадуй знову»; вечірнє (про порожній день) — окремо
    else if (o.op === 'reminders' && typeof o.on === 'boolean') out.push({ op: o.op, on: o.on });
    else if (o.op === 'evening' && (typeof o.on === 'boolean' || tm(o.at))) out.push({ op: o.op, on: o.on !== false, ...opt(tm(o.at)) });
    else if (o.op === 'rename_habit' && has(ctx.habits, o.id) && txt(o.name) && !ctx.habits.some(h => h.n.toLowerCase() === o.name.trim().toLowerCase())) out.push({ op: o.op, id: o.id, name: txt(o.name).slice(0, 40) });
    else if (o.op === 'del_regular' && has(ctx.regular, o.id)) out.push({ op: o.op, id: o.id });
    else if (o.op === 'del_task' && has(ctx.tasks, o.id)) out.push({ op: o.op, id: o.id });
    else if (o.op === 'move_task' && has(ctx.tasks, o.id) && near(o.date) && o.date !== ctx.date) out.push({ op: o.op, id: o.id, date: o.date });
    else if (o.op === 'habit_done' && has(ctx.habits, o.id) && near(o.date)) out.push({ op: o.op, id: o.id, date: o.date });
    else if (o.op === 'set_norm' && Object.hasOwn(NORMS, o.key) && typeof o.value === 'number' && isFinite(o.value)) {
      const [a, b, st] = NORMS[o.key]; out.push({ op: o.op, key: o.key, value: clamp(Math.round(o.value / st) * st, a, b) });
    }
  }
  return out;
}

// де лежать цілі: ключ у s.weeks і поле (як у «Тижні» й «Році»)
export const goalSlot = (scope, date) => {
  const y = +date.slice(0, 4), m = +date.slice(5, 7) - 1;
  return scope === 'week' ? [mondayOf(date), 'goals'] : scope === 'month' ? [monthKey(y, m), 'mgoals'] : [yearKey(y), 'ygoals'];
};

// Застосовує зміни до всього стану n (мутує) — після «Так» у вікні асистента. date — день, відкритий в асистенті.
const same = (l, text) => l.some(x => x.text.trim().toLowerCase() === text.toLowerCase());   // така сама вже є — не дублюємо
export function applyOps(n, ops, date, mkId) {
  for (const o of ops) {
    if (o.op === 'add_task') { const l = (n.days[o.date] ??= { tasks: [] }).tasks ??= []; const x = l.find(x => same([x], o.text)), p = opt(o.at, o.rem); if (!x) l.push({ id: mkId(), text: o.text, done: !!o.done, ...p }); else Object.assign(x, p, o.done && { done: true }); }
    else if (o.op === 'add_yearly') { if ((n.settings.yearly?.length || 0) < YEARLY_MAX) savePlan(n, { id: mkId(), text: o.text, date: '2028-' + o.md, at: o.at, rem: o.rem, yearly: true }, date); }
    else if (o.op === 'del_plan') removePlan(n, o.id, date);
    else if (o.op === 'edit_plan') { const p = findPlan(n, o.id); if (p) savePlan(n, { ...p, date: p.date || '2028-' + p.md, ...o, rem: o.rem === false ? null : o.rem ?? p.rem }, date); }
    else if (o.op === 'add_goal' || o.op === 'done_goal' || o.op === 'del_goal' || o.op === 'remind_goal') {
      const [k, f] = goalSlot(o.scope, date), l = ((n.weeks ??= {})[k] ??= {})[f] ??= [];
      if (o.op === 'add_goal') { if (!same(l, o.text)) l.push({ id: mkId(), text: o.text, done: false }); if (o.date) goalPlan(n, l.find(x => same([x], o.text)), { date: o.date, at: o.at, rem: o.rem }, date); }
      else { const g = l.find(x => x.id === o.id); if (g && o.op === 'remind_goal') goalPlan(n, g, { date: o.date, at: o.at, rem: o.rem }, date); else if (g) { if (o.op === 'del_goal') l.splice(l.indexOf(g), 1); else g.done = true; dropGoalPlan(n, g.id, date); } }
    }
    else if (o.op === 'add_habit') n.settings.habits.push({ id: mkId(), e: o.emoji, n: o.name, ...opt(o.at) });
    else if (o.op === 'habit_time') setHabitAt(n, o.id, o.at);
    else if (o.op === 'del_habit') n.settings.habits = n.settings.habits.filter(h => h.id !== o.id);   // відмітки в днях лишаються, як у «Профілі»
    else if (o.op === 'add_regular') !n.settings.regular.some(r => r.wd === o.wd && r.text.toLowerCase() === o.text.toLowerCase()) && n.settings.regular.push({ id: mkId(), wd: o.wd, text: o.text, ...opt(o.at) });
    else if (o.op === 'regular_time') setRegAt(n, o.id, o.at, date);
    else if (o.op === 'reminders') n.settings.quiet = !o.on;
    else if (o.op === 'evening') { n.settings.remind = o.on; if (o.at) n.settings.remindAt = o.at; }
    else if (o.op === 'rename_habit') { const h = n.settings.habits.find(x => x.id === o.id); if (h) h.n = o.name; }
    else if (o.op === 'del_regular') n.settings.regular = n.settings.regular.filter(r => r.id !== o.id);
    else if (o.op === 'del_task') { const d = n.days[date]; if (d?.tasks) d.tasks = d.tasks.filter(x => x.id !== o.id); }
    else if (o.op === 'move_task') {
      const from = n.days[date]?.tasks || [], i = from.findIndex(x => x.id === o.id); if (i < 0) continue;
      const [tk] = from.splice(i, 1), reg = tk.rem == null && n.settings.regular?.find(r => r.at && regId(r.id, date) === tk.id);   // регулярна з часом нагадає й у новий день
      ((n.days[o.date] ??= { tasks: [] }).tasks ??= []).push({ ...tk, done: false, ...(reg && { rem: 0 }) });
    }
    else if (o.op === 'habit_done') ((n.days[o.date] ??= { tasks: [] }).habits ??= {})[o.id] = true;
    else if (o.op === 'set_norm') n.settings.norm[o.key] = o.value;
  }
}

// Дата й час, які людина може змінити дотиком у картці ще до «Так»: { date?, wd? (день тижня), at?, clear — чи можна без часу, yearly } або null
export function opWhen(o, s, date) {
  const at = o.at || '';
  switch (o.op) {
    case 'add_task': return o.done ? null : { date: o.date, at, clear: true };
    case 'add_yearly': return { date: nextYearly(o.md, date), at, clear: true, yearly: true };
    case 'edit_plan': { const p = findPlan(s, o.id); return p ? { date: o.date || p.date || nextYearly(p.md, date), at: ('at' in o ? o.at : p.at) || '', clear: true, yearly: !!p.yearly } : null; }
    case 'remind_goal': case 'add_goal': return o.date ? { date: o.date, at: at || DAWN } : null;
    case 'move_task': return { date: o.date };
    case 'add_habit': return { at, clear: true };
    case 'add_regular': return { wd: o.wd, at, clear: true };
    case 'habit_time': case 'regular_time': return at ? { at } : null;
    case 'evening': return o.on ? { at: at || s.settings.remindAt } : null;
    default: return null;
  }
}
// та сама зміна з новою датою чи часом (p = { date }, { wd } або { at }); «за годину» лишається, якщо ще встигаємо
export function setWhen(o, p, s, date, now) {
  const w = opWhen(o, s, date), x = { ...o }, d = p.date || w.date, at = 'at' in p ? p.at : w.at;
  if (p.date) o.op === 'add_yearly' ? (x.md = p.date.slice(5)) : (x.date = p.date);
  if ('wd' in p) x.wd = p.wd;
  if ('at' in p) x.at = p.at || null;
  if (!/^(add_task|add_yearly|edit_plan|remind_goal|add_goal)$/.test(o.op) || o.rem === false) return x;
  let rem = o.rem ?? (o.op === 'edit_plan' ? findPlan(s, o.id)?.rem : null) ?? null;
  if (rem == null && p.at && !w.at) rem = 0;             // час щойно зʼявився — у цей час і нагадаємо
  if (!at && rem > 0 && rem < 1440) rem = 0;             // «за годину» без часу не буває
  if (!at && !rem && o.op === 'add_task' && d <= date) rem = null;   // задача на сьогодні без часу — без нагадування
  rem = fixRem(d, at, rem, now); if (rem == null) delete x.rem; else x.rem = rem;
  return x;
}

// Після «Так»: про які щойно записані задачі й цілі спитати «коли нагадати?» — усі, де людина сама не назвала часу.
// at — час нагадування, який уже стоїть (задача наперед — 9:00), або ''. Для цілі дату людина вибирає сама, спершу — today
export function remindable(n, ops, date, today = date) {
  const out = [], add = x => x && !x.done && !out.some(y => y.id === x.id) && out.push(x), pick = (l, o) => l?.find(x => same([x], o.text));
  if (n.settings.quiet) return out;   // людина не хоче нагадувань — не питаємо
  for (const o of ops) {
    if (o.op === 'add_task') { const x = pick(n.days[o.date]?.tasks, o); if (x && !x.done && !x.at && o.date >= today) add({ id: x.id, text: x.text, date: o.date, at: x.rem != null ? '09:00' : '' }); }
    else if (o.op === 'add_habit' && !o.at) { const h = n.settings.habits.find(x => x.n === o.name); if (h && !h.at) add({ id: h.id, text: `${h.e} ${h.n}`, habit: true, at: '' }); }
    else if (o.op === 'add_regular' && !o.at) { const r = n.settings.regular.find(x => x.wd === o.wd && same([x], o.text)); if (r && !r.at) add({ id: r.id, text: r.text, regular: true, at: '' }); }
    else if (o.op === 'add_goal' && !o.date) { const [k, f] = goalSlot(o.scope, date), g = pick(n.weeks?.[k]?.[f], o); if (g && !g.done && !findPlan(n, 'goal-' + g.id)) add({ id: g.id, text: g.text, goal: true, date: today, at: '' }); }
  }
  return out;
}
// відповідь на це питання (мутує n): порожній час — не нагадувати
export function setRemind(n, x, today) {
  if (x.habit) return setHabitAt(n, x.id, x.at);
  if (x.regular) return setRegAt(n, x.id, x.at, today);
  if (x.goal) return x.at ? goalPlan(n, x, { date: x.date, at: x.at }, today) : undefined;
  if (findPlan(n, x.id)) savePlan(n, { id: x.id, text: x.text, date: x.date, at: x.at || null, rem: x.at ? 0 : null }, today);
}

// Зроблене сьогодні поза списком («прибрала в кімнаті») — це факт, а не прохання: записуємо одразу, як сон чи настрій, а не чекаємо «Так».
// Раніше воно лежало в картці «Зробити?» і губилося, якщо її не помітити. Скасувати можна разом з усім.
export function takeWins(r, date, mkId) {
  const w = r.ops.filter(o => o.op === 'add_task' && o.done && o.date === date);
  if (w.length) { r.ops = r.ops.filter(o => !w.includes(o)); r.wins = w.map(o => ({ id: mkId(), text: o.text })); }
  return r;
}

// Записує результат у день d (мутує). Повертає ключі полів, які змінились — для рядків «✓ …».
export function applyDay(d, r) {
  const got = [];
  for (const k of [...Object.keys(NUMS), 'mood', 'well']) if (r[k] != null) { d[k] = r[k]; got.push(k); }
  if (typeof r.nap === 'number') { d.nap = sleepCap(r.nap, d.sleep); got.push('nap'); }
  if (r.emo.length) { d.emo = r.emo.reduce(addEmo, d.emo || []); got.push('emo'); }
  if (r.tasks.length) { (d.tasks || []).forEach(t => { if (r.tasks.includes(t.id)) t.done = true; }); got.push('tasks'); }
  if (r.habits.length) { d.habits ??= {}; r.habits.forEach(id => { d.habits[id] = true; }); got.push('habits'); }
  if (r.wins?.length) {
    d.tasks ??= [];
    r.wins.forEach(w => { const x = d.tasks.find(y => same([y], w.text)); if (!x) d.tasks.push({ ...w, done: true }); else { w.id = x.id; w.was = x.done; x.done = true; } });   // така вже є в списку — відмічаємо її
    got.push('wins');
  }
  if (r.thought) { d.thought = d.thought ? d.thought + '\n' + r.thought : r.thought; got.push('thought'); }
  return got;
}

// «Скасувати»: повертає лише те, що змінила ця відповідь r (prev — поля до неї); додане пізніше — задачі, думки, відмітки — лишається
export function undoDay(d, r, prev, keys) {
  for (const k of keys) {
    if (k === 'tasks') (d.tasks || []).forEach(x => { if (r.tasks.includes(x.id)) x.done = !!prev.tasks?.find(y => y.id === x.id)?.done; });
    else if (k === 'wins') r.wins.forEach(w => { if (w.was == null) d.tasks = (d.tasks || []).filter(x => x.id !== w.id); else { const x = (d.tasks || []).find(y => y.id === w.id); if (x) x.done = w.was; } });
    else if (k === 'habits') r.habits.forEach(id => { if (d.habits) d.habits[id] = !!prev.habits?.[id]; });
    else if (k === 'thought') d.thought = (d.thought || '').replace((prev.thought ? '\n' : '') + r.thought, () => '').replace(/^\n/, '');
    else if (prev[k] === undefined) delete d[k]; else d[k] = prev[k];
  }
}

// Скільки викликів ШІ лишилось сьогодні (каже сервер у кожній відповіді); null — ще не знаємо
const LEFT = 'tracker-ai-left';
export const aiLeft = today => { try { const v = JSON.parse(localStorage.getItem(LEFT)); return v?.day === today ? v.left : null; } catch { return null; } };
const noteLeft = left => typeof left === 'number' && localStorage.setItem(LEFT, JSON.stringify({ day: new Date().toLocaleDateString('sv'), left }));

// виклик функції; why: null (вийшло) | 'off' (немає входу) | 'limit' | 'error'
async function callAI(body) {
  if (!sb || !(await sb.auth.getSession()).data.session) return { why: 'off' };
  try {
    const { data, error } = await sb.functions.invoke(FN, { body, timeout: 25000 });
    if (!error && data?.result) { noteLeft(data.left); return { res: data.result, why: null }; }
    if (error?.context?.status === 429) { noteLeft(0); return { why: 'limit' }; }
  } catch {}
  return { why: 'error' };
}

// Зайве від ШІ: думка, що повторює щойно записані справи, і самопочуття, виведене лише з настрою (said — попередня репліка асистента: «Як почуваєшся?» — «погано»)
const BODY = ['голов', 'спин', 'живіт', 'живот', 'горл', 'горло', 'нежит', 'насморк', 'кашел', 'кашл', 'нудит', 'тошнит', 'зноб', 'озноб', 'ниет', 'ниє', 'стомл', 'сил(?!ь)', 'виспа', 'выспа', 'ache', 'pain', 'sore', 'cough', 'exhaust', 'dolor', 'tosse', 'nausea'];
// звичку ШІ впізнає й без її назви: «finito un libro» — це «Читання»
const KIN = [['чит', 'книг', 'read', 'book', 'libr', 'legg', 'lett'], ['гуля', 'прогул', 'walk', 'passegg', 'cammin']];
// ті самі звички, коли ШІ записав їх справою: тут лише дієслова («Купити книгу» — не читання)
const KIN_DID = [['чита', 'почита', 'прочита', 'дочита', 'read(?!y)', 'legg'], ['гуля', 'погуля', 'прогул', 'вигул', 'выгул', 'пішки', 'пешком', 'walk', 'passegg', 'cammin']];
const SMALL = new Set('сьогодні сегодня today oggi потім потом ще ещё вже уже нарешті наконец the and una uno del for'.split(' '));
const stems = s => (low(s).match(/[\p{L}ʼ]{3,}/gu) || []).filter(w => !SMALL.has(w)).map(w => w.slice(0, 5));   // 5, щоб akin бачив, що слово коротке
// нова думка дня без того, що в known уже є: «Сварка з другом» і «Посварилась з другом» — одне й те саме. «Не приїхала» й «приїхала» — різне
export const freshThought = (th, known) => {
  const key = s => ({ no: /(?<![\p{L}ʼ])(не|ні|not|non|never)(?![\p{L}ʼ])|nʼt/u.test(low(s)), w: isRow(s) ? ['#', ...stems(low(s).replace(new RegExp(rx(ROW).source + '[\\p{L}ʼ]*', 'gu'), ' '))] : stems(s) });
  const seen = (known || '').split('\n').filter(Boolean).map(key), out = [];
  for (const l of (th || '').split('\n')) { const k = key(l); if (!l.trim() || (k.w.length && seen.some(x => x.no === k.no && k.w.every(a => x.w.some(b => akin(a, b)))))) continue; seen.push(k); out.push(l); }
  return out.join('\n');
};
// «пили» — «пити», «їли» — «їсти»: у коротких слів спільний лише початок
const akin = (a, b) => a.slice(0, 4) === b.slice(0, 4) || (a.length < 5 && b.length < 5 && (a.slice(0, 2) === b.slice(0, 2) || (a[0] === 'ї' && b[0] === 'ї')));
// емоція, про яку людина не сказала («посварилась» → «злість»), — здогад ШІ. EMO_WORDS — слова запасних правил, тут ще ширше, щоб не загубити сказаного.
// shortcut: за коренями слів; емоцію, названу зовсім незвично, не запишемо — її легко додати дотиком
const EMO_MORE = {
  'спокій': ['умиротвор', 'peace', 'seren', 'розслаб', 'расслаб', 'relax', 'rilass'], 'радість': ['щасл', 'счаст', 'кайф', 'раді(?!о)', 'радую', 'порад', 'захват', 'восторг', 'задовол', 'доволь', 'доволен', 'приємн', 'приятн', 'смія', 'смея', 'glad', 'excited', 'delight', 'enjoy', 'proud', 'laugh', 'entusiast', 'divert', 'fier[oa]', 'risat'],
  'вдячність': ['дяку', 'спасиб', 'thank', 'grazie', 'ringrazi'], 'натхнення': ['мотив', 'надих', 'воодуш', 'окрил', 'inspir', 'motivat', 'ispir'],
  'втома': ['вимот', 'вимуч', 'виснаж', 'замуч', 'замор', 'вымот', 'вымуч', 'измот', 'измуч', 'сил(?!ьн)', 'виспа', 'выспа', 'невисп', 'недосп', 'сонн', 'нулі', 'нуле', 'вигор', 'выгор', 'розбит', 'разбит', 'ледве', 'еле', 'drain', 'worn', 'sleepy', 'exhaust', 'burn', 'energy', 'esaust', 'sfinit', 'distrutt', 'a terra', 'assonnat'],
  'тривога': ['бою', 'страх', 'страш', 'панік', 'паніч', 'паник', 'мандраж', 'неспок', 'беспок', 'nerv', 'scared', 'afraid', 'panic', 'fear', 'paura', 'agitat'], 'стрес': ['stress', 'напруж', 'напряж', 'overwhelm', 'pressure', 'tense', 'tes[oa](?!\\p{L})'],
  'сум': ['засмут', 'смут', 'плак', 'плач', 'розплак', 'заплак', 'расплак', 'сльоз', 'слез', 'слёз', 'туга', 'тоск', 'печал', 'розстро', 'расстро', 'розчаров', 'разочар', 'депрес', 'unhappy', 'cry', 'cried', 'tears', 'upset', 'down(?!\\p{L})', 'depress', 'heartbr', 'piang', 'pianto', 'lacrim', 'delus', 'giù'],
  'злість': ['злюс', 'злиш', 'злит', 'злил', 'злят', 'злюч', 'злост', 'розізли', 'роззли', 'разозл', 'обозл', 'розлю', 'лють', 'гнів', 'гнев', 'серджу', 'сержу', 'розсерд', 'рассерд', 'драту', 'раздраж', 'біси', 'вибіс', 'выбес', 'взбес', 'агрес', 'ненавид', 'mad(?!\\p{L})', 'anger', 'furious', 'irritat', 'aggress', 'rabbia', 'arrabb', 'incazz', 'furios'],
  'самотність': ['самоті', 'одиноч', 'alone', 'loneli', 'solitar', 'da sol[oa]'] };
// людина каже про щось важке — навіть якщо ШІ не назвав емоції; «стрес 3» сюди не входить, високий стрес видно з hardDay
const ROW = ['посвар', 'сварил', 'сварк', 'поссор', 'ссор', 'quarrel', 'argued', 'had an? (?:fight|row|argument)', 'litig'];
export const isRow = text => has(low(text), ROW);
const HURT = [...ROW, 'плака', 'сльоз', 'слез', 'завалила', 'завалив', 'провалил', 'провалив', 'cried', 'crying', 'failed', 'pianto', 'bocciat', 'болить', 'болит', 'hurt', 'headache', 'fa male', 'важк', 'тяжел', 'тяжёл', 'pesant', 'не виспа', 'не выспа', 'невисп', 'недосп'];
// сварка у відповіді — лише коли людина говорить про неї зараз або в розмові коротко продовжує щойно сказане (prev); інакше це хвіст зі старої репліки
export const noOldRow = (reply, txt, prev = '') => { if (!reply || isRow(txt) || (isRow(prev) && txt.trim().split(/\s+/).length <= 7)) return reply;
  const out = (reply.match(/[^.!?…]+[.!?…]*\s*/gu) || []).filter(x => !isRow(x)).join('').trim(); return /\p{L}/u.test(out) ? out : null; };
export const hardText = text => has(low(text), [...['тривога', 'сум', 'злість', 'самотність'].flatMap(e => [...EMO_WORDS[e], ...EMO_MORE[e]]), ...EMO_WORDS['втома'], ...HURT]);
// Подія з людиною чи сварка, яку ШІ розібрав, але нікуди не поклав (раз записав лише «злість»), — іде в думку дня словами людини.
// who: false — у розмові, де згадка людини частіше відповідь на питання; там рятуємо лише сварку.
// shortcut: лише ці дві теми; решту загубленого з тексту надійно не впізнати
const WHO = ['мам', 'мат[иі](?!\\p{L})', 'тат(?=(?:о|а|у|ом|ові)(?!\\p{L}))', 'пап(?=(?:а|ы|е|у|ой)(?!\\p{L}))', 'брат(?!и(?!\\p{L})|ь)', 'сестр', 'подру[гжз]', 'друз', 'друг(?=(?:ом|ові)?(?!\\p{L}))', 'бабус', 'бабуш', 'дідус', 'дедуш', 'чоловік', 'муж(?=(?:а|ем|у)?(?!\\p{L}))', 'дружин', 'доньк', 'дочк', 'син(?=(?:а|ом|ові)?(?!\\p{L}))', 'сын(?=(?:а|ом|у)?(?!\\p{L}))',
  'колег', 'коллег', 'сусід', 'сосед', 'm[ou]m(?!\\p{L})', 'mother', 'dad(?!\\p{L})', 'father', 'brother', 'sister', 'friend(?!ly)', 'husband', 'wife', 'colleague', 'mamma', 'madre', 'papà', 'padre', 'fratell', 'sorell', 'amic[aohi]', 'marito', 'moglie', 'colleg[ah]'];
const LATER = ['завтра', 'tomorrow', 'domani', 'хочу', 'want', 'vorrei', 'треба', 'надо', 'нужно', 'need', 'порад(?!і|у)', 'посовет', 'suggest', 'consigli'], PEACE = ['помир', 'примир', 'made up', 'pace'];
export function lost(text, r, ctx, who = true) {
  if (isCommand(text) || r.ops.some(o => o.op !== 'add_task' || !o.done)) return null;
  const known = [...r.ops, ...(ctx.tasks || []).filter(x => r.tasks.includes(x.id)), ...(ctx.yesterday || []).filter(x => r.ydone?.includes(x.id))].map(x => low(x.text));
  const nums = c => { const p = parseRules(c, { tasks: [], habits: [] }); return [...Object.keys(NUMS), 'mood', 'well'].some(k => p[k] != null); };
  const event = c0 => {
    const c = c0.replace(/^(?:потім|потом|then|poi)\s+/iu, ''), s = low(c); if (c.includes('?') || has(s, LATER)) return null;
    const b = braveAt(s); if (b >= 0 && who) return c.slice(b);
    const row = s.match(rx(ROW)), m = row || (who && s.match(rx(WHO)));
    if (!m || (known.some(x => has(x, [m[1]])) && c.split(/\s+/).length < 9) || (row ? NOT.test(s.slice(0, m.index)) : stems(c).length < 2 || NOT.test(s))) return null;
    return row && (nums(c) || c.split(/\s+/).length > 8) ? c.slice(m.index) : nums(c) ? null : c;
  };
  const out = []; let on = false;   // on — попередній шматок узято: «досі злюсь», «але помирились» ідуть разом із ним
  // довгу надиктовану розповідь без розділових знаків ділять слова «потім», «ще»
  for (const c of text.split(isLong(text) ? /(?<=[.!?…;:,\n])\s+|\s+(?=(?:а|але|но|but|ma|però|потім|потом|ще|ещё|еще|then|poi)\s)/u : /(?<=[.!?…;:,\n])\s+|\s+(?=(?:а|але|но|but|ma|però)\s)/u)) {
    const e = event(c) ?? (on && !nums(c) && !c.includes('?') && (hardText(c) || has(low(c), PEACE)) ? c : null);
    on = !!e; if (e) out.push(e);
  }
  const s = out.join(' ').replace(/^(?:а|але|і|й|та|но|и|but|and|ma|e)\s+(?=\p{L})/iu, '').replace(/[\s,;:]+$/u, '');
  return s ? up(s.slice(0, 500)) : null;
}
// людина сама просить записати думку («думка дня: …») — тоді без запитання; решту думок асистент лише пропонує
export const askedThought = text => /(?<!\p{L})(думк|мысль|запиши|занотуй|pensiero|(the |my )?thought( of the day| is|$))/u.test(norm(text)) || /(thought|pensiero)\s*[:—–-]/iu.test(text);
// «Сон 7 годин і трохи втоми» — перелік полів, а не думка й не жива відповідь
const listy = s => onlyFields(s) && has(low(s), KNOWN) && !has(low(s), ['норм(?:а|у|и|ою|ой)(?!\\p{L})']);
export const noList = reply => { if (!reply) return null; const l = parts(reply), out = l.filter(x => x.includes('?') || !/\p{L}/u.test(x) || !listy(x)); return out.some(x => /\p{L}/u.test(x) && !x.includes('?')) ? out.join('').trim() : reply; };
const IDLE = /^(лягла |ліг |легла |л[её]г |вста(ла|в|л) |прокинул|проснул|woke|went to bed|got up|svegliat|andat\p{L} a letto|pisol|вздр[её]мн|поспа|спала |спав |спал |подрім|дріма|подрем|вздремн|slept|nap|took a nap|dormi|(fatto )?un pisolino)|(сид|стоя|sat|stood|wait).*(черз|очеред|queue|in line)|in (fila|coda)|preso il treno|(випи|выпи|drank|bevut).*(вод[иуы]|water|acqua)|(?<!\p{L})((по)?горта|листа(ти|ть|ла|л)(?!\p{L})|залип|scroll|scorr)|(сид|леж|sat|sit|lying).*(телефон|phone|telefon)|(відкр|откр|open).* (і|и|and) (закр|clos)|(дивит|дивил|смотр|star(e|ing)|look).*(екран|экран|screen)|напис\p{L}* (собі |себе )?(про день|про дні|о дн[ея]) |(?<!\p{L})(біг|беж|ran |run ).*(автобус|маршрутк|потяг|поїзд|поезд|bus|train)/u;
// «Call the bank» → «Called the bank», «Зварити борщ» → «Зварила борщ»: зроблена справа — тим минулим дієсловом, яке людина сказала сама.
// Не сказала або сказала «не подзвонила» — null
const PAST = f => /^[а-яіїєґё]/u.test(f) ? new RegExp(`^${f.replace(/т[иь](ся|сь)?$/u, '')}(в|л|ла|ли|ло)(ся|сь)?$`, 'u') : new RegExp(`^(${f}e?d|${f}${f.at(-1)}ed|${f.replace(/y$/, 'i')}ed|${f.replace(/are$/, 'at')}[oaie]|${f.replace(/ere$/, 'ut')}[oaie]|${f.replace(/ire$/, 'it')}[oaie])$`);
export function past(task, text) {
  const all = low(text).match(/[\p{L}ʼ]+/gu) || [], f = low(task).match(/^[\p{L}ʼ]+/u)?.[0]; if (!f || f.length < 3 || all.includes(f) || (/^[а-яіїєґё]/u.test(f) && !/т[иь](ся|сь)?$/u.test(f))) return null;
  const re = PAST(f), i = all.findIndex((w, i) => re.test(w) && !all.slice(Math.max(0, i - 2), i).some(x => /^(не|ні|ни|not|never|non)$|nʼt$/u.test(x)));
  return i < 0 ? null : all[i][0].toUpperCase() + all[i].slice(1) + task.trim().slice(f.length);
}
const SOSO = /(?<!\p{L})(день|day|giornata)( \p{L}+){0,2} (такий собі|так собі|такой себе|так себе|so-so|così così)/u, ONCE = /сьогодні|сегодня|today|tonight|завтра|tomorrow|oggi|stasera|domani/u;
export function tidy(r, text, ctx) {
  // коротке «так, дуже» — відповідь на питання асистента, тож зважаємо й на нього
  const said = text.trim().split(/\s+/).length <= 4 ? low(ctx.said || '') : '', felt = `${low(text)} ${said}`;
  r.emo = r.emo.filter(e => has(felt, [...EMO_WORDS[e], ...EMO_MORE[e]]));
  if (r.well >= 2 && !has(said, [...WELL_KEY, 'ti senti']) && ![WELL_KEY, SICK, BODY, WELL_WORDS[3].filter(w => w !== 'пога')].some(l => has(low(text), l))) delete r.well;
  // стрес — лише названий: «трохи понервувала» — не «стрес 2»
  if (r.stress != null && !/стрес|stress/u.test(`${felt} ${low(ctx.said || '')}`) && !(/\d|один|два|дв[іе]|три|чотир|четыр|пʼят|пят|ш[іе]ст|с[іе]м|в[іо]с[іе]?м|девʼят|девят|десят|one|two|three|four|five|six|seven|eight|nine|ten|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci/u.test(felt) && /агрес|зл[іо]ст|роздрат|раздраж|напру|напря|anger|angry|irritat|aggress|tension|rabbia|irritaz|tensione/u.test(felt))) delete r.stress;
  if (r.mood == null && SOSO.test(low(text))) r.mood = 2;
  noNap(r, text);
  if (r.need === 'advice' && isNothing(text)) r.need = 'support';   // «нічого не зробила, сил нема» — не час для порад
  if ((r.need !== 'support' && phoneNight(text)) || screenPain(text)) r.need = 'advice';
  if (braveAt(text) >= 0 && ['listen', 'praise'].includes(r.need)) { r.brave = r.need === 'listen'; r.need = 'praise'; }   // brave — ШІ цього не помітив, похвалимо самі
  // нагадати про звичку — щоденне нагадування, а не справа на сьогодні («читання о 21»)
  if (!ONCE.test(low(text))) r.ops = r.ops.map(o => { const h = o.op === 'add_task' && !o.done && o.at && ctx.habits.find(h => low(h.n) === low(o.text)); return h ? { op: 'habit_time', id: h.id, at: o.at } : o; });
  // уже зроблене — відмічене й у минулому часі; така справа вже є в списку — відмічаємо її, а не додаємо другу
  r.ops = r.ops.filter(o => {
    if (o.op !== 'add_task' || o.date !== ctx.date || o.at) return true;
    const p = past(o.text, text); if (p) { o.done = true; delete o.rem; }
    const x = o.done && ctx.tasks.find(x => [low(o.text), low(p || o.text)].some(y => y === low(x.text) || y === low(past(x.text, text) || '')));
    if (x) { if (!r.tasks.includes(x.id)) r.tasks.push(x.id); return false; }
    if (p) o.text = p; return true;
  });
  // сварка — не виконана справа: прибираємо з «Ще зроблено», а подія йде в думку дня
  const rows = r.ops.filter(o => o.op === 'add_task' && o.done && has(low(o.text), ROW)); r.ops = r.ops.filter(o => !rows.includes(o));
  // гортання телефону чи «відкрити файл і закрити» — не зроблена справа
  r.ops = r.ops.filter(o => !(o.op === 'add_task' && o.done && IDLE.test(low(o.text))));
  // «Здала курсова» → «Здала курсову»: якщо дієслово — її слово, то й решту беремо в тій формі, як сказала вона
  const told = low(text).match(/[\p{L}ʼ]+/gu) || [];
  for (const o of r.ops) if (o.op === 'add_task' && o.done && told.includes(low(o.text).match(/[\p{L}ʼ]+/u)?.[0])) o.text = o.text.replace(/[а-яіїєґё’'ʼ]{4,}/gu, w => {
    const x = low(w); if (told.includes(x)) return w;
    const l = [...new Set(told.filter(y => Math.abs(y.length - x.length) < 3 && y.slice(0, Math.max(3, x.length - 2)) === x.slice(0, Math.max(3, x.length - 2))))]; return l.length === 1 ? l[0] : w; });
  // «Здала лабу яку два тижні боялась…» — у назві справи лише сама справа
  for (const o of r.ops) if (o.op === 'add_task' && o.done && o.text.split(/\s+/).length > 5) o.text = o.text.replace(/,?\s+(яку|який|яке|які|котор\p{L}+|which)\s.*$/iu, '');
  for (const o of r.ops.filter(o => o.op === 'add_task' && o.done && o.date === ctx.date)) {
    // звичка з числом («10 000 кроків») потребує саме цієї кількості — її не чіпаємо
    const i = KIN_DID.findIndex(k => has(low(o.text), k)), h = i >= 0 && ctx.habits.find(h => has(low(h.n), KIN[i]) && !/\d/.test(h.n)); if (!h) continue;
    r.ops = r.ops.filter(x => x !== o); if (!r.habits.includes(h.id)) r.habits.push(h.id);
    if (stems(o.text).length > 2 && !r.thought) r.thought = o.text;   // «гуляли з подругою в парку»: подробиці не губимо
  }
  if (r.thought) {
    const done = [...r.ops.filter(o => o.op === 'add_task' && o.done).map(o => o.text), ...ctx.tasks.filter(x => r.tasks.includes(x.id)).map(x => x.text)].map(stems);
    const kin = KIN.filter(k => ctx.habits.some(h => r.habits.includes(h.id) && has(low(h.n), k)));
    const twice = s => { const w = stems(s); return w.length && (done.some(d => w.every(x => d.some(y => akin(x, y)))) || (w.length <= 3 && kin.some(k => has(low(s), k)))); };
    const asked = askedThought(text), left = (r.thought.match(/[^.!?…\n]+[.!?…\n]*/gu) || []).filter(s => !twice(s) && !/не знаю,? (з чого|с чего) (по|на)ча|не знаю,? (за що|за что) (в|у)?зя|where to (start|begin)|da dove (cominci|inizi)/iu.test(s) && (asked || !listy(s))).join('').trim();
    if (left) r.thought = left; else delete r.thought;
    // «пів року від цього тікала» без самої події незрозуміло; «бо …» на початку — уривок
    if (r.thought && r.need === 'praise' && !isLong(text) && low(text).indexOf(low(r.thought)) > braveAt(text) && braveAt(text) >= 0) r.thought = up(text.trim());
    if (r.thought) r.thought = kindly(r.thought.replace(/^(?:бо|зате|потому что|зато|because|perché)\s+(\p{L})/iu, (m, c) => c.toUpperCase()));
    if (r.thought && isLong(text)) {
      // ШІ часом бере думку з середини речення («однокласницю сто років не бачились») або лише одну подію з кількох
      const i = low(text).indexOf(low(r.thought)), verb = i > 0 && text.slice(0, i).match(/(\p{L}+(?:ла|лась|лася|ли|лись|лися|[иаіую]в|вся|л|лся))\s+$/u)?.[1]; if (verb) r.thought = `${verb} ${r.thought}`; r.thought = up(r.thought);
      const more = lost(text, r, ctx), own = stems(r.thought); if (more && !stems(more).some(x => x.length > 4 && own.includes(x))) r.thought = `${r.thought.replace(/[.\s]+$/u, '')}. ${more}`.slice(0, 500);
    }
  } else { const e = lost(text, r, ctx) || rows[0]?.text; if (e) r.thought = e; }
  return r;
}

// ШІ, а якщо не вийшло — правила. «Вчора теж читав» ШІ часто пропускає — тоді звички за вчора знаходимо самі.
// Вода накопичується за день, а ШІ віддає лише названу зараз порцію: «склянка води» при записаних 2 л стирала їх до 0,25.
// «ще склянка» — додаємо; пряме «вода 1,5» чи «насправді…» — замінюємо; інше менше за записане лишаємо. true — залишили записане
const MORE = /(?<!\p{L})((ще|еще|ещё)\s+((випи|выпи)\p{L}*\s+)?((одн|один)\p{L}*\s+)?(склян|стакан|пляш|бутыл|чашк)|(another|one more|an extra)\s+(glass|bottle|cup|lit)|(un altro|ancora un)\p{L}*\s+(bicchiere|bottiglia|litro))/iu;
const FIX = /^\s*(вод[аи]|water|acqua)\s*[:—–=-]?\s*\d|(?<!\p{L})(насправді|actually|на самом деле|in realt|всього|всего|in total|altogether|in tutto)/iu;
export function keepWater(r, text, have) {
  if (r.water == null || !have || FIX.test(text)) return false;
  if (MORE.test(text) && r.water < have) { r.water = Math.min(NUMS.water[1], have + r.water); return false; }
  if (r.water > have) return false;
  const kept = r.water < have; delete r.water; return kept;
}

export async function understand(text, lang, ctx) {
  const { res, why } = await callAI({ text, lang, ...ctx });
  // з «нічого не зробила» ШІ повторно записує справи, які бачить у дні, — лишаємо саму відповідь
  const r = clean(why ? parseRules(text, ctx) : onlyNothing(text) ? { reply: res?.reply } : res, ctx);
  if (!why) tidy(r, text, ctx); else noNap(r, text);
  if (!r.ops.some(o => o.op === 'habit_done')) r.ops.push(...yesterday(text, ctx));
  r.habits = r.habits.filter(id => !r.ops.some(o => o.op === 'habit_done' && o.id === id));   // «вчора читав» — не сьогоднішня відмітка
  return { r, why };
}

// Денна дрімота («вдень поспала годину», «took a nap») — не сон за ніч: у полі «Сон» лишається лише нічний.
const NAP = '(?:по|за)?дрім\\p{L}*|вздр[её]мн\\p{L}*|(?:по)?дрем\\p{L}*|naps?(?!\\p{L})|napped|pisolin\\p{L}*|siesta|riposino', SLEPT = 'поспа\\p{L}*|спала|спав|спал(?!\\p{L})|slept|sleep|dormito|dormivo';
const DAY = '(?:вдень|удень|днем|днём|(?:після|после|по) (?:обід\\p{L}*|обед\\p{L}*|робот\\p{L}*|работ\\p{L}*|пар)|(?:in|during) the (?:day|afternoon)|this afternoon|after (?:lunch|work|school)|(?:nel|di|questo) pomeriggio|dopo (?:pranzo|il lavoro))(?!\\p{L})';
const DARK = /(?<!\p{L})(ніч|ноч|вночі|уночі|night|nott|stanott|всього|лише|тільки|мало|всего|только|лишь|only|just|barely|solo|appena|лягла|(?<!\p{L})ліг(?!\p{L})|легла|лёг(?!\p{L})|went to bed|a letto)/u, HOURS = '(?:годин|час(?!т)|хв|мин|hour|half|min|or[ae](?!\\p{L})|mezz)';
const THEN = /(?<!\p{L})(потім|потом|після|после|then|after|poi|dopo|додому|домой|home|casa|прийшла|прийшов|пришла|пришел|пришёл)(?!\p{L})/u, BED = /(?<!\p{L})(ліг|лягла|лягав|заснул|заснув|лег(?!\p{L})|лёг|легла|went to bed|fell asleep|andat\p{L} a letto|встала|встав|встал)/u;
export function noNap(r, text) {
  if (r.sleep == null) return r;
  const s = low(text).replace(/ʼ(?=or[ae])/g, ' '), bits = s.split(/(?:(?<!\d)[,.]|[,.](?!\d)|[;!?\n])+|\s(?:і|й|та|а|але|и|но|and(?! (?:a )?half)|but|e(?! mezz)|ma|потім|потом|then|poi)\s/u).map(x => x.trim()).filter(Boolean), re = x => new RegExp(`(?<!\\p{L})(?:${x})`, 'u');
  const free = !DARK.test(s) && !/^(сон|sleep|sonno)\s*:/u.test(s), hrs = x => num(x) ?? 1, slept = bits.some(x => re(SLEPT).test(x) && !re(DAY).test(x));
  const nap = bits.filter((x, i) => re(NAP).test(x) || (re(DAY).test(x) && !DARK.test(x) && (re(SLEPT).test(x) || (slept && new RegExp(`^${DAY}\\s+(?:\\p{L}+\\s+){0,2}?(?:\\d|\\p{L}+\\s+)?\\s*${HOURS}`, 'u').test(x))))
    || (free && re(SLEPT).test(x) && re(HOURS).test(x) && hrs(x) <= 2.5 && (/поспа/.test(x) || THEN.test(s.slice(0, s.indexOf(x))) || THEN.test(x))));
  if (!nap.length) return r;
  const rest = bits.filter(x => !nap.includes(x)).join(', '), night = parseRules(rest, { tasks: [], habits: [] }).sleep, left = r.sleep - nap.reduce((a, x) => a + hrs(x), 0);
  // shortcut: «лягла о 23, встала о 7» — віднімаємо дрімоту, бо інструкція велить ШІ її додавати; якщо інструкцію зміниться, прибрати віднімання
  // тривалість дрімоти — лише названа: піде в «Денний сон» (r.nap — години; true — була, та скільки невідомо)
  const h = Math.round(nap.reduce((a, x) => a + (re(HOURS).test(x) ? hrs(x) : 0), 0) * 2) / 2, napH = h > 0 && h <= 8 ? h : 0;
  if (napH) r.nap = napH;
  if (night != null) r.sleep = night; else if (left > 0 && (BED.test(rest) || re(SLEPT).test(rest))) r.sleep = left; else { delete r.sleep; r.nap = napH || true; }
  return r;
}

// Репліка розмови: окремий короткий режим функції. body — про день і попередні репліки, open — вчорашні незроблені задачі
export async function talk(body, open) {
  const { res, why } = await callAI({ mode: 'chat', ...body });
  const r = why ? null : cleanTalk(res, open, body.last, body.text);
  if (r && !r.log && !r.thought) r.thought = lost(body.text, { ops: [], tasks: [], ydone: r.ydone }, { yesterday: open }, false);
  return { r, why };
}

// звички, названі в частині речення зі словом «вчора» / «yesterday» → зміна «виконано вчора» (на картці «Так / Ні»)
export function yesterday(text, ctx) {
  const out = [], d = addDays(ctx.date, -1);
  for (const p of low(text).split(/[,.;!?\n]+|\s(?:а|але|но|but|ma)\s/u)) {
    if (!has(p, YEST) || NOT.test(p) || has(p, PLAN)) continue;
    ctx.habits.forEach(h => named(h.n, p) && !out.some(o => o.id === h.id) && out.push({ op: 'habit_done', id: h.id, date: d }));
  }
  return out;
}

// Висновок ШІ за тиждень / рік: mode 'week' | 'year', data — див. Week.jsx (AiWeek) і Year.jsx (AiYear). Текст до 900 знаків.
export async function aiAdvice(mode, data, lang) {
  const { res, why } = await callAI({ mode, lang, days: data });
  return { text: typeof res?.text === 'string' ? res.text.trim().slice(0, 900) : null, why: why || (res?.text ? null : 'error') };
}

// Відповідь на «ще бракує: стрес, енергія…»: якщо прості правила знайшли ВСІ ці поля — ШІ не потрібен (економимо ліміт)
export function rulesCover(keys, text, ctx) {
  if (isCommand(text)) return null;   // «стрес 3 і додай задачу…» — прохання правила загубили б
  if (!onlyFields(text)) return null;       // «стрес 3, а ще прибрала кухню» — кухня загубилася б
  const r = clean(parseRules(text, ctx), ctx);
  return keys.every(k => r[k] != null) ? r : null;
}

// Коротка відповідь на питання асистента («сім», «так собі») — розбираємо самі, без ШІ (економимо ліміт).
// Слово поля додаємо спереду, щоб спрацювали звичайні правила. null — не вийшло, тоді йде в ШІ.
const ASK_WORD = { sleep: 'сон', water: 'вода', stress: 'стрес', energy: 'енергія', mood: 'настрій', well: 'самопочуття' };
export function quickAnswer(key, text, ctx) {
  if (isCommand(text)) return null;
  if (key === 'thought') {   // «насправді сон 8» у відповідь на «яка думка?» — це виправлення, не думка
    const p = parseRules(text, ctx);
    return [...Object.keys(NUMS), 'mood', 'well'].some(k => p[k] != null) || p.tasks.length || p.habits.length ? null : clean({ thought: text.trim().slice(0, 500) }, ctx);
  }
  if (text.trim().split(/\s+/).length > 4) return null;   // довга відповідь — це вже розповідь
  if (!onlyFields(text)) return null;
  const r = clean(parseRules(`${ASK_WORD[key]} ${text}`, ctx), ctx);
  return r[key] != null ? r : null;
}

// «пропусти», «не знаю», «ні» — лише коли це вся відповідь: «пропустив тренування, стрес 5» — уже розповідь
export const isSkip = text => /^((ні|нет|no),? )?(не треба|не потрібно|не нужно|не надо|no thanks|non serve|non importa|пропусти(ти|мо)?|пропуск|далі|не знаю|не памʼятаю|ні|не хочу|потім|skip|next|no|later|i donʼt know|дальше|не знаю|не помню|нет|потом|salta|avanti|no grazie|non so)( це| усе| все| it| это)?[\s.!]*$/.test(low(text.trim()));
// прохання змінити трекер («додай…», «прибери…») — це завжди до ШІ, а не в поле дня
export const isPlan = text => has(low(text), ['нагада', 'напомн', 'заплан', 'remind', 'ricorda', 'сповіщ', 'уведомл', 'notif', 'promemoria']);   // без ШІ такого не запишемо
// «о 17:00», «в 13» — схоже на план або розпорядок: нехай розбирає ШІ, а не правила
export const isCommand = text => /(?<!\p{L})(о|об|в|at|alle)\s+\d{1,2}(?![\d.,]|\s*(год|час|хв|мин|hour|min|ore|л|l))/u.test(low(text)) || has(low(text), ['дода(й|ти)', 'прибер', 'видал', 'перенес', 'постав', 'зміни(?!в)', 'скасу', 'створ(и|іть)', 'запиши', 'нагада', 'напомн', 'заплан', 'remind', 'ricorda', 'сповіщ', 'уведомл', 'notif', 'promemoria', 'перейм', 'переимен', 'rename', 'rinomina',
  'добавь', 'убери', 'удали', 'измени', 'поставь', 'add ', 'remove', 'delete', 'move ', 'change ', 'set ', 'aggiungi', 'rimuovi', 'elimina', 'sposta', 'cambia']);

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
   shortcut: числа й ключові слова 4 мовами інтерфейсу (uk, ru, en, it); складні фрази розуміє тільки ШІ */
const low = s => s.toLowerCase().replace(/[’'`ʼ]/g, 'ʼ');
// слово починається з одного з коренів (а не трапляється всередині іншого слова)
const rx = stems => new RegExp('(?<![\\p{L}ʼ])(' + stems.join('|') + ')', 'u');
const has = (s, stems) => rx(stems).test(s);

// заперечення («не читав»), плани («хочу випити два літри») і «вчора» — не те, що зроблено сьогодні
const NOT = /(?<![\p{L}ʼ])(не|ні|нет|not|never|non|mai)(?!\p{L})|nʼt(?!\p{L})/u;
const PLAN = ['нагада', 'напомн', 'remind', 'ricorda', 'хочу', 'хотів', 'хотіл', 'планую', 'треба', 'потрібно', 'збираюс', 'буду', 'завтра', 'надо', 'нужно', 'собираюс', 'want', 'need to', 'going to', 'tomorrow', 'voglio', 'vorrei', 'devo', 'domani'];
const YEST = ['вчора', 'учора', 'вчера', 'yesterday', 'ieri'];
// склянка / чашка води ≈ 0,25 л; кава, чай, сік — не вода
const GLASS = ['склян', 'стакан', 'горнят', 'чаш', 'glass', 'cup', 'bicchier', 'tazz'], DRINK = ['кав(а|и|у)', 'ча(й|ю)(?!\\p{L})', 'сік', 'соку', 'пив(о|а)(?!\\p{L})', 'вин(о|а)(?!\\p{L})', 'coffee', 'tea(?!\\p{L})', 'juice', 'beer', 'wine', 'кофе', 'сок(?!\\p{L})', 'caff', 'tè(?!\\p{L})', 'succo', 'birra'];

const LITRE = ['літр', 'литр', 'liter', 'litr'];
const WORDNUM = { один: 1, одна: 1, одну: 1, одного: 1, два: 2, дві: 2, двох: 2, три: 3, чотири: 4, 'пʼять': 5, шість: 6, сім: 7, 'вісім': 8, 'девʼять': 9,
  десять: 10, одинадцять: 11, дванадцять: 12, 'півтора': 1.5, 'півтори': 1.5, 'пів': 0.5, 'половину': 0.5, 'половиною': 0.5,
  две: 2, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, одиннадцать: 11, двенадцать: 12, полтора: 1.5, полторы: 1.5, половиной: 0.5,
  un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, mezzo: 0.5, mezza: 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5 };
const HALF = /половин(ою|ой)|and a half|e mezz[ao]/;   // «сім з половиною»
function num(s) {
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  // «з 23 до 7» — години сну; 11 → 7 теж 8 год, а не 20
  const c = s.match(/(?<!\p{L})(?:з|із|с|from|dalle)\s+(\d{1,2})(?:[:.](\d\d))?\s*(?:до|to|till|until|alle)\s+(\d{1,2})(?:[:.](\d\d))?/u);
  if (c) { const h = (c[3] - c[1] + ((c[4] || 0) - (c[2] || 0)) / 60 + 24) % 24; return h > 12 ? h - 12 : h; }
  const u = (re, k) => { const x = s.match(re); if (x) s = s.replace(x[0], ' '); return x ? x[1] / k : 0; };
  const part = u(/(\d+(?:\.\d+)?)\s*(?:хв|мин|min)/, 60) + u(/(\d+(?:\.\d+)?)\s*(?:мл|ml|міліл|миллил|millil)/, 1000);   // хвилини, мілілітри
  const m = s.match(/\d+(\.\d+)?/), half = HALF.test(s) ? 0.5 : 0;
  if (m || part) return (m ? +m[0] + half : 0) + part;
  if (/(?<!\p{L})(пів|пол) ?\p{L}+(ої|ьої|ого)(?!\p{L})/u.test(s)) return null;   // «пів восьмої» — котра година, а не скільки
  const w = s.split(/[^\p{L}ʼ]+/u).find(x => Object.hasOwn(WORDNUM, x));   // «шість-сім» — менше, як і для «6–7»
  return w ? WORDNUM[w] + (WORDNUM[w] >= 1 ? half : 0) : has(s, LITRE) ? 1 : null;   // «випив літр»
}

// поля з числом; порядок важливий: «енергія» перевіряємо до «сну», бо «спав» ≠ «енергія», а «вод» — після «сну»
const FIELD = [
  ['stress', ['стрес', 'stress']],
  ['energy', ['енергі', 'энерги', 'energy', 'energia']],
  ['sleep', ['спав', 'спала', 'сон(?!\\p{L})', 'сну', 'проспа', 'поспа', 'спал', 'сна(?!\\p{L})', 'slept', 'sleep', 'dormit', 'sonno']],
  ['water', ['вод', 'випив', 'випила', 'літр', 'water', 'drank', 'drink', 'выпил', 'литр', 'liter', 'litr', 'acqua', 'bevut']],
];
// «не дуже (добре)», «недобре» — це погано, хоч слово «добре» там є
const MEH = ['не дуже', 'не добр', 'недобр', 'not (so |very |that )?(good|great)', 'не очень', 'не хорош', 'нехорош', 'non (molto |tanto |troppo )?(bene|buon)'];
const MOOD_KEY = ['настр', 'mood', 'umore'], WELL_KEY = ['самопоч', 'почува', 'самочув', 'чувству', 'mi sento', 'benessere', 'wellbeing', 'feel'];
// рівні настрою 0–4; спершу «дуже погано» (у ньому є «погано»); «непогано» ≠ «погано», бо корінь шукаємо з початку слова
const MOOD_WORDS = [['чудов', 'супер', 'класн', 'відмінн', 'круто', 'кайф', 'щаслив', 'great', 'amazing', 'awesome', 'excellent', 'отличн', 'прекрасн', 'ottim', 'benissimo', 'fantastic', 'splendid'],
  ['непога', 'добр', 'гарн', 'not bad', 'good', 'fine', 'хорош', 'неплох', 'non male', 'buon', 'bene(?!\\p{L})'], ['норм', 'так собі', 'звичайн', 'нейтрал', 'so-so', 'so so', 'okay', 'ok(?!\\p{L})', 'normal', 'так себе', 'обычн', 'così così'],
  ['пога', 'кепськ', 'паршив', 'bad', 'плох', 'male(?!\\p{L})', 'brutt'], ['дуже пога', 'жах', 'very bad', 'terrible', 'awful', 'очень плох', 'ужас', 'molto male', 'pessim', 'terribil', 'orribil']];
const MOOD_ORDER = [4, 1, 0, 2, 3];
const WELL_WORDS = [['сильн', 'бадьор', 'енергійн', 'full of energy', 'energetic', 'полон сил', 'полна сил', 'бодр', 'pien(o|a) di energi'], ['добр', 'непога', 'good', 'fine', 'хорош', 'неплох', 'bene(?!\\p{L})'],
  ['норм', 'так собі', 'так себе', 'okay', 'ok(?!\\p{L})', 'normal', 'così così'],
  ['болить', 'боліла', 'болів', 'травм', 'нездуж', 'пога', 'втом', 'unwell', 'hurt', 'headache', 'tired', 'болит', 'устал', 'нездоров', 'mal di', 'fa male', 'poco bene', 'stanc'], ['хвор', 'застуд', 'темпер', 'sick', 'ill(?!\\p{L})', 'fever', 'flu', 'болею', 'заболел', 'простуд', 'malat', 'febbre', 'influenz', 'raffreddat']];
const WELL_ORDER = [4, 3, 0, 1, 2];
const SICK = [...WELL_WORDS[4], ...WELL_WORDS[3].slice(0, 4), 'headache', 'болит', 'mal di', 'fa male'];   // хвороба чи біль — самопочуття навіть без слова «самопочуття»
const EMO_WORDS = { 'спокій': ['спок', 'calm', 'relaxed', 'tranquill', 'rilassat'], 'радість': ['радіс', 'радий', 'рада(?!\\p{L})', 'весел', 'happy', 'joy', 'радост', 'рад(?!\\p{L})', 'felic', 'gioia', 'content'], 'вдячність': ['вдяч', 'grateful', 'thankful', 'благодар', 'grat(o|a|itudine)(?!\\p{L})'],
  'натхнення': ['натхн', 'inspired', 'вдохнов', 'ispirat'], 'втома': ['втом', 'tired', 'exhausted', 'устал', 'stanc'], 'тривога': ['тривож', 'тривог', 'хвилю', 'anxious', 'anxiety', 'worried', 'nervous', 'нерву', 'нервах', 'пережива', 'тревож', 'тревог', 'волну', 'ansi', 'preoccupat', 'nervos'],
  'стрес': ['стрес', 'stressed'], 'сум': ['сум(?!к)', 'sad', 'груст', 'trist'], 'злість': ['злий', 'зла(?!\\p{L})', 'злість', 'злюс', 'роздрат', 'бісит', 'angry', 'annoyed', 'злой', 'бесит', 'arrabbiat'],
  'самотність': ['самот', 'lonely', 'одинок', 'solitudin'] };
const ALL = ['всі', 'усі', 'все', 'усе', 'all', 'tutt'], NONE = ['нічого', 'жодн', 'ничего', 'niente', 'none', 'nothing'];

// за назвою задачі / звички: чи згадано її в частині — за початком першого слова від 4 літер («Читання» ← «читав», «почитав»).
// Лише перше: «мама захворіла» — не «Подзвонити мамі»
const named = (name, s) => low(name).split(/[^\p{L}ʼ]+/u).filter(w => w.length >= 4).slice(0, 1).some(w => has(s, ['(?:по|про|за)?' + w.slice(0, Math.max(3, Math.min(4, w.length - 1)))]));

// рівні словами: низький / середній / високий
const LEVEL = [['низьк', 'невелик', 'мало', 'low', 'низк', 'bass'], ['середн', 'medium', 'средн', 'medi(o|a)'], ['висок', 'high', 'alt(o|a)(?!\\p{L})']], LVL = { stress: [2, 5, 8], energy: [2, 3, 4] };
const ZERO = /(?<!\p{L})(без|no|without|senza)(?!\p{L})/u;

// Голосом кажуть без ком: «сон вісім вода два стрес три» → окремі частини перед кожним новим полем.
// Лише коли попереднє поле вже має значення («енергія після сну 4» не ділимо).
const KEYS = [...FIELD, ['mood', MOOD_KEY], ['well', WELL_KEY]], WORDS = [...MOOD_WORDS.flat(), ...WELL_WORDS.flat(), ...LEVEL.flat()];
const fields = parts => parts.flatMap(p => {
  const at = KEYS.flatMap(([k, st]) => [...p.matchAll(new RegExp(rx(st).source, 'gu'))].map(m => [m.index, k])).sort((a, b) => a[0] - b[0]);
  if (!at.length || num(p.slice(0, at[0][0])) != null) return [p];   // «сім годин сну…» — число перед словом
  const out = []; let from = 0, cur = at[0][1];
  for (const [i, k] of at) {
    const seg = p.slice(from, i);
    if (k !== cur && (num(seg) != null || has(seg, WORDS))) { out.push(seg.trim()); from = i; cur = k; }
  }
  return [...out, p.slice(from)];
});

// чи є в тексті самі лише поля дня: кожне довше слово — назва поля, число, рівень чи емоція. Думку (все після слова «думка») не чіпаємо
const FILL = ['сьогодн', 'сегодн', 'today', 'oggi', 'десь', 'приблизно', 'майже', 'загалом', 'дуже', 'очень', 'very', 'molto', 'about', 'around', 'circa', 'трохи', 'годин', 'час(ов|а|ів)?(?!\\p{L})', 'hour', 'хвилин', 'минут', 'minut', 'було', 'була', 'было', 'была', 'were', 'level', 'рівень', 'уровень', 'livello', 'думаю', 'мабуть', 'наверное', 'maybe', 'forse', 'тобто', 'себе', 'собі', 'sento', 'почуваюс'];
const KNOWN = [...FIELD.flatMap(f => f[1]), ...MOOD_KEY, ...WELL_KEY, ...WORDS, ...LITRE, ...GLASS, ...Object.values(EMO_WORDS).flat(), ...Object.keys(WORDNUM), ...MEH, ...FILL];
export const onlyFields = text => {
  const s = low(text), th = s.match(rx(['думка', 'thought', 'мысль', 'pensiero']));
  return (th ? s.slice(0, th.index) : s).split(/[^\p{L}ʼ]+/u).every(w => w.length < 4 || has(w, KNOWN));
};
// у репліці є щось для трекера (число дня чи прохання) — це не просто розмова
export const isFact = (text, ctx) => { const r = parseRules(text, ctx); return isCommand(text) || Object.keys(NUMS).some(k => r[k] != null); };

export function parseRules(text, ctx) {
  const r = { emo: [], tasks: [], habits: [] };
  let s = low(text).replace(/не (?=пога|плох)/g, 'не').replace(/ʼ(?=acqua|ansia|umore|energia)/g, ' ');   // «не погано» = «непогано»
  // думка дня — усе після слів «думка (дня)», без розбору
  const th = s.match(rx(['думка', 'thought', 'мысль', 'pensiero']));
  if (th) { r.thought = text.slice(th.index + th[0].length).replace(/^\s*(дня|of the day|del giorno)?\s*[:—–-]?\s*/i, '').trim() || undefined; s = s.slice(0, th.index); }
  // частини розповіді: «спав сім годин, випив літр, настрій так собі» (кома між цифрами — це «6,5», не межа)
  for (const p of fields(s.split(/(?:(?<!\d)[,.]|[,.](?!\d)|[;!?\n])+|\s(?:і|й|та|а|але|и|но|and(?! (?:a )?half)|but|e(?! mezz)|ma)\s/u).map(x => x.trim()).filter(Boolean))) {
    if (has(p, PLAN) || has(p, YEST)) continue;
    const f = FIELD.find(([, st]) => has(p, st));
    if (f) {
      if (NOT.test(p) || ZERO.test(p)) continue;   // «вода не літр…», «не стресував», «без стресу»
      const l = num(p) == null && LVL[f[0]]?.[LEVEL.findIndex(x => has(p, x))]; if (l) { r[f[0]] = l; continue; }   // «стрес високий»
      if (f[0] === 'stress' && !/\d/.test(p) && !Object.keys(WORDNUM).some(w => has(p, [w]))) { r.emo.push('стрес'); continue; }   // «стрес» без числа — емоція
      let v = num(p);
      if (f[0] === 'water' && !has(p, LITRE)) {
        if (has(p, DRINK) && !has(p, ['вод', 'water'])) continue;
        if (has(p, GLASS)) v = (v ?? 1) * 0.25;
      }
      if (v != null) r[f[0]] = v;
      continue;
    }
    const lv = (W, O) => (has(p, MEH) ? 3 : NOT.test(p.replace(/not bad|non male/, '')) ? undefined : O.find(i => has(p, W[i])));   // «голова не болить» — не скарга
    if (has(p, MOOD_KEY)) r.mood ??= lv(MOOD_WORDS, MOOD_ORDER);
    else if (has(p, WELL_KEY) || has(p, SICK)) r.well ??= lv(WELL_WORDS, WELL_ORDER);
    // задачі й звички: «всі задачі», «звички всі», або за назвою
    const tk = has(p, ['задач', 'справ', 'task', 'дел(а|о)(?!\\p{L})', 'attivit']), hb = has(p, ['звичк', 'habit', 'привыч', 'abitudin']), all = has(p, ALL) && !has(p, NONE);
    if (all && tk) r.tasks.push(...ctx.tasks.map(x => x.id));
    if (all && hb) r.habits.push(...ctx.habits.map(x => x.id));
    if (!all && !NOT.test(p)) {
      ctx.tasks.forEach(x => named(x.text, p) && r.tasks.push(x.id));
      ctx.habits.forEach(x => named(x.n, p) && r.habits.push(x.id));
    }
    // емоції; «не тривожно», «non sono triste» — не рахуємо
    for (const [e, st] of Object.entries(EMO_WORDS)) {
      const m = p.match(rx(st));
      if (m && !/(?:^|\s)(не|not|ні|non|без|no|senza|without)(\s+[^\s]+)?\s*$/.test(p.slice(0, m.index))) r.emo.push(e);
    }
    // настрій без слова «настрій»: «день чудовий» (а не частина про самопочуття)
    if (!has(p, MOOD_KEY) && !has(p, WELL_KEY) && !has(p, SICK) && has(p, ['день', 'day', 'giornat'])) r.mood ??= lv(MOOD_WORDS, MOOD_ORDER);
  }
  return r;
}
