// Розрахунки трекера — чисті функції без DOM, щоб їх легко тестувати й перенести на сервер.

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Відсоток дня 0..1: виконані пункти / усі пункти (задачі + звички, звички — з етапу 2)
export function dayPct(day) {
  const tasks = day?.tasks || [], habits = day?.habits || [];
  const all = tasks.length + habits.length;
  if (!all) return 0;
  return (tasks.filter(t => t.done).length + habits.filter(Boolean).length) / all;
}

// Колір рівня відносно норми.
// shortcut: пороги 95% / 75% приблизні — звірити з правилами «Налаштування»!B17 на етапі 2
export const level = p => (p >= 0.95 ? 'var(--high)' : p >= 0.75 ? 'var(--mid)' : 'var(--low)');

// ── Дати: ключ дня — 'YYYY-MM-DD' за місцевим часом (саме так ляже в Supabase як date) ──
const pad = n => String(n).padStart(2, '0');
export const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return isoDate(d); };
// понеділок тижня, у якому лежить дата
export const mondayOf = s => addDays(s, -((parseIso(s).getDay() + 6) % 7));
export const weekDates = s => { const m = mondayOf(s); return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(m, i)); };
// індекс дня тижня: 0 — понеділок … 6 — неділя
export const weekday = s => (parseIso(s).getDay() + 6) % 7;

// переставити елемент масиву (для перетягування задач); повертає новий масив
export function move(list, from, to) {
  if (to < 0 || to >= list.length || from === to) return list;
  const a = [...list];
  a.splice(to, 0, a.splice(from, 1)[0]);
  return a;
}

// ── Етап 2: звички, стан, тиждень ──

// Норми за замовчуванням (змінюються в «Профілі»): сон, год; вода, л; поріг стресу
export const NORM = { sleep: 8, water: 2, stress: 5 };
// межа пересипу: норма + 1,5 год (як у правилах «Налаштування» таблиці: вище N+1,5 — жовтий)
export const sleepMax = n => n.sleep + 1.5;

// сон за добу: нічний + денний; жодного — undefined
export const sleepSum = d => (d?.sleep == null && d?.nap == null ? undefined : (d.sleep || 0) + (d.nap || 0));
// повзунок не дає вийти за 24 год разом з другим (other)
export const sleepCap = (v, other) => Math.max(0, Math.min(v, 24 - (other || 0)));

// День з усіма полями для розрахунків: habits — масив true/false у порядку списку звичок H ([{id,e,n}]).
// У сховищі day.habits = {id: true}; звички, яких уже немає в списку, не враховуються.
export const fullDay = (day, H) => ({ tasks: [], ...day, habits: H.map(h => !!day?.habits?.[h.id]) });

// день «не заповнено» — нічого не відмічено й стан не вказано (для вечірнього нагадування)
export const dayEmpty = day => !day || (!(day.tasks || []).some(t => t.done) && !Object.values(day.habits || {}).some(Boolean)
  && ['sleep', 'nap', 'water', 'stress', 'energy', 'mood', 'well'].every(k => day[k] == null));

// Тиждень як у таблиці (лист calc): усього виконано / усього заплановано, а не середнє днів
export function weekPct(days) {
  let all = 0, done = 0;
  days.forEach(d => { all += (d?.tasks?.length || 0) + (d?.habits?.length || 0); done += (d?.tasks || []).filter(t => t.done).length + (d?.habits || []).filter(Boolean).length; });
  return all ? done / all : 0;
}

