// Етап 6: фрази-приклади з очікуваним результатом для запасних правил асистента + перевірка відповіді ШІ
import { describe, it, expect, vi } from 'vitest';
vi.mock('./sync.js', () => ({ sb: null }));   // без Supabase: правила працюють офлайн
import { parseRules, clean, applyDay, undoDay, understand, joinSpeech, cleanOps, applyOps, quickAnswer, rulesCover, yesterday, isSkip } from './assist.js';

import { setLang, tl } from './i18n.js';

const ctx = {
  tasks: [{ id: 't1', text: 'Англійська 1,5 год' }, { id: 't2', text: 'Подзвонити мамі' }],
  habits: [{ id: 'h1', n: 'Вода 2 л' }, { id: 'h2', n: 'Читання' }, { id: 'h3', n: '10 000 кроків' }, { id: 'h4', n: 'Медитація' }],
  date: '2026-12-16', goals: { week: [{ id: 'g1', text: 'Резюме' }], month: [], year: [] }, regular: [{ id: 'r1', wd: 0, text: 'Прибирання' }],
};
const E = { emo: [], tasks: [], habits: [], ops: [] };

const CASES = [
  ['спав сім годин, випив літр, настрій так собі, тривожно', { sleep: 7, water: 1, mood: 2, emo: ['тривога'] }],
  ['сон 8', { sleep: 8 }],
  ['насправді сон 8', { sleep: 8 }],
  ['Сон: 6,5', { sleep: 6.5 }],
  ['спала сім з половиною годин', { sleep: 7.5 }],
  ['випив півтора літри води', { water: 1.5 }],
  ['вода 2', { water: 2 }],
  ['випила пів літра', { water: 0.5 }],
  ['стрес 7, енергія 2', { stress: 7, energy: 2 }],
  ['енергія три і стрес на чотири', { energy: 3, stress: 4 }],
  ['Стрес: 12', { stress: 10 }],
  ['настрій чудовий', { mood: 0 }],
  ['настрій непоганий, спокійно', { mood: 1, emo: ['спокій'] }],
  ['настрій дуже поганий, сумно і самотньо', { mood: 4, emo: ['сум', 'самотність'] }],
  ['почуваюсь добре', { well: 1 }],
  ['застудився, температура', { well: 4 }],
  ['болить голова', { well: 3 }],
  ['не тривожно, спокійно', { emo: ['спокій'] }],
  ['сьогодні багато стресу', { emo: ['стрес'] }],
  ['день був чудовий, радий', { mood: 0, emo: ['радість'] }],
  ['всі звички', { habits: ['h1', 'h2', 'h3', 'h4'] }],
  ['зробив усі задачі', { tasks: ['t1', 't2'] }],
  ['читав і медитував', { habits: ['h2', 'h4'] }],
  ['подзвонив мамі', { tasks: ['t2'] }],
  ['думка дня: треба лягати раніше', { thought: 'треба лягати раніше' }],
  ['спав 6 годин. Думка дня — все буде добре', { sleep: 6, thought: 'все буде добре' }],
  ['slept 7 hours, drank 1.5 liters, mood so-so, anxious', { sleep: 7, water: 1.5, mood: 2, emo: ['тривога'] }],
  ['stress 8 and energy 2, feeling sick', { stress: 8, energy: 2, well: 4 }],
  ['ххх', {}],
];

describe('асистент: правила (фрази-приклади)', () => {
  for (const [text, want] of CASES) it(text, () => expect(clean(parseRules(text, ctx), ctx)).toEqual({ ...E, ...want }));
});

