// Плани: задачі з часом і нагадуванням та щорічні дати (дні народження, річниці). Чисті функції без DOM.
//   разовий план — звичайна задача дня (days[дата].tasks) з полями at: 'HH:MM' (о котрій) і rem (за скільки хвилин нагадати; немає — мовчати)
//   щорічна дата — settings.yearly: [{ id, md: 'MM-DD', text, at?, rem? }]; у свій день сама стає задачею, як регулярні
// Ту саму мить нагадування рахує сервер — plan_due у supabase/push.sql: змінюєш тут — зміни й там.
import { isoDate, addDays, weekday, regId } from './calc.js';

export const DAWN = '09:00';
const LATE = 15 * 60000;   // план без часу нагадуємо о 9-й; спізнитися можна на 15 хв
export const REM = [0, 15, 60, 1440, 10080];   // варіанти «за скільки нагадати», хв
export const YEARLY_MAX = 200;   // щоб рядок налаштувань не впирався в межу 100 КБ

// 'MM-DD' у році y; 29 лютого у звичайний рік — 1 березня
export const yearOn = (md, y) => isoDate(new Date(y, md.slice(0, 2) - 1, +md.slice(3)));
export const nextYearly = (md, from) => { const y = +from.slice(0, 4), d = yearOn(md, y); return d >= from ? d : yearOn(md, y + 1); };
// щорічні дати цього дня — у вигляді регулярних задач (для addRegular)
export const yearlyOn = (st, date) => (st.yearly || []).filter(x => yearOn(x.md, +date.slice(0, 4)) === date).map(x => ({ id: x.id, wd: weekday(date), text: x.text, at: x.at }));

export const fireAt = (date, at, rem) => { const [y, m, d] = date.split('-'), [h, i] = (at || DAWN).split(':'); return new Date(+y, m - 1, +d, +h, i - rem); };
// «за годину», а до події лишилось 30 хв: той час уже минув, тож нагадаємо в сам час події
export const fixRem = (date, at, rem, now) => (rem > 0 && fireAt(date, at, rem) <= now && fireAt(date, at, 0) > now ? 0 : rem ?? null);

// задача дня з регулярної чи щорічної; власний rem — людина змінила час саме цього дня, тоді нагадує вона, а не регулярна
const own = (s, id, date) => s.days[date]?.tasks?.find(x => x.id === regId(id, date));
// усі невиконані плани від дня from до to: [{ id, date, text, at, rem, yearly }]
function list(s, from, to) {
  const out = [];
  for (const [date, d] of Object.entries(s.days)) if (date >= from && date <= to)
    for (const x of d.tasks || []) if (!x.done && (x.at || x.rem != null) && (x.rem != null || !d.reg?.some(id => regId(id, date) === x.id))) out.push({ id: x.id, date, text: x.text, at: x.at, rem: x.rem });
  for (const x of s.settings.yearly || []) {
    const date = nextYearly(x.md, from), o = own(s, x.id, date); if (date > to || o?.done || o?.rem != null) continue;
    out.push({ id: x.id, date, text: x.text, at: x.at, rem: x.rem, yearly: true });
  }
  return out;
}
export const upcoming = (s, today) => list(s, today, '9999').sort((a, b) => ((a.date + (a.at || '')) < (b.date + (b.at || '')) ? -1 : 1));
// «Календар» у порядку людини (settings.planOrder — «id@дата»): нове або перенесене на інший день стає на своє місце за датою
const key = x => `${x.id}@${x.date}`;
export function planned(s, today) {
  const l = upcoming(s, today), o = s.settings.planOrder || [], out = o.map(k => l.find(x => key(x) === k)).filter(Boolean);
  for (const x of l) if (!out.includes(x)) {
    const w = x.date + (x.at || ''), i = out.findIndex(y => y.date + (y.at || '') > w); out.splice(i < 0 ? out.length : i, 0, x);
  }
  return out;
}
export function movePlan(s, today, from, to) { const l = planned(s, today).map(key); l.splice(to, 0, l.splice(from, 1)[0]); s.settings.planOrder = l; }
// про що нагадати цієї миті — для таймера відкритого трекера, коли push на пристрої не працює
// і звички з часом (settings.habits[].at) — щодня, поки не відмічені
const habits = (s, date) => s.settings.habits.filter(h => h.at && !s.days[date]?.habits?.[h.id]).map(h => ({ id: 'h-' + h.id, date, text: h.n, e: h.e, at: h.at, rem: 0 }));
// регулярні з часом (settings.regular[].at) — щотижня; видалена з дня — мовчимо
const regular = (s, date) => (s.settings.regular || []).filter(r => { if (!r.at || r.wd !== weekday(date)) return false; const o = own(s, r.id, date); return o ? !o.done && o.rem == null : !s.days[date]?.reg?.includes(r.id); })
  .map(r => ({ id: 'r-' + r.id, date, text: r.text, at: r.at, rem: 0 }));
// settings.quiet — людина не хоче нагадувань (вечірнє вмикається окремо: settings.remind)
export const duePlans = (s, now) => { if (s.settings.quiet) return []; const t = isoDate(now), y = addDays(t, -1);
  return [...list(s, y, addDays(t, 8)), ...[y, t].flatMap(d => [...habits(s, d), ...regular(s, d)])].filter(x => { if (x.rem == null) return false; const f = fireAt(x.date, x.at, x.rem); return f <= now && now - f < LATE; }); };

