// Перевірка ЖИВОГО асистента: справжні запити до ШІ з вигаданим трекером. У трекер нічого не записує.
// Потрібен запущений «npm run dev» і вхід в акаунт на localhost:5174 у ЗВИЧАЙНОМУ браузері (адреса має бути в списку Turnstile).
// Далі відкрити http://localhost:5174/tools/ai-test/index.html і натиснути кнопку.
// Кожна фраза — один запит із денних 30; між ними пауза, бо безкоштовний ШІ обмежує й запити за хвилину.
import { understand } from '../../src/assist.js';

const D = '2026-12-17', NOW = D + 'T12:00';   // четвер
const ctx = (p = {}) => ({ date: D, now: NOW, reminders: true, tasks: [{ id: 't1', text: 'Здати лабораторну' }],
  habits: [{ id: 'h1', n: 'Читання', at: null }, { id: 'h2', n: 'Вода 2 л', at: null }, { id: 'h3', n: 'Прогулянка', at: '19:00' }],
  goals: { week: [{ id: 'g1', text: 'Дописати резюме' }], month: [], year: [{ id: 'g2', text: 'Вивчити англійську до B2' }] },
  regular: [{ id: 'r1', wd: 1, text: 'Спортзал', at: '18:00' }],
  plans: [{ id: 'p1', date: '2026-12-22', at: '17:00', text: 'Ресторан з дружиною', yearly: false }, { id: 'y1', date: '2027-05-05', at: null, text: 'День народження Олі', yearly: true }, { id: 't1', date: D, at: null, text: 'Здати лабораторну', yearly: false }], ...p });

// [мова, фраза, чого чекаємо, зміна контексту]; рядок-регулярка — /…/, решта — точно; зайвих дій бути не повинно
export const CASES = [
  ['uk', 'нагадуй про читання о дев’ятій вечора', [{ op: 'habit_time', id: 'h1', at: '21:00' }]],
  ['uk', 'щочетверга о 18 басейн', [{ op: 'add_regular', wd: 3, text: /басейн/i, at: '18:00' }]],
  ['uk', 'по понеділках і середах о сьомій ранку пробіжка', [{ op: 'add_regular', wd: 0, at: '07:00' }, { op: 'add_regular', wd: 2, at: '07:00' }]],
  ['uk', 'не нагадуй про прогулянку', [{ op: 'habit_time', id: 'h3', at: null }]],
  ['uk', 'вимкни всі сповіщення, нічого мені не надсилай', [{ op: 'reminders', on: false }, { op: 'evening', on: false }]],
  ['uk', 'нагадуй мені знову про читання о 20:30', [{ op: 'reminders', on: true }, { op: 'habit_time', id: 'h1', at: '20:30' }], { reminders: false }],
  ['uk', 'нагадуй заповнити день о 22', [{ op: 'evening', on: true, at: '22:00' }]],
  ['uk', 'прибери ціль про резюме', [{ op: 'del_goal', scope: 'week', id: 'g1' }]],
  ['uk', 'перейменуй звичку читання на читання англійською', [{ op: 'rename_habit', id: 'h1', name: /читання англійською/i }]],
  ['uk', 'про резюме нагадай завтра о десятій', [{ op: 'remind_goal', scope: 'week', id: 'g1', date: '2026-12-18', at: '10:00' }]],
  ['uk', 'ціль на місяць скласти іспит з мереж', [{ op: 'add_goal', scope: 'month', text: /іспит/i }]],
  ['uk', 'у вівторок о 13 подзвонити керівнику про звіти', [{ op: 'add_task', date: '2026-12-22', at: '13:00', text: /керівник/i }]],
  ['uk', 'ресторан перенесли на 18:30', [{ op: 'edit_plan', id: 'p1', at: '18:30' }]],
  ['uk', 'лабораторну нагадай о шостій вечора', [{ op: 'edit_plan', id: 't1', at: '18:00' }]],
  ['uk', 'щодня о 8 пити вітаміни', [{ op: 'add_habit', name: /вітамін/i, at: '08:00' }]],
  ['uk', '3 березня у мами день народження', [{ op: 'add_yearly', md: '03-03', text: /мам/i }]],
  ['ru', '14 июля у брата день рождения', [{ op: 'add_yearly', md: '07-14', text: /брат/i }]],
  ['en', "Anna's birthday is on June 9", [{ op: 'add_yearly', md: '06-09', text: /ann/i }]],
  ['uk', 'мама сьогодні захворіла', []],
  ['uk', 'спортзал більше не нагадуй', [{ op: 'regular_time', id: 'r1', at: null }]],
  ['ru', 'напоминай про прогулку каждый день в восемь вечера', [{ op: 'habit_time', id: 'h3', at: '20:00' }]],
  ['ru', 'не хочу никаких напоминаний о задачах', [{ op: 'reminders', on: false }]],
  ['en', 'remind me to call the dentist on Monday at 9:30', [{ op: 'add_task', date: '2026-12-21', at: '09:30', text: /dentist/i }]],
  ['en', 'every Friday at 5 pm clean the flat', [{ op: 'add_regular', wd: 4, at: '17:00', text: /clean/i }]],
  ['it', 'ricordami di leggere ogni sera alle 21', [{ op: 'habit_time', id: 'h1', at: '21:00' }]],
];

const fits = (o, want) => Object.entries(want).every(([k, v]) => (v instanceof RegExp ? v.test(o[k]) : (o[k] ?? null) === v));
export const check = (ops, want) => ops.length === want.length && want.every(w => ops.some(o => fits(o, w)));

export async function run(only = CASES.map((_, i) => i), pause = 20000, show = () => {}) {
  const out = window.aiTest = { done: false, list: [] };
  for (const i of only) {
    const [lang, text, want, p] = CASES[i], t0 = Date.now(), { r, why } = await understand(text, lang, ctx(p));
    // без ШІ відповідають прості правила — це не перевірка ШІ, тож рахуємо окремо
    out.list.push({ i, text, ok: why ? null : check(r.ops, want), why, ms: Date.now() - t0, ops: r.ops, day: Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== 'ops' && v != null && v.length !== 0)) });
    show(out.list);
    if (why === 'off' || why === 'limit') break;
    await new Promise(x => setTimeout(x, pause));
  }
  out.done = true; return out;
}