describe('асистент: відповідь ШІ і запис у день', () => {
  it('clean відкидає зайве й невірне', () => {
    expect(clean({ sleep: '8', water: 1.3, mood: 7, well: 2, emo: ['joy', 'тривога'], tasks: ['x', 't1'], habits: 'h1', thought: ' ', extra: 1 }, ctx))
      .toEqual({ ...E, water: 1.25, well: 2, emo: ['тривога'], tasks: ['t1'] });
    expect(clean(null, ctx)).toEqual(E);
  });
  it('число стресу — не емоція «стрес»; без числа емоція лишається', () => {
    expect(clean({ stress: 8, emo: ['втома', 'стрес'] }, ctx)).toEqual({ ...E, stress: 8, emo: ['втома'] });
    expect(clean({ emo: ['стрес'] }, ctx)).toEqual({ ...E, emo: ['стрес'] });
  });
  it('applyDay: поля, емоції без суперечностей, задачі, звички, думка', () => {
    const d = { tasks: [{ id: 't1', text: 'a', done: false }], emo: ['спокій'], thought: 'перша' };
    const got = applyDay(d, clean({ sleep: 7, mood: 2, emo: ['тривога'], tasks: ['t1'], habits: ['h2'], thought: 'друга' }, ctx));
    expect(got).toEqual(['sleep', 'mood', 'emo', 'tasks', 'habits', 'thought']);
    expect(d).toMatchObject({ sleep: 7, mood: 2, emo: ['тривога'], habits: { h2: true }, thought: 'перша\nдруга' });
    expect(d.tasks[0].done).toBe(true);
  });
  it('без Supabase — правила, why=off', async () => {
    const { r, why } = await understand('спав сім годин, випив літр, настрій так собі, тривожно', 'uk', ctx);
    expect(why).toBe('off');
    expect(r).toEqual({ ...E, sleep: 7, water: 1, mood: 2, emo: ['тривога'] });
  });
});

describe('асистент: голос', () => {
  const R = l => l.map(t => [{ transcript: t }]);
  it('склеює шматки фрази', () => expect(joinSpeech(R(['спав сім годин', ' випив літр']))).toBe('спав сім годин випив літр'));
  it('без дубля, коли Android повторює сказане', () => expect(joinSpeech(R(['спав сім', 'спав сім годин випив літр']))).toBe('спав сім годин випив літр'));
});

describe('асистент: зміни трекера (ops)', () => {
  it('cleanOps лишає лише правильні зміни', () => {
    expect(cleanOps([
      { op: 'add_goal', scope: 'month', text: ' Пробігти 50 км ' },
      { op: 'add_goal', scope: 'decade', text: 'x' },                 // невідома ціль
      { op: 'done_goal', scope: 'week', id: 'g1' }, { op: 'done_goal', scope: 'week', id: 'nope' },
      { op: 'add_habit', name: 'Біг', emoji: '🏃' }, { op: 'add_habit', name: 'читання' },   // така звичка вже є
      { op: 'del_habit', id: 'h4' }, { op: 'del_habit', id: 'zzz' },
      { op: 'add_regular', wd: 4, text: 'спортзал' }, { op: 'add_regular', wd: 9, text: 'x' },
      { op: 'del_regular', id: 'r1' },
      { op: 'add_task', date: '2026-12-18', text: 'Подзвонити бабусі' }, { op: 'add_task', date: '2030-01-01', text: 'далеко' }, { op: 'add_task', date: '2026-12-16', text: 'полити квіти', done: true },
      { op: 'drop_table' }, null,
    ], ctx)).toEqual([
      { op: 'add_goal', scope: 'month', text: 'Пробігти 50 км' }, { op: 'done_goal', scope: 'week', id: 'g1' },
      { op: 'add_habit', name: 'Біг', emoji: '🏃' }, { op: 'del_habit', id: 'h4' },
      { op: 'add_regular', wd: 4, text: 'Спортзал' }, { op: 'del_regular', id: 'r1' },
      { op: 'add_task', date: '2026-12-18', text: 'Подзвонити бабусі', done: false, rem: 0 }, { op: 'add_task', date: '2026-12-16', text: 'Полити квіти', done: true },
    ]);
    expect(cleanOps('x', ctx)).toEqual([]);
  });
  it('applyOps змінює стан у правильних місцях', () => {
    let i = 0; const id = () => 'n' + ++i;
    const n = { days: {}, weeks: { '2026-12-14': { goals: [{ id: 'g1', text: 'Резюме', done: false }] } },
      settings: { habits: [{ id: 'h4', e: '🧘', n: 'Медитація' }], regular: [{ id: 'r1', wd: 0, text: 'Прибирання' }] } };
    applyOps(n, [
      { op: 'add_goal', scope: 'week', text: 'A' }, { op: 'add_goal', scope: 'month', text: 'B' }, { op: 'add_goal', scope: 'year', text: 'C' },
      { op: 'done_goal', scope: 'week', id: 'g1' }, { op: 'add_habit', name: 'Біг', emoji: '🏃' }, { op: 'del_habit', id: 'h4' },
      { op: 'add_regular', wd: 4, text: 'Спортзал' }, { op: 'del_regular', id: 'r1' }, { op: 'add_task', date: '2026-12-18', text: 'Т', done: true },
    ], '2026-12-16', id);
    expect(n.weeks['2026-12-14'].goals).toEqual([{ id: 'g1', text: 'Резюме', done: true }, { id: 'n1', text: 'A', done: false }]);
    expect(n.weeks['2026-12-01'].mgoals[0].text).toBe('B');
    expect(n.weeks['2026-01-01'].ygoals[0].text).toBe('C');
    expect(n.settings.habits).toEqual([{ id: 'n4', e: '🏃', n: 'Біг' }]);
    expect(n.settings.regular).toEqual([{ id: 'n5', wd: 4, text: 'Спортзал' }]);
    expect(n.days['2026-12-18'].tasks).toEqual([{ id: 'n6', text: 'Т', done: true }]);
  });
});

