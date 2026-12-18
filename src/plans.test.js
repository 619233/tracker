// Плани з часом і щорічні дати: коли нагадати, що попереду, збереження, зміни від асистента
import { describe, it, expect, vi } from 'vitest';
vi.mock('./sync.js', () => ({ sb: null }));
import { yearOn, nextYearly, yearlyOn, fireAt, fixRem, duePlans, upcoming, savePlan, removePlan, setTaskAt, setTaskText, setGoalText, setReg, planned, movePlan } from './plans.js';
import { HABIT_ICONS, NEWER_ICONS } from './i18n.js';
import { NEWS, newsFresh, newsSeen, newsSteps } from './news.js';
import { _dict } from './i18n.js';
import { addRegular, regId } from './calc.js';
import { cleanOps, applyOps, opWhen, setWhen, remindable, setRemind, isSkip } from './assist.js';

const S = (days = {}, yearly = []) => ({ days, weeks: {}, settings: { habits: [], regular: [], yearly } });
const at = s => new Date(s);

describe('плани: дати й час', () => {
  it('29 лютого у звичайний рік — 1 березня', () => {
    expect(yearOn('02-29', 2028)).toBe('2028-02-29'); expect(yearOn('02-29', 2027)).toBe('2027-03-01');
  });
  it('наступне настання щорічної дати', () => {
    expect(nextYearly('12-16', '2026-12-16')).toBe('2026-12-16'); expect(nextYearly('12-15', '2026-12-16')).toBe('2027-12-15');
  });
  it('мить нагадування: у час, за годину, за день; без часу — о 9:00', () => {
    expect(fireAt('2027-04-27', '17:00', 60)).toEqual(at('2027-04-27T16:00')); expect(fireAt('2027-04-27', null, 0)).toEqual(at('2027-04-27T09:00'));
    expect(fireAt('2027-01-01', '08:00', 1440)).toEqual(at('2026-12-31T08:00'));
  });
  it('«за годину», коли лишилось 30 хв, — нагадуємо в сам час', () => {
    expect(fixRem('2026-12-16', '17:00', 60, at('2026-12-16T16:30'))).toBe(0); expect(fixRem('2026-12-16', '17:00', 60, at('2026-12-16T12:00'))).toBe(60);
    expect(fixRem('2026-12-16', '17:00', null, at('2026-12-16T16:30'))).toBe(null);
  });
});

describe('плани: що нагадати зараз', () => {
  const day = t => S({ '2026-12-16': { tasks: [{ id: 'a', text: 'Подзвонити', done: false, at: '13:00', rem: 0, ...t }] } });
  const n = (s, t) => duePlans(s, at(t)).map(x => x.text);
  it('рівно в час і ще 15 хв, не раніше й не пізніше', () => {
    expect(n(day(), '2026-12-16T12:59')).toEqual([]); expect(n(day(), '2026-12-16T13:00')).toEqual(['Подзвонити']);
    expect(n(day(), '2026-12-16T13:14')).toEqual(['Подзвонити']); expect(n(day(), '2026-12-16T13:15')).toEqual([]);
  });
  it('виконане й без нагадування — мовчимо', () => {
    expect(n(day({ done: true }), '2026-12-16T13:00')).toEqual([]); expect(n(day({ rem: null }), '2026-12-16T13:00')).toEqual([]);
  });
  it('за тиждень і через північ', () => {
    expect(n(day({ rem: 10080 }), '2026-12-09T13:05')).toEqual(['Подзвонити']); expect(n(day({ at: '23:55' }), '2026-12-17T00:05')).toEqual(['Подзвонити']);
  });
  it('щорічне — щороку, і за день через Новий рік', () => {
    const s = S({}, [{ id: 'y', md: '01-01', text: 'Привітати Олю', rem: 1440 }]);
    expect(n(s, '2026-12-31T09:00')).toEqual(['Привітати Олю']); expect(n(s, '2030-12-31T09:00')).toEqual(['Привітати Олю']); expect(n(s, '2027-01-01T09:00')).toEqual([]);
  });
  it('щорічне вже відмічене як зроблене — мовчимо', () => {
    const s = S({ '2026-12-16': { tasks: [{ id: regId('y', '2026-12-16'), done: true, text: 'П' }] } }, [{ id: 'y', md: '12-16', text: 'П', rem: 0 }]);
    expect(n(s, '2026-12-16T09:00')).toEqual([]);
  });
});

