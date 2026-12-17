// Плани: задачі з часом і нагадуванням та щорічні дати (дні народження, річниці). Чисті функції без DOM.
//   разовий план — звичайна задача дня (days[дата].tasks) з полями at: 'HH:MM' (о котрій) і rem (за скільки хвилин нагадати; немає — мовчати)
//   щорічна дата — settings.yearly: [{ id, md: 'MM-DD', text, at?, rem? }]; у свій день сама стає задачею, як регулярні
// Ту саму мить нагадування рахує сервер — plan_due у supabase/push.sql: змінюєш тут — зміни й там.
import { isoDate, addDays, weekday, regId } from './calc.js';

const DAWN = '09:00', LATE = 15 * 60000;   // план без часу нагадуємо о 9-й; спізнитися можна на 15 хв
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

// усі невиконані плани від дня from до to: [{ id, date, text, at, rem, yearly }]
function list(s, from, to) {
  const out = [];
  for (const [date, d] of Object.entries(s.days)) if (date >= from && date <= to)
    for (const x of d.tasks || []) if (!x.done && (x.at || x.rem != null) && !d.reg?.some(id => regId(id, date) === x.id)) out.push({ id: x.id, date, text: x.text, at: x.at, rem: x.rem });
  for (const x of s.settings.yearly || []) {
    const date = nextYearly(x.md, from); if (date > to || s.days[date]?.tasks?.some(y => y.id === regId(x.id, date) && y.done)) continue;
    out.push({ id: x.id, date, text: x.text, at: x.at, rem: x.rem, yearly: true });
  }
  return out;
}
export const upcoming = (s, today) => list(s, today, '9999').sort((a, b) => ((a.date + (a.at || '')) < (b.date + (b.at || '')) ? -1 : 1));
// про що нагадати цієї миті — для таймера відкритого трекера, коли push на пристрої не працює
export const duePlans = (s, now) => { const t = isoDate(now);
  return list(s, addDays(t, -1), addDays(t, 8)).filter(x => { if (x.rem == null) return false; const f = fireAt(x.date, x.at, x.rem); return f <= now && now - f < LATE; }); };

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