describe('асистент: нові дії (перенести, звичка за інший день, норма)', () => {
  it('cleanOps пропускає лише правильні', () => {
    expect(cleanOps([
      { op: 'move_task', id: 't2', date: '2026-12-17' }, { op: 'move_task', id: 'нема', date: '2026-12-17' }, { op: 'move_task', id: 't1', date: '2026-12-16' },
      { op: 'habit_done', id: 'h2', date: '2026-12-15' }, { op: 'habit_done', id: 'h2', date: '2031-01-01' },
      { op: 'set_norm', key: 'sleep', value: 7.3 }, { op: 'set_norm', key: 'water', value: 9 }, { op: 'set_norm', key: 'mood', value: 2 },
    ], ctx)).toEqual([
      { op: 'move_task', id: 't2', date: '2026-12-17' }, { op: 'habit_done', id: 'h2', date: '2026-12-15' },
      { op: 'set_norm', key: 'sleep', value: 7.5 }, { op: 'set_norm', key: 'water', value: 4 },
    ]);
  });
  it('applyOps переносить задачу, відмічає звичку, змінює норму', () => {
    const n = { days: { '2026-12-16': { tasks: [{ id: 't2', text: 'Мамі', done: true }] } }, weeks: {}, settings: { habits: [], regular: [], norm: { sleep: 8, water: 2, stress: 5 } } };
    applyOps(n, [{ op: 'move_task', id: 't2', date: '2026-12-17' }, { op: 'habit_done', id: 'h2', date: '2026-12-15' }, { op: 'set_norm', key: 'sleep', value: 7 }], '2026-12-16', () => 'x');
    expect(n.days['2026-12-16'].tasks).toEqual([]);
    expect(n.days['2026-12-17'].tasks).toEqual([{ id: 't2', text: 'Мамі', done: false }]);
    expect(n.days['2026-12-15'].habits).toEqual({ h2: true });
    expect(n.settings.norm.sleep).toBe(7);
  });
});

describe('асистент: коротка відповідь на питання (без ШІ)', () => {
  it.each([
    ['sleep', 'сім', { sleep: 7 }], ['sleep', '6,5', { sleep: 6.5 }], ['water', 'півтора', { water: 1.5 }], ['stress', 'три', { stress: 3 }],
    ['energy', '4', { energy: 4 }], ['mood', 'так собі', { mood: 2 }], ['mood', 'чудово', { mood: 0 }], ['well', 'нездужаю', { well: 3 }],
    ['thought', 'Головне — висипатись', { thought: 'Головне — висипатись' }],
  ])('%s ← «%s»', (k, txt, want) => expect(quickAnswer(k, txt, ctx)).toMatchObject(want));
  it('незрозуміле або довге — до ШІ', () => {
    expect(quickAnswer('energy', 'так собі', ctx)).toBeNull();
    expect(quickAnswer('thought', 'насправді сон 8', ctx)).toBeNull();
    expect(quickAnswer('sleep', 'спав погано, бо сусіди шуміли всю ніч', ctx)).toBeNull();
  });
});