describe('звички: щоденне нагадування', () => {
  const s = (habits, days = {}) => ({ days, weeks: {}, settings: { habits, regular: [], yearly: [] } }), H = [{ id: 'a', e: '📖', n: 'Читання', at: '21:00' }, { id: 'b', e: '🚶', n: 'Рух' }];
  it('щодня в свій час; відмічену й без часу — ні', () => {
    for (const d of ['2026-12-16', '2026-12-17']) expect(duePlans(s(H), at(d + 'T21:03'))).toEqual([{ id: 'h-a', date: d, text: 'Читання', e: '📖', at: '21:00', rem: 0 }]);
    expect(duePlans(s(H), at('2026-12-16T09:00'))).toEqual([]); expect(duePlans(s(H, { '2026-12-16': { habits: { a: true } } }), at('2026-12-16T21:03'))).toEqual([]);
  });
  it('нагадування вимкнено (settings.quiet) — нічого не нагадуємо й не питаємо', () => {
    const n = s(structuredClone(H), { '2026-12-16': { tasks: [{ id: 't', text: 'Звіт', done: false, at: '21:00', rem: 0 }] } }), ops = [{ op: 'add_task', date: '2026-12-16', text: 'Хліб' }];
    expect(duePlans(n, at('2026-12-16T21:03'))).toHaveLength(2); n.settings.quiet = true; expect(duePlans(n, at('2026-12-16T21:03'))).toEqual([]);
    applyOps(n, ops, '2026-12-16', () => 'i'); expect(remindable(n, ops, '2026-12-16')).toEqual([]);
  });
  it('у списку планів звичок немає', () => expect(upcoming(s(H), '2026-12-16')).toEqual([]));
  it('асистент: нова з часом, час наявній, прибрати час, питання про час нової', () => {
    const c = { date: '2026-12-16', now: '2026-12-16T12:00', tasks: [], habits: [{ id: 'a', n: 'Читання' }, { id: 'b', n: 'Рух' }], goals: {}, regular: [], plans: [] }, n = s(structuredClone(H)); let i = 0;
    const ops = cleanOps([{ op: 'add_habit', name: 'вітаміни', emoji: '💊', at: '8:00' }, { op: 'add_habit', name: 'Біг', emoji: '🏃' }, { op: 'habit_time', id: 'b', at: '07:30' }, { op: 'habit_time', id: 'a', at: null }, { op: 'habit_time', id: 'нема', at: '07:30' }, { op: 'habit_time', id: 'a', at: '99:00' }, { op: 'add_habit', name: 'читання', emoji: '📖', at: '22:00' }], c);
    expect(ops).toEqual([{ op: 'add_habit', name: 'Вітаміни', emoji: '💊', at: '08:00' }, { op: 'add_habit', name: 'Біг', emoji: '🏃' }, { op: 'habit_time', id: 'b', at: '07:30' }, { op: 'habit_time', id: 'a', at: null }, { op: 'habit_time', id: 'a', at: '22:00' }]);
    applyOps(n, ops.slice(0, 4), c.date, () => 'n' + ++i); expect(n.settings.habits.map(h => h.at)).toEqual([undefined, '07:30', '08:00', undefined]);
    expect(remindable(n, ops, c.date)).toEqual([{ id: 'n2', text: '🏃 Біг', habit: true, at: '' }]); setRemind(n, { id: 'n2', habit: true, at: '18:00' }, c.date); expect(n.settings.habits[3].at).toBe('18:00');
  });
});