const setAt = (x, at) => { if (x) { if (at) x.at = at; else delete x.at; } };
export const setHabitAt = (s, id, at) => setAt(s.settings.habits.find(x => x.id === id), at);
export const setRegAt = (s, id, at, today) => { setAt(s.settings.regular.find(x => x.id === id), at);   // і в задачах, які вже стали в дні
  for (const d of Object.keys(s.days)) if (d >= today) { const o = own(s, id, d); if (o && !o.done && o.rem == null) setAt(o, at); } };

// час у рядку задачі дня. from — регулярна чи щорічна, з якої вона взялась: власний rem (0) означає «цього дня нагадує задача, а не вона»
export const taskFrom = (s, id, date) => [...(s.settings.regular || []), ...(s.settings.yearly || [])].find(x => regId(x.id, date) === id);
export function setTaskAt(s, date, id, at, now) {
  const x = s.days[date]?.tasks?.find(y => y.id === id); if (!x) return;
  if (!at) { delete x.at; delete x.rem; return; }
  if (!x.at || taskFrom(s, id, date)) x.rem ??= 0;   // був час без нагадування («Не нагадувати») — так і лишаємо
  x.at = at; if (x.rem != null) x.rem = fixRem(date, at, x.rem, now);
}

// Правка тексту й дня. Задача змінюється лише в цьому дні, ціль — разом зі своїм нагадуванням «🎯 …»
export const setTaskText = (s, date, id, text) => { const x = s.days[date]?.tasks?.find(y => y.id === id); if (x) x.text = text; };
export const setGoalText = (s, k, f, id, text) => {
  const g = s.weeks[k]?.[f]?.find(x => x.id === id); if (!g) return; g.text = text;
  const p = findPlan(s, 'goal-' + id); if (p && !p.done) setTaskText(s, p.date, p.id, '🎯 ' + text);
};
// Регулярна: у сьогоднішньому й майбутніх днях невиконана задача отримує новий текст (якщо її там не правили окремо),
// а з днів, що більше не підходять, зникає. Виконане й минуле — історія, не чіпаємо
export function setReg(s, id, p, today) {
  const r = s.settings.regular.find(x => x.id === id); if (!r) return; const old = r.text; Object.assign(r, p);
  for (const [date, d] of Object.entries(s.days)) { const o = date >= today && own(s, id, date); if (!o || o.done) continue;
    if (weekday(date) !== r.wd) { d.tasks = d.tasks.filter(x => x !== o); d.reg = (d.reg || []).filter(x => x !== id); }
    else if (o.text === old) o.text = r.text; }
}

export function findPlan(s, id) {
  const y = (s.settings.yearly || []).find(x => x.id === id); if (y) return { ...y, date: null, yearly: true };
  for (const [date, d] of Object.entries(s.days)) { const x = d.tasks?.find(t => t.id === id); if (x) return { ...x, date }; }
}
// Прибирає план (мутує s). Щорічне зникає і з майбутніх днів, куди вже стало невиконаною задачею; минулі дні — історія, їх не чіпаємо
export function removePlan(s, id, today) {
  const l = s.settings.yearly || [];
  if (!l.some(x => x.id === id)) { for (const d of Object.values(s.days)) if (d.tasks?.some(x => x.id === id)) d.tasks = d.tasks.filter(x => x.id !== id); return; }
  s.settings.yearly = l.filter(x => x.id !== id);
  for (const [date, d] of Object.entries(s.days)) if (date >= today && d.reg?.includes(id)) { d.tasks = d.tasks.filter(x => x.done || x.id !== regId(id, date)); d.reg = d.reg.filter(x => x !== id); }
}
// Ціль нагадуємо звичайною задачею дня «🎯 …» (id — goal-<id цілі>); виконали чи прибрали ціль — невиконане нагадування зникає
export const goalPlan = (s, g, p, today) => savePlan(s, { id: 'goal-' + g.id, text: '🎯 ' + g.text, rem: 0, ...p }, today);
export const dropGoalPlan = (s, id, today) => { const p = findPlan(s, 'goal-' + id); if (p && !p.done) removePlan(s, 'goal-' + id, today); };
// Новий план або зміна наявного (той самий id). p = { id, text, date, at, rem, yearly }
export function savePlan(s, p, today) {
  const was = findPlan(s, p.id), x = { ...(p.at && { at: p.at }), ...(p.rem != null && { rem: p.rem }) };
  if (!p.yearly && was && was.date === p.date) {   // той самий день — місце в списку й відмітка лишаються
    const { at, rem, ...t } = was; const l = s.days[p.date].tasks; delete t.date; l[l.findIndex(y => y.id === p.id)] = { ...t, text: p.text, ...x }; return;
  }
  if (was) removePlan(s, p.id, today);
  if (p.yearly) (s.settings.yearly ??= []).push({ id: p.id, md: p.date.slice(5), text: p.text, ...x });
  else ((s.days[p.date] ??= { tasks: [] }).tasks ??= []).push({ id: p.id, text: p.text, done: false, ...x });
}