describe('асистент: відповідь на «ще бракує…» одним повідомленням', () => {
  it('правила знайшли все — без ШІ', () => expect(rulesCover(['stress', 'energy', 'well', 'thought'], 'стрес 3, енергія 4, самопочуття добре, думка — менше екрана', ctx))
    .toMatchObject({ stress: 3, energy: 4, well: 1, thought: 'менше екрана' }));
  it('чогось бракує — до ШІ', () => expect(rulesCover(['stress', 'mood'], 'стрес 3, а загалом було якось дивно', ctx)).toBeNull());
});

describe('асистент: без дублів', () => {
  it('та сама задача / ціль / регулярна двічі — додається один раз', () => {
    const n = { days: {}, weeks: {}, settings: { habits: [], regular: [], norm: {} } };
    const ops = [{ op: 'add_task', date: '2026-12-15', text: 'Читання книжки' }, { op: 'add_goal', scope: 'week', text: 'Прес' }, { op: 'add_regular', wd: 4, text: 'Спортзал' }];
    applyOps(n, ops, '2026-12-14', () => 'x'); applyOps(n, ops, '2026-12-14', () => 'y');
    expect(n.days['2026-12-15'].tasks).toHaveLength(1);
    expect(n.weeks['2026-12-14'].goals).toHaveLength(1);
    expect(n.settings.regular).toHaveLength(1);
  });
});

describe('асистент: «вчора теж читав» — без ШІ', () => {
  it('звичка за вчора', () => expect(yesterday('вчора теж читав', ctx)).toEqual([{ op: 'habit_done', id: 'h2', date: '2026-12-15' }]));
  it('сьогоднішнє не чіпає', () => expect(yesterday('сьогодні читав, а вчора медитував', ctx)).toEqual([{ op: 'habit_done', id: 'h4', date: '2026-12-15' }]));
  it('без «вчора» — нічого', () => expect(yesterday('читав пів години', ctx)).toEqual([]));
});