describe('регулярні задачі: нагадування щотижня', () => {
  const R = [{ id: 'r', wd: 2, text: 'Спортзал', at: '18:00' }, { id: 'm', wd: 2, text: 'Мовчки' }], s = (days = {}) => ({ days, weeks: {}, settings: { habits: [], yearly: [], regular: structuredClone(R) } }), T = (...tasks) => ({ '2026-12-16': { reg: ['r'], tasks } });
  const due = (n, t) => duePlans(n, at(t)).map(x => x.id + ' ' + x.at);
  it('у свій день тижня, навіть якщо трекер ще не відкривали', () => { expect(due(s(), '2026-12-16T18:02')).toEqual(['r-r 18:00']); expect(due(s(), '2026-12-17T18:02')).toEqual([]); });
  it('у дні вже є: невиконана — так; виконана чи видалена — ні', () => {
    expect(due(s(T({ id: 'r-2026-12-16', text: 'Спортзал', done: false, at: '18:00' })), '2026-12-16T18:02')).toEqual(['r-r 18:00']);
    expect(due(s(T({ id: 'r-2026-12-16', text: 'Спортзал', done: true, at: '18:00' })), '2026-12-16T18:02')).toEqual([]); expect(due(s(T()), '2026-12-16T18:02')).toEqual([]);
  });
  it('сьогодні інший час — нагадуємо лише о новому', () => { const n = s(T({ id: 'r-2026-12-16', text: 'Спортзал', done: false, at: '19:00', rem: 0 })); expect(due(n, '2026-12-16T18:02')).toEqual([]); expect(due(n, '2026-12-16T19:02')).toEqual(['r-2026-12-16 19:00']); });
  it('щорічна з іншим часом цього року — теж лише раз', () => { const n = s({ '2026-12-16': { reg: ['y'], tasks: [{ id: 'y-2026-12-16', text: 'Оля', done: false, at: '12:00', rem: 0 }] } }); n.settings.yearly = [{ id: 'y', md: '12-16', text: 'Оля', at: '12:00', rem: 0 }]; expect(due(n, '2026-12-16T12:02')).toEqual(['y-2026-12-16 12:00']); });
  it('асистент: час новій і наявній, перенесена не губить нагадування', () => {
    const n = s(T({ id: 'r-2026-12-16', text: 'Спортзал', done: false, at: '18:00' })); let i = 0;
    const ops = cleanOps([{ op: 'add_regular', wd: 3, text: 'Англійська', at: '19:00' }, { op: 'add_regular', wd: 4, text: 'Басейн' }, { op: 'regular_time', id: 'm', at: '7:00' }, { op: 'regular_time', id: 'нема', at: '07:00' }], { date: '2026-12-16', now: '2026-12-16T12:00', tasks: [], habits: [], goals: {}, plans: [], regular: R });
    expect(ops).toEqual([{ op: 'add_regular', wd: 3, text: 'Англійська', at: '19:00' }, { op: 'add_regular', wd: 4, text: 'Басейн' }, { op: 'regular_time', id: 'm', at: '07:00' }]);
    applyOps(n, ops, '2026-12-16', () => 'n' + ++i); expect(n.settings.regular.map(r => r.at)).toEqual(['18:00', '07:00', '19:00', undefined]);
    expect(remindable(n, ops, '2026-12-16')).toEqual([{ id: 'n2', text: 'Басейн', regular: true, at: '' }]); setRemind(n, { id: 'n2', regular: true, at: '08:00' }, '2026-12-16'); expect(n.settings.regular[3].at).toBe('08:00');
    applyOps(n, [{ op: 'move_task', id: 'r-2026-12-16', date: '2026-12-17' }], '2026-12-16', () => 'x'); expect(due(n, '2026-12-17T18:02')).toEqual(['r-2026-12-16 18:00']);
  });
  it('новий час видно й у вже доданій сьогоднішній задачі', () => { const n = s(T({ id: 'r-2026-12-16', text: 'Спортзал', done: false, at: '18:00' })); applyOps(n, [{ op: 'regular_time', id: 'r', at: '20:00' }], '2026-12-16', () => 'x'); expect(n.days['2026-12-16'].tasks[0].at).toBe('20:00'); });
});

describe('асистент: «хочу / не хочу»', () => {
  const c = { date: '2026-12-16', tasks: [], habits: [{ id: 'a', n: 'Читання' }, { id: 'b', n: 'Рух' }], goals: { week: [{ id: 'g', text: 'Резюме' }] }, regular: [], plans: [] };
  it('вимкнути й увімкнути нагадування, вечірнє — окремо', () => {
    const n = S(); const run = l => applyOps(n, cleanOps(l, c), c.date, () => 'x');
    run([{ op: 'reminders', on: false }, { op: 'evening', on: false }]); expect(n.settings).toMatchObject({ quiet: true, remind: false });
    run([{ op: 'reminders', on: true }, { op: 'evening', at: '22:30' }]); expect(n.settings).toMatchObject({ quiet: false, remind: true, remindAt: '22:30' });
    expect(cleanOps([{ op: 'reminders' }, { op: 'reminders', on: 'ні' }, { op: 'evening', at: '77:00' }], c)).toEqual([]);
  });
  it('прибрати ціль, перейменувати звичку', () => {
    const n = S(); n.weeks['2026-12-14'] = { goals: [{ id: 'g', text: 'Резюме', done: false }] }; n.settings.habits = [{ id: 'a', e: '📖', n: 'Читання' }, { id: 'b', e: '🚶', n: 'Рух' }];
    const ops = cleanOps([{ op: 'del_goal', scope: 'week', id: 'g' }, { op: 'del_goal', scope: 'year', id: 'g' }, { op: 'rename_habit', id: 'a', name: 'книга' }, { op: 'rename_habit', id: 'a', name: 'рух' }, { op: 'rename_habit', id: 'b', name: ' ' }], c);
    expect(ops).toEqual([{ op: 'del_goal', scope: 'week', id: 'g' }, { op: 'rename_habit', id: 'a', name: 'Книга' }]); applyOps(n, ops, c.date, () => 'x');
    expect(n.weeks['2026-12-14'].goals).toEqual([]); expect(n.settings.habits[0]).toEqual({ id: 'a', e: '📖', n: 'Книга' });
  });
});

