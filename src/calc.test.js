import { describe, it, expect } from 'vitest';
import { dayPct, level, isoDate, addDays, mondayOf, weekDates, weekday, move } from './calc.js';

describe('dayPct', () => {
  it('половина задач', () => expect(dayPct({ tasks: [{ done: true }, { done: false }] })).toBe(0.5));
  it('задачі + звички', () => expect(dayPct({ tasks: [{ done: true }, { done: false }], habits: [true, false] })).toBe(0.5));
  it('порожній або відсутній день — 0', () => {
    expect(dayPct({ tasks: [] })).toBe(0);
    expect(dayPct(undefined)).toBe(0);
  });
  it('усе виконано — 1', () => expect(dayPct({ tasks: [{ done: true }] })).toBe(1));
});

describe('level', () => {
  it('пороги', () => {
    expect(level(1)).toBe('var(--high)');
    expect(level(0.8)).toBe('var(--mid)');
    expect(level(0.5)).toBe('var(--low)');
  });
});

describe('дати', () => {
  it('isoDate за місцевим часом', () => expect(isoDate(new Date(2026, 11, 3))).toBe('2026-12-03'));
  it('addDays через межу місяця і року', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('понеділок тижня', () => {
    expect(mondayOf('2026-12-13')).toBe('2026-12-07'); // неділя → попередній понеділок
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
  });
  it('7 дат тижня й день тижня', () => {
    const w = weekDates('2026-12-16');
    expect(w[0]).toBe('2026-12-14');
    expect(w[6]).toBe('2026-12-20');
    expect(weekday('2026-12-20')).toBe(6);
  });
  it('перехід на літній час не ламає дати', () => expect(addDays('2027-03-27', 2)).toBe('2027-03-29'));
});

describe('move', () => {
  it('переставляє', () => expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']));
  it('за межами — без змін', () => expect(move(['a', 'b'], 0, 5)).toEqual(['a', 'b']));
});

// ── Етап 2: дані тижня 14.12 з Google Таблиці (лист calc і «Налаштування»: норма сну 6 год, вода 2 л) ──
import { weekPct, avg, normPct, sleepLevel, stressLevel, addEmo, fullDay, weekSummary } from './calc.js';

const plan = [9, 8, 4, 3, 4, 3, 6], done = [7, 6, 3, 1, 3, 2, 5];
const sheetWeek = plan.map((p, i) => ({ tasks: Array.from({ length: p }, (_, k) => ({ done: k < done[i] })) }));
const H2 = [{ id: 'a' }, { id: 'b' }], H3 = [...H2, { id: 'c' }];
const sleep = [8, 7.5, 8, 7, 8, 8, 8], water = [2, 1.5, 2, 1.5, 2, 1.5, 1.5];   // середні як у таблиці: 7,79 год і 1,71 л

describe('тиждень як у таблиці', () => {
  it('тиждень 14.12 → 73% (27 з 37)', () => expect(Math.round(weekPct(sheetWeek) * 100)).toBe(73));
  it('сон 7,8 год при нормі 6 → 100%', () => {
    expect(avg(sleep).toFixed(1)).toBe('7.8');
    expect(normPct(avg(sleep), 6)).toBe(1);
  });
  it('вода 1,7 л при цілі 2 л → 86%', () => {
    expect(avg(water).toFixed(1)).toBe('1.7');
    expect(Math.round(normPct(avg(water), 2) * 100)).toBe(86);
  });
  it('середнє пропускає незаповнені дні', () => {
    expect(avg([8, null, undefined, 6])).toBe(7);
    expect(avg([null])).toBe(null);
    expect(normPct(null, 8)).toBe(null);
  });
  it('звички входять у відсоток тижня', () => expect(weekPct([{ tasks: [{ done: true }], habits: [false, true, true] }])).toBe(0.75));
});

describe('стан', () => {
  it('сон: норма і пересип', () => {
    expect(sleepLevel(8)).toBe('var(--high)'); expect(sleepLevel(9.5)).toBe('var(--high)');
    expect(sleepLevel(10)).toBe('var(--mid)'); expect(sleepLevel(11)).toBe('var(--low)'); expect(sleepLevel(5)).toBe('var(--low)');
  });
  it('стрес', () => { expect(stressLevel(5)).toBe('var(--high)'); expect(stressLevel(7)).toBe('var(--mid)'); expect(stressLevel(9)).toBe('var(--low)'); });
  it('емоції: протилежні не разом', () => {
    expect(addEmo(['спокій', 'вдячність'], 'стрес')).toEqual(['вдячність', 'стрес']);
    expect(addEmo(['втома'], 'сум')).toEqual(['втома', 'сум']);
  });
});

describe('звички й підсумок', () => {
  it('fullDay: старий день без звичок читається без втрат', () => {
    const d = fullDay({ tasks: [{ done: true }] }, H3);
    expect(d.tasks.length).toBe(1); expect(d.habits).toEqual([false, false, false]);
    expect(dayPct(d)).toBe(0.25);
    expect(fullDay(undefined, H2)).toEqual({ tasks: [], habits: [false, false] });
  });
  it('найкращий день, звичка-лідер, задачі', () => {
    const days = sheetWeek.map((d, i) => fullDay({ ...d, habits: { a: i < 5, b: i < 2 }, sleep: sleep[i] }, H2));
    const w = weekSummary(days);
    expect(w.best).toBe(0);          // пн: 7 задач + 2 звички = 9 з 11 (82%)
    expect(w.top).toBe(0); expect(w.topCnt).toBe(5);
    expect([w.tDone, w.tAll]).toEqual([27, 37]);
    expect(w.empty).toBe(false);
    const e = weekSummary([fullDay(undefined, H2)]);
    expect([e.empty, e.top]).toEqual([true, -1]);
  });
});

// ── Етап 3: налаштування, міграція, регулярні задачі, переклади ──
import { addRegular, dayEmpty } from './calc.js';
import { sleepSum, sleepCap } from './calc.js';
import { migrate } from './store.js';
import { _dict, LANGS } from './i18n.js';

describe('етап 3', () => {
  it('міграція: звички за позицією → id, дані дня не губляться', () => {
    const old = { settings: { dark: true, acc: 2, habits: [['💧', 'Вода'], ['📖', 'Читання'], ['🧘', 'Медитація']] },
      days: { '2026-12-13': { tasks: [{ id: 't', text: 'x', done: true }], habits: [true, false, true], sleep: 7 }, '2026-12-12': { tasks: [] } } };
    const s = migrate(structuredClone(old)), H = s.settings.habits;
    expect(H.map(h => [h.e, h.n])).toEqual(old.settings.habits);
    expect(new Set(H.map(h => h.id)).size).toBe(3);
    const d = s.days['2026-12-13'];
    expect(fullDay(d, H).habits).toEqual([true, false, true]);
    expect(dayPct(fullDay(d, H))).toBe(dayPct(old.days['2026-12-13']));   // той самий відсоток, що й до міграції
    expect(d.sleep).toBe(7); expect(d.tasks).toEqual(old.days['2026-12-13'].tasks);
    expect([s.settings.dark, s.settings.acc, s.settings.welcomed, s.settings.norm.sleep]).toEqual([true, 2, true, 8]);
    expect(migrate(structuredClone(s))).toEqual(s);                       // повторна міграція нічого не змінює
  });
  it('видалена звичка не рахується, перейменування не губить відмітки', () => {
    const H = [{ id: 'a', n: 'A' }, { id: 'b', n: 'B' }], day = { habits: { a: true, b: true, z: true } };
    expect(fullDay(day, H).habits).toEqual([true, true]);
    expect(fullDay(day, [{ id: 'b', n: 'Нова назва' }]).habits).toEqual([true]);
  });
  it('норми з налаштувань', () => {
    expect(sleepLevel(7, { sleep: 7, water: 2, stress: 5 })).toBe('var(--high)');
    expect(sleepLevel(9, { sleep: 7, water: 2, stress: 5 })).toBe('var(--mid)');   // понад 7 + 1,5
    expect(stressLevel(4, { sleep: 8, water: 2, stress: 3 })).toBe('var(--mid)');
  });
  it('регулярні задачі додаються один раз', () => {
    const R = [{ id: 'x', wd: 0, text: 'Спорт' }, { id: 'y', wd: 2, text: 'Звіт' }], day = { tasks: [] };
    expect(addRegular(day, R, 0, '2026-12-14')).toBe(true);
    expect(day.tasks.map(t => t.text)).toEqual(['Спорт']);
    day.tasks = [];                                  // видалили вручну
    expect(addRegular(day, R, 0, '2026-12-14')).toBe(false);
    expect(day.tasks).toEqual([]);
  });
  it('порожній день для нагадування', () => {
    expect(dayEmpty(undefined)).toBe(true);
    expect(dayEmpty({ tasks: [{ done: false }], habits: {} })).toBe(true);
    expect(dayEmpty({ tasks: [], habits: { a: true } })).toBe(false);
    expect(dayEmpty({ tasks: [], mood: 0 })).toBe(false);
  });
  it('переклади: у кожного ключа 4 мови', () => {
    Object.entries(_dict.D).forEach(([k, v]) => expect(v.length, k).toBe(LANGS.length));
    Object.entries(_dict.A).forEach(([k, v]) => { expect(v.length, k).toBe(LANGS.length); expect(new Set(v.map(x => x.length)).size, k).toBe(1); });
  });
});

// ── Етап 3, п. 7: сезони й свята ──
import { easterDate, westEasterDate, seasonKey } from './calc.js';
import { DECO } from './decor.js';

describe('сезони й свята', () => {
  it('дата Великодня', () => {
    expect(isoDate(easterDate(2026))).toBe('2026-04-12');
    expect(isoDate(easterDate(2027))).toBe('2027-05-02');
    expect(isoDate(easterDate(2025))).toBe('2025-04-20');
  });
  it('тема за датою', () => {
    const k = d => seasonKey(d, '');
    expect([k('2026-12-13'), k('2026-02-20'), k('2026-03-01'), k('2026-06-15'), k('2026-09-01'), k('2026-11-30')])
      .toEqual(['winter', 'winter', 'spring', 'summer', 'autumn', 'autumn']);
    expect([k('2026-12-05'), k('2026-12-24'), k('2026-12-31'), k('2027-01-05'), k('2027-01-06'), k('2027-02-14')])
      .toEqual(['mykolai', 'christmas', 'newyear', 'newyear', 'vodokhreshche', 'valentine']);
    expect([k('2026-08-24'), k('2026-10-31'), k('2026-11-01'), k('2026-11-02')]).toEqual(['independence', 'halloween', 'halloween', 'autumn']);
    expect([k('2026-04-06'), k('2026-04-05'), k('2026-04-13'), k('2026-04-14')]).toEqual(['easter', 'spring', 'easter', 'spring']);
  });
  it('країна: США й «без країни»', () => {
    expect(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28'].map(d => isoDate(westEasterDate(+d.slice(0, 4))))).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28']);
    const us = d => seasonKey(d, '', 'us'), no = d => seasonKey(d, '', 'none');
    expect([us('2026-03-17'), us('2026-07-04'), us('2026-11-26'), us('2026-11-27'), us('2026-11-25'), us('2025-11-27')])
      .toEqual(['stpatrick', 'july4', 'thanksgiving', 'thanksgiving', 'autumn', 'thanksgiving']);
    expect([us('2026-12-25'), us('2026-12-06'), us('2027-01-06'), us('2026-08-24'), us('2026-04-05'), us('2026-04-12')])
      .toEqual(['xmas', 'winter', 'winter', 'summer', 'easter', 'spring']);
    expect([no('2026-03-17'), no('2026-07-04'), no('2026-11-26'), no('2026-12-25'), no('2026-10-31'), no('2027-02-14')])
      .toEqual(['spring', 'summer', 'autumn', 'xmas', 'halloween', 'valentine']);
  });
  it('Польща, Німеччина, Канада, Британія, інша країна', () => {
    const k = c => d => seasonKey(d, '', c), pl = k('pl'), de = k('de'), ca = k('ca'), gb = k('gb');
    expect([pl('2026-12-06'), pl('2026-12-24'), pl('2026-11-11'), pl('2026-04-05'), pl('2026-08-24')]).toEqual(['mykolai', 'christmas', 'plindep', 'easter', 'summer']);
    expect([de('2026-12-06'), de('2026-12-25'), de('2026-11-11'), de('2027-01-06')]).toEqual(['mykolai', 'xmas', 'martin', 'winter']);
    expect([ca('2026-07-01'), ca('2026-10-12'), ca('2026-10-11'), ca('2026-10-13'), ca('2026-11-26'), ca('2025-10-13')]).toEqual(['canadaday', 'thanksgiving', 'thanksgiving', 'autumn', 'autumn', 'thanksgiving']);
    expect([gb('2026-11-05'), gb('2026-03-17'), gb('2026-07-04')]).toEqual(['bonfire', 'stpatrick', 'summer']);
    expect([seasonKey('2026-04-12', '', 'none', 'orth'), seasonKey('2026-04-12', '', 'none'), seasonKey('2026-04-05', '', 'none', 'orth')]).toEqual(['easter', 'spring', 'spring']);
  });
  it('день народження — над усім', () => {
    expect(seasonKey('2026-12-25', '12-25')).toBe('birthday');
    expect(seasonKey('2026-12-26', '12-25')).toBe('christmas');
  });
  it('у кожної теми є дані, фігурки й репліки 4 мовами', () => {
    ['winter', 'spring', 'summer', 'autumn', 'mykolai', 'christmas', 'newyear', 'vodokhreshche', 'valentine', 'easter', 'independence', 'halloween', 'birthday', 'xmas', 'stpatrick', 'july4', 'thanksgiving', 'canadaday', 'bonfire', 'plindep', 'martin']
      .forEach(k => {
        expect(DECO[k], k).toBeTruthy();
        DECO[k].figs.forEach(f => {
          expect(f.n.length, f.e).toBe(4);
          f.say.forEach(s => expect(s.length, f.e + ' ' + s[0]).toBe(4));
        });
      });
  });
});

// ── Етап 4: злиття з хмарою ──
import { merge, split } from './sync.js';

describe('етап 4: синхронізація', () => {
  const base = () => migrate({ settings: { lang: 'uk', habits: [] }, days: { '2026-12-14': { tasks: [{ id: 'a', text: 'ПК', done: false }] } }, weeks: {} });
  let n = 0; const next = () => ++n;
  it('звичайна синхронізація: нове з хмари приходить, невідправлена локальна правка не перезаписується', () => {
    const s = base(), dirty = { 'd:2026-12-14': 5 };
    const rows = [{ k: 'd:2026-12-14', data: { tasks: [] } }, { k: 'd:2026-12-15', data: { tasks: [{ id: 'b', text: 'тел', done: true }] } }, { k: 'w:2026-12-14', data: { goals: [] } }];
    expect(merge(s, rows, dirty, false, next)).toBe(true);
    expect(s.days['2026-12-14'].tasks[0].text).toBe('ПК');
    expect(s.days['2026-12-15'].tasks[0].text).toBe('тел');
    expect(s.weeks['2026-12-14']).toEqual({ goals: [] });
    expect(dirty).toEqual({ 'd:2026-12-14': 5 });
  });
  it('перший вхід: хмара перемагає, чого в хмарі немає — до відправки', () => {
    const s = base(), dirty = { 's': 1 };
    const cloud = { ...s.settings, acc: 4 };
    merge(s, [{ k: 's', data: cloud }], dirty, true, next);
    expect(s.settings.acc).toBe(4);
    expect(Object.keys(dirty)).toEqual(['d:2026-12-14']);
  });
  it('однакові дані нічого не змінюють; ключі стану', () => {
    const s = base();
    expect(merge(s, [{ k: 'd:2026-12-14', data: structuredClone(s.days['2026-12-14']) }], {}, false, next)).toBe(false);
    expect([...split(s).keys()]).toEqual(['s', 'd:2026-12-14']);
  });
});

import { yearStats, yearKey, monthKey } from './calc.js';

describe('етап 5: рік', () => {
  const H = [{ id: 'a' }, { id: 'b' }];
  const s = { settings: { habits: H }, weeks: { '2026-12-14': { goals: [{ done: true }, { done: false }] } }, days: {
    '2026-12-14': { tasks: [{ done: true }, { done: false }], habits: { a: true } },
    '2026-12-15': { tasks: [{ done: true }], habits: { a: true, b: true } },
    '2026-11-30': { tasks: [{ done: false }] },                   // понеділок листопада
    '2026-12-03': { tasks: [] },                                   // порожній тиждень — не в архіві
    '2027-01-01': { tasks: [{ done: true }] },                     // пʼятниця тижня з понеділком 28.12.2026 → грудень 2026
    '2025-12-31': { tasks: [{ done: true }] },                     // інший рік
  } };
  const r = yearStats(s, 2026);
  it('тижні за понеділком, порожні відкинуто', () => expect(r.weeks.map(w => w.mon)).toEqual(['2026-11-30', '2026-12-14', '2026-12-28']));
  it('тиждень = як weekPct (звички × 7 днів)', () => {
    const w = r.weeks[1];   // задачі 2/3 + звички 3/14
    expect(w.pct).toBeCloseTo(weekPct(weekDates('2026-12-14').map(d => fullDay(s.days[d], H))));
    expect([w.done, w.all, w.gDone, w.gAll]).toEqual([5, 17, 1, 2]);
  });
  it('місяць = сума тижнів, порожній — null', () => {
    expect(r.months[11].done).toBe(6); expect(r.months[11].all).toBe(32);
    expect(r.months[10].pct).toBe(0);
    expect(r.months[0].pct).toBe(null);
  });
  it('рік і топ звичок', () => {
    expect(r.done).toBe(6); expect(r.all).toBe(47);
    expect(r.top).toEqual([{ i: 0, n: 2 }, { i: 1, n: 1 }]);
  });
  it('порожній рік', () => { const e = yearStats(s, 2030); expect([e.pct, e.weeks.length, e.top.length]).toEqual([0, 0, 0]); });
  it('ключі цілей року й місяця', () => { expect(yearKey(2026)).toBe('2026-01-01'); expect(monthKey(2026, 11)).toBe('2026-12-01'); expect(monthKey(2027, 0)).toBe('2027-01-01'); });
});

describe('етап 5: нові налаштування', () => {
  it('старі дані отримують тему «Авто» вимкненою й порожній список підказок', () => {
    const s = migrate({ settings: { dark: true, habits: [] }, days: {} });
    expect([s.settings.auto, s.settings.tips, s.settings.dark]).toEqual([false, [], true]);
  });
});

import { planMonday } from './calc.js';
describe('нагадування спланувати тиждень', () => {
  it('неділя до 18:00 — ні, після — наступний тиждень', () => {
    expect(planMonday(new Date(2026, 11, 20, 17), {})).toBe(null);
    expect(planMonday(new Date(2026, 11, 20, 19), {})).toBe('2026-12-21');
  });
  it('понеділок — цей тиждень; є цілі — не нагадуємо; вівторок — ні', () => {
    expect(planMonday(new Date(2026, 11, 14, 9), {})).toBe('2026-12-14');
    expect(planMonday(new Date(2026, 11, 14, 9), { '2026-12-14': { goals: [{}] } })).toBe(null);
    expect(planMonday(new Date(2026, 11, 15, 9), {})).toBe(null);
  });
});

import { picText } from './fluent.js';
describe('емодзі в репліках → картинки', () => {
  it('емодзі й прапор — картинки; HTML екранується', () => {
    const h = picText('Ковзаю! ⛸️ <b> 🦊 🇺🇦');
    expect(h).toContain('&lt;b&gt;');
    expect(h).toContain('1f98a.webp');
    expect(h).toContain('1f1fa-1f1e6.webp');   // прапор — свій малюнок
  });
});

// ── Етап 8: знахідки в цілях ──
import { findGoals, findCount, findsClosed, addFinds } from './calc.js';
describe('знахідки в цілях', () => {
  const on = (...days) => ({ season: true, findDays: Object.fromEntries(days.map(d => [d, 'winter'])) });
  const dec = n => Array.from({ length: n }, (_, i) => `2027-12-${String(i + 1).padStart(2, '0')}`);
  it('без знахідок у періоді або з вимкненими сезонами пункту немає', () => {
    expect(findGoals({ season: true }, 'week', '2027-12-06')).toEqual([]);
    expect(findGoals(on('2027-12-05'), 'week', '2027-12-06')).toEqual([]);   // неділя минулого тижня
    expect(findGoals({ ...on(...dec(3)), season: false }, 'month', '2027-12-01')).toEqual([]);
  });
  it('тиждень — 3, понад норму не рахуємо', () => {
    expect(findGoals(on('2027-12-06', '2027-12-12'), 'week', '2027-12-06')).toEqual([{ season: 'winter', n: 2, need: 3, done: false }]);
    expect(findGoals(on(...dec(12)), 'week', '2027-12-06')).toEqual([{ season: 'winter', n: 3, need: 3, done: true }]);
  });
  it('тиждень на межі сезонів — один пункт, предмет першої знахідки', () =>
    expect(findGoals(on('2027-12-01', '2027-11-30'), 'week', '2027-11-29')).toEqual([{ season: 'autumn', n: 2, need: 3, done: false }]));
  it('місяць — 8, за календарем', () => {
    expect(findGoals(on('2027-11-30', ...dec(7)), 'month', '2027-12-01')).toEqual([{ season: 'winter', n: 7, need: 8, done: false }]);
    expect(findGoals(on(...dec(8)), 'month', '2027-12-01')[0].done).toBe(true);
  });
  it('рік — 15 за кожен сезон окремо; свято рахується в сезон своєї дати', () => {
    const s = on('2027-01-05', '2028-01-05', ...dec(14)); s.findDays['2027-10-31'] = 'halloween';
    expect(findGoals(s, 'year', '2027-01-01')).toEqual([{ season: 'winter', n: 15, need: 15, done: true }, { season: 'autumn', n: 1, need: 15, done: false }]);
  });
  it('старі знахідки без дат — у зиму 2026, у тиждень і місяць не входять', () => {
    const s = { ...on('2026-12-17'), finds: { winter: 4, birthday: 1 } };
    expect(findGoals(s, 'year', '2026-01-01')).toEqual([{ season: 'winter', n: 6, need: 15, done: false }]);
    expect(findGoals(s, 'month', '2026-12-01')[0].n).toBe(1);
    expect(findGoals(s, 'year', '2027-01-01')).toEqual([]);
  });
  it('лічильник теми: старі + з датами', () => expect(findCount({ ...on('2026-12-17'), finds: { winter: 4 } }, 'winter')).toBe(5));
  it('що саме закрила нова знахідка — лише один раз', () => {
    expect(findsClosed(on('2027-12-06', '2027-12-07'), '2027-12-08', 'winter')).toEqual(['week']);
    expect(findsClosed(on('2027-12-06', '2027-12-07', '2027-12-08'), '2027-12-09', 'winter')).toEqual([]);
    expect(findsClosed(on(...dec(7)), '2027-12-08', 'winter')).toEqual(['week', 'month']);   // 6, 7, 8 грудня — і третя за тиждень
    expect(findsClosed({ ...on(), season: false }, '2027-12-08', 'winter')).toEqual([]);
  });
  it('addFinds доливає відсутнє й каже, чи щось додано', () => {
    const a = { ...on('2027-12-01'), finds: { winter: 2 } };
    expect(addFinds(a, { findDays: { '2027-12-02': 'winter' }, finds: { winter: 1, spring: 1 } })).toBe(true);
    expect(a.findDays).toEqual({ '2027-12-01': 'winter', '2027-12-02': 'winter' }); expect(a.finds).toEqual({ winter: 2, spring: 1 });
    expect(addFinds(a, on('2027-12-02'))).toBe(false);
    expect(addFinds({}, {})).toBe(false);
  });
});

import { findAward } from './calc.js';
describe('ачівка за знахідки теми', () => {
  const st = (fam, ...days) => ({ season: true, findDays: Object.fromEntries(days.map(d => [d, fam])) });
  it('сезон — на 3-й, 7-й і 15-й', () => {
    expect(findAward({ finds: { winter: 2 } }, '2027-01-10', 'winter')).toBe(true);
    expect(findAward({ finds: { winter: 3 } }, '2027-01-10', 'winter')).toBe(false);
  });
  it('коротке свято — коли знайдено всі його дні цього року, і так щороку', () => {
    expect(findAward(st('valentine'), '2027-02-13', 'valentine')).toBe(false);
    expect(findAward(st('valentine', '2027-02-13'), '2027-02-14', 'valentine')).toBe(true);
    expect(findAward(st('valentine', '2027-02-13'), '2028-02-14', 'valentine')).toBe(false);
    expect(findAward(st('birthday', '2027-05-05'), '2028-05-05', 'birthday')).toBe(true);
  });
  // якщо дати свята в seasonKey зміняться, ачівка не має стати недосяжною
  it('кожну ачівку можна отримати за одне свято — у всіх країнах', () => {
    for (const c of ['ua', 'pl', 'de', 'us', 'ca', 'gb', 'none']) for (const y of [2027, 2028]) {
      const s = { season: true, findDays: {} }, got = new Set(), seen = new Set();
      for (let d = `${y}-01-01`; d <= `${y}-12-31`; d = addDays(d, 1)) {
        const k = seasonKey(d, '05-05', c), fam = { mykolai: 'winter', christmas: 'winter', xmas: 'winter', newyear: 'winter', vodokhreshche: 'winter', easter: 'spring' }[k] || k;
        seen.add(fam); if (findAward(s, d, fam)) got.add(fam); s.findDays[d] = fam;
      }
      expect([...got].sort()).toEqual([...seen].sort());
    }
  });
});

import { findFam } from './calc.js';
import { DECO } from './decor.js';
describe('Південна півкуля й різні знахідки', () => {
  const S = { season: true, country: 'none', south: true };
  it('пори року навпаки, свята на місці', () => {
    expect(['2027-01-20', '2027-04-20', '2027-07-20', '2027-10-20'].map(d => seasonKey(d, '', 'none', 'west', true))).toEqual(['summer', 'autumn', 'winter', 'spring']);
    expect(seasonKey('2027-12-25', '', 'none', 'west', true)).toBe('xmas');
    expect(seasonKey('2027-01-20', '', 'none')).toBe('winter');
  });
  it('пункт цілей і ачівка — теж за місцевим сезоном', () => {
    const days = { '2027-07-19': 'winter', '2027-12-25': 'summer' };
    expect(findGoals({ ...S, findDays: days }, 'year', '2027-01-01').map(x => [x.season, x.n])).toEqual([['winter', 1], ['summer', 1]]);
    expect(findGoals({ ...S, findDays: days }, 'month', '2027-07-01')[0].season).toBe('winter');
    expect(findGoals({ ...S, country: 'ua', findDays: days }, 'month', '2027-07-01')[0].season).toBe('summer');   // вибрали країну — півкуля не діє
    expect([findFam(S, '2027-12-25', 'winter'), findFam({}, '2027-12-25', 'winter'), findFam(S, '2027-10-31', 'halloween')]).toEqual(['summer', 'winter', 'halloween']);
  });
  it('у кожного сезону й свята своя знахідка', () => {
    const f = Object.entries(DECO).filter(([k]) => k !== 'xmas').map(([, d]) => d.find);   // xmas — те саме Різдво, що й christmas, для інших країн
    expect(f.filter((x, i) => f.indexOf(x) !== i)).toEqual([]);
  });
});

it('народжені 29 лютого святкують щороку', () => {
  expect(['2027-02-28', '2028-02-28', '2028-02-29'].map(d => seasonKey(d, '02-29'))).toEqual(['birthday', 'winter', 'birthday']);
});

it('зіпсовані чи неповні збережені дані доповнюються, а не валять застосунок', async () => {
  const { migrate } = await import('./store.js'), s = migrate({ settings: {}, days: {} }).settings;
  expect([s.acc, s.dark, s.lang, s.habits.length]).toEqual([0, false, 'uk', 4]);
});

describe('сон за добу: нічний і денний разом', () => {
  it('сума; без жодного — нічого', () => { expect(sleepSum({ sleep: 7, nap: 1.5 })).toBe(8.5); expect(sleepSum({ sleep: 7 })).toBe(7); expect(sleepSum({ nap: 2 })).toBe(2); expect(sleepSum({})).toBeUndefined(); expect(sleepSum(undefined)).toBeUndefined(); });
  it('понад 12 годин — червоне за будь-якої норми', () => { for (const sleep of [5, 8, 10]) expect(sleepLevel(12.5, { sleep })).toBe('var(--low)'); expect(sleepLevel(8, { sleep: 8 })).toBe('var(--high)'); });
  it('повзунок не виходить за залишок доби', () => { expect(sleepCap(20, 6)).toBe(18); expect(sleepCap(4, 6)).toBe(4); expect(sleepCap(30, undefined)).toBe(24); });
  it('лише денний сон — день не порожній', () => expect(dayEmpty({ nap: 1 })).toBe(false));
  it('тиждень рахує суму', () => expect(weekSummary([{ tasks: [], habits: [], sleep: 6, nap: 2 }, { tasks: [], habits: [], sleep: 8 }]).sleep).toBe(8));
});