// 15.12: помилки, знайдені другим живим тестом
describe('асистент: заперечення, плани, чужі справи', () => {
  it.each([
    ['сьогодні не читав', {}], ['не встиг помедитувати', {}], ['англійську не зробив', {}], ['я не стресував', {}],
    ['хочу випити два літри води', {}], ['завтра подзвонити мамі', {}], ['вчора спав пʼять годин', {}], ['мама захворіла', {}],
    ['випив дві кави', {}], ['випив три склянки води', { water: 0.75 }], ['випив склянку води', { water: 0.25 }], ['почитав', { habits: ['h2'] }],
    ['настрій не погано', { mood: 1 }], ['настрій не дуже', { mood: 3 }], ['самопочуття не дуже добре', { well: 3 }],
  ])('«%s»', (txt, want) => expect(clean(parseRules(txt, ctx), ctx)).toEqual({ ...E, ...want }));
  it('«вчора не читав» — не відмічаємо', () => expect(yesterday('вчора не читав', ctx)).toEqual([]));
});
describe('асистент: прохання не стає думкою дня і не губиться', () => {
  it.each(['додай звичку біг', 'перенеси лабораторну на завтра', 'почитав', 'постав норму сну 8'])('думка ≠ «%s»', txt => expect(quickAnswer('thought', txt, ctx)).toBeNull());
  it('звичайна думка — думка', () => expect(quickAnswer('thought', 'все буде добре', ctx)).toMatchObject({ thought: 'все буде добре' }));
  it('поля + прохання — до ШІ', () => expect(rulesCover(['stress', 'energy'], 'стрес 3, енергія 4 і додай задачу купити хліб', ctx)).toBeNull());
  it.each(['пропусти', 'Не знаю.', 'ні', 'пропусти це', "не пам'ятаю", 'skip'])('пропуск: «%s»', txt => expect(isSkip(txt)).toBe(true));
  it.each(['пропустив тренування, стрес 5', 'далі пішов гуляти', 'не знаю, десь стрес 5'])('розповідь: «%s»', txt => expect(isSkip(txt)).toBe(false));
});
it('асистент: прибрати задачу дня', () => {
  expect(cleanOps([{ op: 'del_task', id: 't2' }, { op: 'del_task', id: 'чужа' }], ctx)).toEqual([{ op: 'del_task', id: 't2' }]);
  const n = { days: { [ctx.date]: { tasks: [{ id: 't1', text: 'а' }, { id: 't2', text: 'б' }] } }, weeks: {}, settings: {} };
  applyOps(n, [{ op: 'del_task', id: 't2' }], ctx.date, () => 'x');
  expect(n.days[ctx.date].tasks.map(x => x.id)).toEqual(['t1']);
});
it('асистент: «резюме закінчив» — виконана ціль, а не нова задача', () => {
  expect(cleanOps([{ op: 'add_task', date: ctx.date, text: 'резюме', done: true }], ctx)).toEqual([{ op: 'done_goal', scope: 'week', id: 'g1' }]);
  expect(cleanOps([{ op: 'add_task', date: ctx.date, text: 'резюме', done: false }], ctx)[0].op).toBe('add_task');
});
it('асистент: виконана задача, що вже є в дні, — відмічається, без дубля', () => {
  const n = { days: { [ctx.date]: { tasks: [{ id: 'a', text: 'Прибрати', done: false }] } }, weeks: {}, settings: {} };
  applyOps(n, [{ op: 'add_task', date: ctx.date, text: 'прибрати', done: true }], ctx.date, () => 'x');
  expect(n.days[ctx.date].tasks).toEqual([{ id: 'a', text: 'Прибрати', done: true }]);
});

// 15.12: запасні правила — усі 4 мови інтерфейсу
describe('асистент без ШІ: російська, італійська, англійська', () => {
  it.each(['uk', 'ru', 'en', 'it'])('приклад із «ще бракує…» мовою %s розбирається без ШІ', l => {
    setLang(l); const ex = tl('as_ex').join(', ').replace('…', 'x'); setLang('uk');
    expect(rulesCover(['sleep', 'water', 'stress', 'energy', 'mood', 'well', 'thought'], ex, ctx))
      .toMatchObject({ sleep: 7, water: 1.5, stress: 3, energy: 4, mood: 1, well: 2, thought: 'x' });
  });
  it.each([
    ['спал семь с половиной часов, выпил два стакана воды, настроение так себе', { sleep: 7.5, water: 0.5, mood: 2 }],
    ['не читал и хочу выпить два литра воды', {}], ['настроение не очень, тревожно', { mood: 3, emo: ['тривога'] }], ['вчера спал пять часов', {}],
    ['ho dormito sette ore e mezza, ho bevuto un litro e mezzo, umore buono', { sleep: 7.5, water: 1.5, mood: 1 }],
    ["ho bevuto due bicchieri d'acqua e due caffè", { water: 0.5 }], ['umore non male, sono stanco', { mood: 1, emo: ['втома'] }], ['ieri ho dormito cinque ore', {}],
    ['ho mal di testa', { well: 3 }], ['slept seven and a half hours, two glasses of water, mood not great', { sleep: 7.5, water: 0.5, mood: 3 }],
    ["I didn't sleep 8 hours", {}], ['two coffees', {}],
  ])('«%s»', (txt, want) => expect(clean(parseRules(txt, ctx), ctx)).toEqual({ ...E, ...want }));
});