describe('плани: список і збереження', () => {
  const T = '2026-12-16';
  it('попереду: за датою й часом; без минулих, виконаних і звичайних задач', () => {
    const s = S({ '2026-12-15': { tasks: [{ id: '0', text: 'було', at: '10:00' }] }, '2026-12-20': { tasks: [{ id: '2', text: 'Б', at: '18:00' }, { id: '1', text: 'А', at: '09:30' }, { id: '3', text: 'хліб' }, { id: '4', text: 'г', at: '10:00', done: true }] } },
      [{ id: 'y', md: '12-18', text: 'Оля' }]);
    expect(upcoming(s, T).map(x => [x.date, x.text, !!x.yearly])).toEqual([['2026-12-18', 'Оля', true], ['2026-12-20', 'А', false], ['2026-12-20', 'Б', false]]);
  });
  it('нове, правка дати, з разового — у щорічне, видалення', () => {
    const s = S();
    savePlan(s, { id: 'p', text: 'Ресторан', date: '2027-04-27', at: '17:00', rem: 60 }, T);
    expect(s.days['2027-04-27'].tasks).toEqual([{ id: 'p', text: 'Ресторан', done: false, at: '17:00', rem: 60 }]);
    savePlan(s, { id: 'p', text: 'Ресторан', date: '2027-04-28', at: null, rem: 0 }, T);
    expect(s.days['2027-04-27'].tasks).toEqual([]); expect(s.days['2027-04-28'].tasks).toEqual([{ id: 'p', text: 'Ресторан', done: false, rem: 0 }]);
    savePlan(s, { id: 'p', text: 'Річниця', date: '2027-04-28', at: null, rem: 0, yearly: true }, T);
    expect(s.days['2027-04-28'].tasks).toEqual([]); expect(s.settings.yearly).toEqual([{ id: 'p', md: '04-28', text: 'Річниця', rem: 0 }]);
    removePlan(s, 'p', T); expect(s.settings.yearly).toEqual([]);
  });
  it('щорічне стає задачею дня один раз; після видалення невиконане зникає і з дня, а минуле лишається', () => {
    const s = S({}, [{ id: 'y', md: '12-16', text: 'Оля', at: '10:00' }]);
    for (const d of ['2025-12-16', T]) { const x = { tasks: [] }; addRegular(x, yearlyOn(s.settings, d), new Date(d + 'T12:00').getDay() === 0 ? 6 : new Date(d + 'T12:00').getDay() - 1, d); s.days[d] = x; }
    expect(s.days[T].tasks).toEqual([{ id: regId('y', T), text: 'Оля', done: false, at: '10:00' }]);
    removePlan(s, 'y', T); expect(s.days[T].tasks).toEqual([]); expect(s.days[T].reg).toEqual([]); expect(s.days['2025-12-16'].tasks).toHaveLength(1);
  });
});