// середнє лише по заповнених днях (як AVERAGE у таблиці ігнорує порожні клітинки); null — даних немає
export function avg(list) {
  const v = list.filter(x => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
// частка норми, не більше 100% (MIN(середнє / норма; 1) у таблиці)
export const normPct = (v, norm) => (v == null ? null : Math.min(v / norm, 1));

// кольори стану: сон — і мало, і пересип погано; стрес — чим менше, тим краще
export const sleepLevel = (v, n = NORM) => (v > Math.min(12, sleepMax(n) + 1) ? 'var(--low)' : v > sleepMax(n) ? 'var(--mid)' : level(v / n.sleep));
export const stressLevel = (v, n = NORM) => (v <= n.stress ? 'var(--high)' : v <= n.stress + 2 ? 'var(--mid)' : 'var(--low)');

// емоції, що суперечать одна одній: обрати можна лише одну з пари; нова витісняє протилежні
const EMO_CLASH = [['спокій', 'тривога'], ['спокій', 'стрес'], ['спокій', 'злість'], ['радість', 'сум'], ['радість', 'злість'], ['натхнення', 'втома'], ['вдячність', 'злість']];
export const clash = (a, b) => EMO_CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const addEmo = (list, w) => [...list.filter(x => !clash(x, w)), w];

// Нагадування спланувати тиждень: з неділі 18:00 — наступний тиждень, у понеділок — поточний;
// лише якщо цілей на цей тиждень ще немає. Повертає понеділок або null.
export function planMonday(now, weeks) {
  const d = isoDate(now), wd = weekday(d);
  const m = wd === 6 && now.getHours() >= 18 ? addDays(d, 1) : wd === 0 ? d : null;
  return m && !weeks?.[m]?.goals?.length ? m : null;
}

// Дані для «Підсумку тижня»: days — 7 повних днів (fullDay)
export function weekSummary(days) {
  const P = days.map(dayPct), best = P.indexOf(Math.max(...P));
  const n = days[0]?.habits.length || 0;
  const cnt = Array.from({ length: n }, (_, i) => days.filter(d => d.habits[i]).length);
  const top = n && Math.max(...cnt) > 0 ? cnt.indexOf(Math.max(...cnt)) : -1;   // -1 — жодної звички за тиждень
  const tasks = days.flatMap(d => d.tasks);
  return {
    pct: weekPct(days), P, best, top, topCnt: cnt[top] ?? 0,
    sleep: avg(days.map(sleepSum)), water: avg(days.map(d => d.water)),
    tDone: tasks.filter(t => t.done).length, tAll: tasks.length,
    empty: !tasks.length && !cnt.some(Boolean),   // порожній тиждень — підсумок не показуємо
  };
}

// Регулярні задачі (з «Профілю»): у день потрапляють ті, що для його дня тижня й ще не додавались.
// day.reg — id уже доданих регулярних, тож видалена вручну задача не повертається. Повертає true, якщо день змінено.
// id задачі = id регулярної + дата: два пристрої додають ту саму задачу, а не дві
export const regId = (id, date) => `${id}-${date}`;
export function addRegular(day, regular, wd, date) {
  const add = regular.filter(r => r.wd === wd && !(day.reg || []).includes(r.id));
  if (!add.length) return false;
  day.tasks ??= [];
  add.forEach(r => day.tasks.push({ id: regId(r.id, date), text: r.text, done: false, ...(r.at && { at: r.at }) }));
  day.reg = [...(day.reg || []), ...add.map(r => r.id)];
  return true;
}

// ── Сезони й свята ──
// православний Великдень (юліанська пасхалія) → дата за новим стилем (+13 днів, вірно для 1900–2099)
export function easterDate(y) {
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, m = Math.floor((d + e + 114) / 31), day = (d + e + 114) % 31 + 1;
  return new Date(y, m - 1, day + 13);
}
// католицький / протестантський Великдень (григоріанська пасхалія, алгоритм «анонімного григоріанського» обчислення)
export function westEasterDate(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mon = Math.floor((h + l - 7 * m + 114) / 31), day = (h + l - 7 * m + 114) % 31 + 1;
  return new Date(y, mon - 1, day);
}
// тема оформлення за датою 'YYYY-MM-DD'; birthday — 'MM-DD' з «Профілю» (має перевагу над усім);
// country — чиї свята: ua (типово), pl, de (Німеччина, Австрія, Швейцарія), us, ca, gb (Британія, Ірландія), none (інша країна — лише спільні);
// easter — для none: 'west' (типово) чи 'orth' (Молдова, Румунія, Греція…); south — Південна півкуля: пори року навпаки, свята за датою
export function seasonKey(iso, birthday, country = 'ua', easter = 'west', south = false) {
  const d = parseIso(iso), y = d.getFullYear(), m = d.getMonth(), day = d.getDate(), md = m * 100 + day, c = country;
  // 29 лютого в невисокосний рік святкуємо 28-го
  if (birthday && iso.slice(5) === (birthday === '02-29' && y % 4 ? '02-28' : birthday)) return 'birthday';
  const orth = c === 'ua' || (c === 'none' && easter === 'orth');
  const de = Math.round((d - (orth ? easterDate(y) : westEasterDate(y))) / 864e5);
  if (de >= -6 && de <= 1) return 'easter';   // Великодній тиждень
  if (['ua', 'pl', 'de'].includes(c) && md >= 1105 && md <= 1106) return 'mykolai';   // Миколай / Mikołajki / Nikolaus
  if (md >= 1123 && md <= 1126) return c === 'ua' || c === 'pl' ? 'christmas' : 'xmas';   // з колядниками — Україна й Польща
  if (md >= 1127 || md <= 5) return 'newyear';
  if (c === 'ua' && md === 6) return 'vodokhreshche';
  if (md >= 113 && md <= 114) return 'valentine';
  if (c === 'ua' && md >= 723 && md <= 724) return 'independence';
  if ((c === 'us' || c === 'gb') && md >= 216 && md <= 217) return 'stpatrick';   // 16–17 березня
  if (c === 'us' && md >= 603 && md <= 604) return 'july4';                     // 3–4 липня
  if (c === 'ca' && (md === 530 || md === 601)) return 'canadaday';             // 30 червня – 1 липня
  if (c === 'us') { const th = 22 + (11 - new Date(y, 10, 1).getDay()) % 7; if (m === 10 && (day === th || day === th + 1)) return 'thanksgiving'; }   // 4-й четвер листопада
  if (c === 'ca') { const th = 8 + (8 - new Date(y, 9, 1).getDay()) % 7; if (m === 9 && (day === th || day === th - 1)) return 'thanksgiving'; }        // 2-й понеділок жовтня
  if (c === 'gb' && md >= 1004 && md <= 1005) return 'bonfire';    // Ніч Гая Фокса, 4–5 листопада
  if (c === 'pl' && md >= 1010 && md <= 1011) return 'plindep';    // День Незалежності Польщі, 11 листопада
  if (c === 'de' && md >= 1010 && md <= 1011) return 'martin';     // День святого Мартіна, 11 листопада
  if (md >= 929 && md <= 1001) return 'halloween';
  return seasonOf(iso, south);
}
const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
export const seasonOf = (iso, south) => SEASONS[(Math.floor(+iso.slice(5, 7) % 12 / 3) + (south ? 2 : 0)) % 4];
export const isSouth = st => st.country === 'none' && !!st.south;   // усі країни зі списку — у Північній півкулі

// ── Етап 5: рік і архів ──
// Як лист «Місяць і рік» таблиці: тиждень належить місяцю й року свого понеділка;
// місяць і рік = усього виконано / усього пунктів своїх тижнів (не середнє).
// Тижні без жодної задачі й відмітки звички в архів не потрапляють. Повертає
// { weeks:[{mon,pct,done,all,tDone,tAll,hDone,gDone,gAll}], months:[{pct|null,done,all,weeks}×12], pct, done, all, tDone, tAll, hDone, top:[{i,n}] }
export function yearStats(s, y) {
  const H = s.settings.habits, mons = new Set(), hab = H.map(() => 0);
  for (const k of Object.keys(s.days)) { const m = mondayOf(k); if (m.startsWith(y + '-')) mons.add(m); }
  const weeks = [...mons].sort().map(mon => {
    const days = weekDates(mon).map(d => fullDay(s.days[d], H));
    const tasks = days.flatMap(d => d.tasks), tDone = tasks.filter(t => t.done).length;
    let hDone = 0;
    days.forEach(d => d.habits.forEach((v, i) => { if (v) { hDone++; hab[i]++; } }));
    const g = s.weeks?.[mon]?.goals || [], all = tasks.length + 7 * H.length;
    return { mon, pct: all ? (tDone + hDone) / all : 0, done: tDone + hDone, all, tDone, tAll: tasks.length, hDone, gDone: g.filter(x => x.done).length, gAll: g.length };
  }).filter(w => w.tAll || w.hDone);
  const sum = (l, k) => l.reduce((a, w) => a + w[k], 0);
  const months = Array.from({ length: 12 }, (_, i) => {
    const l = weeks.filter(w => +w.mon.slice(5, 7) === i + 1), done = sum(l, 'done'), all = sum(l, 'all');
    return { pct: all ? done / all : null, done, all, weeks: l };
  });
  const done = sum(weeks, 'done'), all = sum(weeks, 'all');
  const top = hab.map((n, i) => ({ i, n })).filter(x => x.n).sort((a, b) => b.n - a.n);
  return { weeks, months, pct: all ? done / all : 0, done, all, tDone: sum(weeks, 'tDone'), tAll: sum(weeks, 'tAll'), hDone: sum(weeks, 'hDone'), top };
}
// ключі цілей року й місяця в s.weeks (окремі поля ygoals / mgoals, тож із цілями тижня не змішуються)
export const yearKey = y => `${y}-01-01`;
export const monthKey = (y, m) => `${y}-${pad(m + 1)}-01`;

// ── Етап 8: знахідки в цілях ──
// settings.findDays = {'2026-12-17': 'winter' (тема)} — не більше однієї на день;
// settings.finds = {тема: к-сть} — знахідки до етапу 8, без дат: усі зроблено в грудні 2026, тож рахуються в зиму 2026 (лише в рік)
const NEED = { week: 3, month: 8, year: 15 };
const oldFinds = st => Object.values(st.finds || {}).reduce((a, b) => a + b, 0);
// приховані пункти періоду, у якому лежить iso: [{season, n, need, done}]; порожньо — нічого не знайдено або сезони вимкнено.
// Предмет — за сезоном дати (знахідка свята теж іде в сезон); у році — пункт на кожен сезон, у тижні — сезон першої знахідки
export function findGoals(st, kind, iso) {
  if (!st.season) return [];
  const inside = kind === 'week' ? d => mondayOf(d) === mondayOf(iso) : d => d.startsWith(iso.slice(0, kind === 'year' ? 5 : 8));
  const days = Object.keys(st.findDays || {}).filter(inside).sort(), need = NEED[kind];
  const item = (season, n) => ({ season, n: Math.min(n, need), need, done: n >= need });
  if (kind !== 'year') return days.length ? [item(seasonOf(days[0], isSouth(st)), days.length)] : [];
  return SEASONS.map(k => item(k, days.filter(d => seasonOf(d, isSouth(st)) === k).length + (k === seasonOf('2026-12-01', isSouth(st)) && iso.startsWith('2026') ? oldFinds(st) : 0))).filter(x => x.n);
}
// чия ачівка: зимові й весняні свята (Різдво, Великдень…) ідуть у місцевий сезон, решта свят мають свою
export const findFam = (st, iso, fam) => (SEASONS.includes(fam) ? seasonOf(iso, isSouth(st)) : fam);
// скільки всього знахідок теми (для репліки й ачівок 3 / 7 / 15)
export const findCount = (st, fam) => (st.finds?.[fam] || 0) + Object.values(st.findDays || {}).filter(f => f === fam).length;
// чи дає знахідка в день iso ачівку теми: сезон і Гелловін — на 3 / 7 / 15-й, коротке свято — коли знайдено всі його дні цього року
const SHORT = { birthday: 1, valentine: 2, independence: 2, stpatrick: 2, july4: 2, thanksgiving: 2, canadaday: 2, bonfire: 2, plindep: 2, martin: 2 };
export const findAward = (st, iso, fam) => (SHORT[fam]
  ? Object.entries(st.findDays || {}).filter(([d, f]) => f === fam && d.startsWith(iso.slice(0, 5))).length + 1 === SHORT[fam]
  : [3, 7, 15].includes(findCount(st, fam) + 1));
// які пункти (week / month / year) закриє знахідка в день iso
export function findsClosed(st, iso, fam) {
  const n = { ...st, findDays: { ...st.findDays, [iso]: fam } }, done = (s, k) => findGoals(s, k, iso).filter(x => x.done).length;
  return Object.keys(NEED).filter(k => done(n, k) > done(st, k));
}
// долити в налаштування to знахідки з from (злиття з хмарою); true — щось додано
export function addFinds(to, from) {
  let ch = false;
  for (const [d, f] of Object.entries(from.findDays || {})) if (!to.findDays?.[d]) { (to.findDays ??= {})[d] = f; ch = true; }
  for (const [f, n] of Object.entries(from.finds || {})) if (n > (to.finds?.[f] || 0)) { (to.finds ??= {})[f] = n; ch = true; }
  return ch;
}