it('асистент: неіснуюча дата чи дивний ключ від ШІ не проходять', () => {
  const c = { date: '2027-01-31', tasks: [], habits: [{ id: 'h', n: 'Читання' }], goals: {}, regular: [] };
  expect(clean({ ops: [{ op: 'add_task', date: '2027-02-30', text: 'x' }, { op: 'habit_done', id: 'h', date: '2027-00-10' }, { op: 'set_norm', key: '__proto__', value: 3 }] }, c).ops).toEqual([]);
});

// як диктують голосом і чим плутали правила (великий тест 16.12.2026): невірне гірше, ніж нічого
it.each([
  ['сон вісім годин вода два літри стрес три енергія чотири', { sleep: 8, water: 2, stress: 3, energy: 4 }],
  ['спав 7 годин випив 2 літри води стрес 3 енергія 4 настрій добре самопочуття добре', { sleep: 7, water: 2, stress: 3, energy: 4, mood: 1, well: 1 }],
  ['спал 7.5 выпил полтора литра стресс 4 энергия 3 настроение хорошее', { sleep: 7.5, water: 1.5, stress: 4, energy: 3, mood: 1 }],
  ['sonno 7 acqua 2 stress 4 energia 3 umore bene benessere bene', { sleep: 7, water: 2, stress: 4, energy: 3, mood: 1, well: 1 }],
  ['stress 3 energy 4', { stress: 3, energy: 4 }], ['енергія після сну 4', { energy: 4 }],
  ['спав 7 з половиною годин', { sleep: 7.5 }], ['slept 7 and a half hours', { sleep: 7.5 }], ['ho dormito 7 ore e mezza', { sleep: 7.5 }],
  ['спав шість сім годин', { sleep: 6 }], ['спав 30 хвилин', { sleep: 0.5 }], ['спав 7 год 30 хв', { sleep: 7.5 }], ['спав пів восьмої', {}],
  ['спав з 23 до 7', { sleep: 8 }], ['slept from 11 to 7', { sleep: 8 }], ['спала з 23:30 до 7', { sleep: 7.5 }],
  ['випив 500 мл води', { water: 0.5 }], ['drank 1500 ml of water', { water: 1.5 }],
  ['стрес високий', { stress: 8 }], ['енергія низька', { energy: 2 }], ['без стресу', {}], ['no stress', {}],
  ['голова не болить', {}], ['настрій ні добрий ні поганий', {}], ['not bad mood', { mood: 1 }], ['non sono triste', {}],
])('правила: «%s»', (text, want) => expect(clean(parseRules(text, ctx), ctx)).toEqual({ ...E, ...want }));

it('«Скасувати» не чіпає доданого пізніше', () => {
  const d = { tasks: [{ id: 'a', done: false }], habits: {}, sleep: 6, thought: '' }, prev = structuredClone(d), r = { sleep: 7, emo: [], tasks: ['a'], habits: ['h'], thought: 'Перша' };
  const keys = applyDay(d, r); d.tasks.push({ id: 'b', done: true }); d.habits.x = true; d.thought += '\nДруга';
  undoDay(d, r, prev, keys);
  expect(d).toEqual({ tasks: [{ id: 'a', done: false }, { id: 'b', done: true }], habits: { h: false, x: true }, sleep: 6, thought: 'Друга' });
});

// «нагадай через дві години»: ШІ буває дає лише rem: 120 без часу — рахуємо час від «зараз»
it.each([[120, '2026-12-17T12:00', '2026-12-17', '14:00'], [15, '2026-12-17T09:50', '2026-12-17', '10:05'], [120, '2026-12-17T23:10', '2026-12-18', '01:10']])('через %i хв від %s', (rem, now, date, at) =>
  expect(cleanOps([{ op: 'add_task', date: '2026-12-17', text: 'Винести сміття', at: null, rem }], { date: '2026-12-17', now, tasks: [], habits: [] })).toEqual([{ op: 'add_task', date, text: 'Винести сміття', done: false, at, rem: 0 }]));
it('на інший день без часу — як було', () => expect(cleanOps([{ op: 'add_task', date: '2026-12-20', text: 'Банк', at: null, rem: 60 }], { date: '2026-12-17', now: '2026-12-17T12:00', tasks: [], habits: [] })[0].date).toBe('2026-12-20'));