describe('асистент: плани', () => {
  const ctx = { date: '2026-12-16', now: '2026-12-16T12:00', tasks: [], habits: [], goals: {}, regular: [], plans: [{ id: 'p', date: '2026-12-20', at: '18:00', text: 'Кіно' }, { id: 'y', date: '2027-05-05', text: 'Оля', yearly: true }] };
  const one = o => cleanOps([o], ctx)[0];
  it('дата, час і нагадування', () => {
    expect(one({ op: 'add_task', date: '2027-04-27', text: 'ресторан', at: '17:00', rem: 60 })).toEqual({ op: 'add_task', date: '2027-04-27', text: 'Ресторан', done: false, at: '17:00', rem: 60 });
    expect(one({ op: 'add_task', date: '2026-12-16', text: 'А', at: '9:30' })).toMatchObject({ at: '09:30' });
  });
  it('записане наперед нагадуємо завжди, якщо не просили інакше; звичайна задача на сьогодні — без нагадування', () => {
    expect(one({ op: 'add_task', date: '2026-12-18', text: 'Одяг' }).rem).toBe(0);
    expect(one({ op: 'add_task', date: '2026-12-18', text: 'Одяг', rem: false })).not.toHaveProperty('rem');
    expect(one({ op: 'add_task', date: '2026-12-16', text: 'Хліб' })).toEqual({ op: 'add_task', date: '2026-12-16', text: 'Хліб', done: false });
  });
  it('нісенітниця від ШІ: час і «за скільки» поза межами', () => {
    const o = one({ op: 'add_task', date: '2026-12-18', text: 'А', at: '25:00', rem: 99999 }); expect(o).not.toHaveProperty('at'); expect(o.rem).toBe(0);
  });
  it('минула дата без року — це наступний рік', () => expect(one({ op: 'add_task', date: '2026-04-27', text: 'Річниця', at: '17:00' }).date).toBe('2027-04-27'));
  it('щорічне: справжня дата, без повторів', () => {
    expect(one({ op: 'add_yearly', md: '05-06', text: 'привітати Іру' })).toEqual({ op: 'add_yearly', md: '05-06', text: 'Привітати Іру', rem: 0 });
    for (const md of ['02-30', '13-01', '5-5', null]) expect(cleanOps([{ op: 'add_yearly', md, text: 'x' }], ctx)).toEqual([]);
    expect(cleanOps([{ op: 'add_yearly', md: '05-05', text: 'оля' }], ctx)).toEqual([]);
  });
  it('змінити й прибрати — лише наявне', () => {
    expect(one({ op: 'edit_plan', id: 'p', at: '19:00' })).toEqual({ op: 'edit_plan', id: 'p', at: '19:00' });
    expect(cleanOps([{ op: 'edit_plan', id: 'p' }, { op: 'edit_plan', id: 'нема', at: '10:00' }, { op: 'del_plan', id: 'нема' }], ctx)).toEqual([]);
    expect(one({ op: 'del_plan', id: 'y' })).toEqual({ op: 'del_plan', id: 'y' });
  });
  it('застосування: додати, змінити час, прибрати', () => {
    let i = 0; const n = S({ '2026-12-20': { tasks: [{ id: 'p', text: 'Кіно', done: false, at: '18:00', rem: 60 }] } }, [{ id: 'y', md: '05-05', text: 'Оля', rem: 0 }]);
    applyOps(n, cleanOps([{ op: 'add_task', date: '2027-04-27', text: 'Ресторан', at: '17:00', rem: 60 }, { op: 'add_yearly', md: '05-06', text: 'Іра' }, { op: 'edit_plan', id: 'p', at: '19:00' }, { op: 'del_plan', id: 'y' }], ctx), ctx.date, () => 'new' + ++i);
    expect(n.days['2027-04-27'].tasks).toEqual([{ id: 'new1', text: 'Ресторан', done: false, at: '17:00', rem: 60 }]);
    expect(n.days['2026-12-20'].tasks).toEqual([{ id: 'p', text: 'Кіно', done: false, at: '19:00', rem: 60 }]);
    expect(n.settings.yearly).toEqual([{ id: 'new2', md: '05-06', text: 'Іра', rem: 0 }]);
  });
  it('про що спитати після запису: задачі й цілі без названого часу', () => {
    const n = S(); let i = 0; const ops = cleanOps([{ op: 'add_task', date: ctx.date, text: 'Звіт' }, { op: 'add_task', date: ctx.date, text: 'Дзвінок', at: '15:00' }, { op: 'add_task', date: ctx.date, text: 'Вже', done: true },
      { op: 'add_task', date: '2026-12-18', text: 'Одяг' }, { op: 'add_goal', scope: 'year', text: 'Італійська' }, { op: 'add_task', date: '2026-12-18', text: 'Тихо', rem: false }], ctx);
    applyOps(n, ops, ctx.date, () => 'i' + ++i);
    expect(remindable(n, ops, ctx.date)).toEqual([{ id: 'i1', text: 'Звіт', date: '2026-12-16', at: '' }, { id: 'i4', text: 'Одяг', date: '2026-12-18', at: '09:00' }, { id: 'i5', text: 'Італійська', goal: true, date: '2026-12-16', at: '' }, { id: 'i6', text: 'Тихо', date: '2026-12-18', at: '' }]);
    setRemind(n, { id: 'i1', text: 'Звіт', date: '2026-12-16', at: '15:30' }, ctx.date); expect(n.days['2026-12-16'].tasks[0]).toEqual({ id: 'i1', text: 'Звіт', done: false, at: '15:30', rem: 0 });
    setRemind(n, { id: 'i4', text: 'Одяг', date: '2026-12-18', at: '' }, ctx.date); expect(n.days['2026-12-18'].tasks[0]).toEqual({ id: 'i4', text: 'Одяг', done: false });
    setRemind(n, { id: 'i5', text: 'Італійська', goal: true, date: '2027-01-10', at: '10:00' }, ctx.date); expect(n.days['2027-01-10'].tasks).toEqual([{ id: 'goal-i5', text: '🎯 Італійська', done: false, at: '10:00', rem: 0 }]);
    applyOps(n, [{ op: 'done_goal', scope: 'year', id: 'i5' }], ctx.date, () => 'x'); expect(n.days['2027-01-10'].tasks).toEqual([]);   // ціль виконано — більше не нагадуємо
  });
  it('ціль із нагадуванням: нова й наявна', () => {
    const n = S(); n.weeks['2026-12-14'] = { goals: [{ id: 'g', text: 'Резюме', done: false }] }; let i = 0;
    const ops = cleanOps([{ op: 'add_goal', scope: 'month', text: 'біг', date: '2026-12-20', at: '8:00' }, { op: 'remind_goal', scope: 'week', id: 'g', date: '2026-12-18' }, { op: 'remind_goal', scope: 'week', id: 'нема', date: '2026-12-18' }], { ...ctx, goals: { week: [{ id: 'g', text: 'Резюме' }] } });
    expect(ops).toEqual([{ op: 'add_goal', scope: 'month', text: 'Біг', date: '2026-12-20', at: '08:00', rem: 0 }, { op: 'remind_goal', scope: 'week', id: 'g', date: '2026-12-18', rem: 0 }]);
    applyOps(n, ops, ctx.date, () => 'n' + ++i); expect(remindable(n, ops, ctx.date)).toEqual([]);
    expect(n.days['2026-12-20'].tasks[0]).toMatchObject({ id: 'goal-n1', at: '08:00', rem: 0 }); expect(n.days['2026-12-18'].tasks[0]).toEqual({ id: 'goal-g', text: '🎯 Резюме', done: false, rem: 0 });
  });
  it.each(['не треба', 'ні, не треба', 'ні', 'не нужно', 'no thanks', 'non serve'])('«%s» — це відмова', x => expect(isSkip(x)).toBe(true));
  it('те саме вже є — не дублюємо, а доповнюємо часом', () => {
    const n = S({ '2026-12-18': { tasks: [{ id: 'a', text: 'Одяг', done: false }] } });
    applyOps(n, [{ op: 'add_task', date: '2026-12-18', text: 'Одяг', done: false, at: '10:00', rem: 0 }], ctx.date, () => 'new');
    expect(n.days['2026-12-18'].tasks).toEqual([{ id: 'a', text: 'Одяг', done: false, at: '10:00', rem: 0 }]);
  });
});

describe('час у рядку задачі', () => {
  const D = '2026-12-16', now = at(D + 'T12:00'), one = (t, set = {}) => { const s = S({ [D]: { tasks: [{ id: 'a', text: 'Звіт', done: false, ...t }] } }); Object.assign(s.settings, set); return s; };
  const go = (s, v, id = 'a') => { setTaskAt(s, D, id, v, now); const { at, rem } = s.days[D].tasks[0]; return [at, rem]; };
  it('новий час — нагадаємо в цей час; прибрали — мовчимо', () => { const s = one(); expect(go(s, '18:00')).toEqual(['18:00', 0]); expect(duePlans(s, at(D + 'T18:00')).length).toBe(1); expect(go(s, '')).toEqual([undefined, undefined]); });
  it('«за годину» і «не нагадувати» лишаються', () => { expect(go(one({ at: '17:00', rem: 60 }), '19:00')).toEqual(['19:00', 60]); expect(go(one({ at: '17:00' }), '19:00')).toEqual(['19:00', undefined]); expect(go(one({ at: '17:00', rem: 60 }), '12:30')).toEqual(['12:30', 0]); });
  it('регулярна: новий час лише цього дня, нагадування одне', () => {
    const id = regId('r', D), s = one({ id, at: '18:00' }, { regular: [{ id: 'r', wd: 2, text: 'Звіт', at: '18:00' }] }); s.days[D].reg = ['r'];
    expect(go(s, '20:00', id)).toEqual(['20:00', 0]); expect(duePlans(s, at(D + 'T18:00')).length).toBe(0); expect(duePlans(s, at(D + 'T20:00')).length).toBe(1);
  });
});

it('«Що нового»: тексти є для кожного кроку', () => {
  for (const k of newsSteps().flatMap(x => x[2])) expect(_dict.D[k] && _dict.D[k + 't']).toBeTruthy();
});
it('порядок у календарі: як поставила людина; нове й перенесене — за датою; нагадування не чіпаємо', () => {
  const T = '2026-12-18', s = { settings: { regular: [], habits: [], yearly: [{ id: 'y', md: '12-25', text: 'Y', rem: 0 }] }, weeks: {}, days: Object.fromEntries([['a', '2026-12-20'], ['b', '2026-12-22'], ['c', '2026-12-28']].map(([id, d]) => [d, { tasks: [{ id, text: id, done: false, at: '10:00', rem: 0 }] }])) };
  const L = () => planned(s, T).map(x => x.id).join('');
  expect(L()).toBe('abyc'); movePlan(s, T, 3, 0); expect(L()).toBe('caby'); movePlan(s, T, 1, 3); expect(L()).toBe('cbya');
  savePlan(s, { id: 'n', text: 'n', date: '2026-12-19', at: '09:00', rem: 0 }, T); expect(L()).toBe('ncbya');
  savePlan(s, { id: 'b', text: 'b2', date: '2026-12-22', at: '12:00', rem: 0 }, T); expect(L()).toBe('ncbya');   // лише текст і час — місце те саме
  removePlan(s, 'c', T); savePlan(s, { id: 'b', text: 'b', date: '2027-01-05', at: null, rem: 0 }, T); expect(L()).toBe('nyab');
  expect(upcoming(s, T).map(x => x.id).join('')).toBe('nayb');
});
it('правка: задача — лише цей день, ціль — разом із нагадуванням', () => {
  const s = { settings: { regular: [], yearly: [] }, days: { '2026-12-18': { tasks: [{ id: 'a', text: 'Одяк', done: true, at: '10:00', rem: 0 }, { id: 'goal-g', text: '🎯 Рзюме', done: false, rem: 0 }] } }, weeks: { W: { goals: [{ id: 'g', text: 'Рзюме', done: false }] } } };
  setTaskText(s, '2026-12-18', 'a', 'Одяг'); setTaskText(s, '2026-12-18', 'нема', 'x'); setGoalText(s, 'W', 'goals', 'g', 'Резюме'); setGoalText(s, 'W', 'mgoals', 'g', 'x');
  expect(s.days['2026-12-18'].tasks).toEqual([{ id: 'a', text: 'Одяг', done: true, at: '10:00', rem: 0 }, { id: 'goal-g', text: '🎯 Резюме', done: false, rem: 0 }]); expect(s.weeks.W.goals[0].text).toBe('Резюме');
});
it('правка регулярної: текст і день доходять до невиконаних задач від сьогодні, минуле й виконане не чіпаємо', () => {
  const day = (d, x) => [d, { tasks: [{ id: 'інша', text: 'Інша' }, { id: 'r-' + d, text: 'Зал', done: false, ...x }], reg: ['r'] }];
  const mk = () => ({ settings: { regular: [{ id: 'r', wd: 0, text: 'Зал' }], yearly: [] }, days: Object.fromEntries([day('2026-12-07'), day('2026-12-14'), day('2026-12-21', { done: true }), day('2026-12-28'), day('2027-01-04', { text: 'Зал о 7' })]) });
  const T = (s, d) => s.days[d].tasks[1]?.text, t0 = '2026-12-14';   // усі — понеділки
  let s = mk(); setReg(s, 'r', { text: 'Басейн' }, t0); expect(s.settings.regular[0]).toEqual({ id: 'r', wd: 0, text: 'Басейн' });
  expect(Object.keys(s.days).map(d => T(s, d))).toEqual(['Зал', 'Басейн', 'Зал', 'Басейн', 'Зал о 7']);
  s = mk(); setReg(s, 'r', { wd: 2 }, t0); expect(Object.keys(s.days).map(d => T(s, d))).toEqual(['Зал', undefined, 'Зал', undefined, undefined]);
  expect(s.days[t0].reg).toEqual([]); expect(s.days['2026-12-21'].reg).toEqual(['r']); expect(s.days[t0].tasks[0].id).toBe('інша');
  const d = s.days['2026-12-16'] = { tasks: [] }; expect(addRegular(d, s.settings.regular, 2, '2026-12-16')).toBe(true); expect(d.tasks[0].text).toBe('Зал');
});
it('каталог іконок: 100 готових без повторів, новіші — лише з каталогу', () => {
  expect(HABIT_ICONS.length).toBe(100); expect(new Set(HABIT_ICONS).size).toBe(100); expect(NEWER_ICONS.every(e => HABIT_ICONS.includes(e))).toBe(true);
});
it('«Що нового»: давно не заходили — не більше 5 кроків, давніші одним списком', () => {
  const all = Array.from({ length: 30 }, (_, i) => ({ v: `2026-${String(12 - Math.floor(i / 28)).padStart(2, '0')}-${String(28 - i % 28).padStart(2, '0')}`, tabs: { [['set', 'today', 'week'][i % 3]]: ['.q' + i, 'k' + i] } }));
  const l = newsSteps('', all); expect(l.map(x => x[0])).toEqual(['today', 'week', 'set', 'set', 'set']);
  expect(l.slice(0, 4).map(x => x[2]).sort()).toEqual(['k0', 'k1', 'k2', 'k3']); expect(l[4][1]).toEqual([]); expect(l[4][2].length).toBe(26); expect(l[4][2][0]).toBe('k4');
  expect(newsSteps('', all.slice(0, 5)).length).toBe(5); expect(newsSteps('', all.slice(0, 5)).every(x => typeof x[2] === 'string')).toBe(true);
});
it('«Що нового»: кожне пропущене оновлення — окремий крок, побачені — ні', () => {
  const all = [{ v: '2026-12-25', tabs: { week: ['.b', 'w2'], year: ['.y', 'y2'] } }, { v: '2026-12-17', tabs: { today: ['.a', 't1'], week: ['.c', 'w1'] } }];
  expect(newsSteps(undefined, all)).toEqual([['today', ['.a', 'header.top'], 't1'], ['week', ['.b', 'header.top'], 'w2'], ['week', ['.c', 'header.top'], 'w1'], ['year', ['.y', 'header.top'], 'y2']]);
  expect(newsSteps('2026-12-17', all).map(x => [x[0], x[2]])).toEqual([['week', 'w2'], ['year', 'y2']]);
  expect(newsSteps('2026-12-25', all)).toEqual([]); expect(newsSteps('2027-01-01', all)).toEqual([]);   // новіша версія на іншому пристрої
  const d = Date.parse(NEWS[0].v.slice(0, 10)); expect(newsFresh(d + 13 * 864e5)).toBe(true); expect(newsFresh(d + 15 * 864e5)).toBe(false);
  expect(newsSeen('')).toBe(NEWS[0].v); expect(newsSeen('2099-01-01')).toBe('2099-01-01');
});

describe('картка асистента: дата й час до «Так»', () => {
  const D = '2026-12-16', now = at(D + 'T12:00'), T = '2026-12-18', set = (o, p, s = S()) => setWhen(o, p, s, D, now);
  it('задача: новий час і дата; «за годину» лишається', () => {
    expect(set({ op: 'add_task', date: D, text: 'Звіт' }, { at: '18:00' })).toMatchObject({ at: '18:00', rem: 0 });
    expect(set({ op: 'add_task', date: T, text: 'Лікар', at: '13:00', rem: 60 }, { at: '15:00' })).toMatchObject({ date: T, at: '15:00', rem: 60 });
    expect(set({ op: 'add_task', date: T, text: 'Лікар', at: '15:00', rem: 60 }, { date: D })).toMatchObject({ date: D, at: '15:00', rem: 60 });
    expect(set({ op: 'add_task', date: T, text: 'Лікар', at: '13:00', rem: 60 }, { date: D, at: '12:30' }).rem).toBe(0);
    expect('rem' in set({ op: 'add_task', date: D, text: 'Звіт', at: '18:00', rem: 0 }, { at: '' })).toBe(false);
    expect('rem' in set({ op: 'add_task', date: T, text: 'Без нагадування', at: '18:00' }, { at: '19:00' })).toBe(false);
  });
  it('щорічне, звичка, вечірнє; видалення змінити нема чого', () => {
    expect(set({ op: 'add_yearly', md: '05-05', text: 'Оля', rem: 0 }, { date: '2026-05-06' }).md).toBe('05-06');
    expect(set({ op: 'add_habit', name: 'Йога', emoji: '🧘' }, { at: '08:00' }).at).toBe('08:00');
    expect(set({ op: 'add_regular', wd: 3, text: 'Спортзал', at: '18:00' }, { wd: 1 })).toEqual({ op: 'add_regular', wd: 1, text: 'Спортзал', at: '18:00' });
    expect(opWhen({ op: 'evening', on: true }, { settings: { remindAt: '21:00' } }, D)).toEqual({ at: '21:00' }); expect(opWhen({ op: 'del_task', id: 'a' }, S(), D)).toBe(null);
  });
  it('наявна подія: змінене в картці — те, що запишеться', () => {
    const s = S({ [T]: { tasks: [{ id: 'a', text: 'Ресторан', done: false, at: '17:00', rem: 60 }] } }), o = { op: 'edit_plan', id: 'a', at: '18:00' };
    expect(opWhen(o, s, D)).toMatchObject({ date: T, at: '18:00' });
    applyOps(s, [set(set(o, { at: '19:30' }, s), { date: '2026-12-19' }, s)], D, () => 'n'); expect(s.days[T].tasks.length).toBe(0); expect(s.days['2026-12-19'].tasks[0]).toMatchObject({ at: '19:30', rem: 60 });
    applyOps(s, [set({ op: 'edit_plan', id: 'a', text: 'Ресторан' }, { at: '' }, s)], D, () => 'n'); expect(s.days['2026-12-19'].tasks[0]).toMatchObject({ rem: 0 }); expect(s.days['2026-12-19'].tasks[0].at).toBeUndefined();
  });
});
