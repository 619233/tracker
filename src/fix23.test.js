// Помилки з живої перевірки 23.12: мова відповіді, повтори в думці дня, зайве самопочуття, обривок питання
import { describe, it, expect, vi } from 'vitest';
vi.mock('./sync.js', () => ({ sb: null }));
import { tidy } from './assist.js';
import { cleanReply, sameLang, noInvent, speaks, fitNothing, warmUp } from './talk.js';
import { tIn } from './i18n.js';
import { CASES } from '../tools/ai-test/run.js';

const D = '2026-12-23', ctx = { date: D, tasks: [{ id: 't1', text: 'Дописати звіт' }], habits: [{ id: 'h1', n: 'Читання' }, { id: 'h2', n: 'Прогулянка' }] };
const R = x => ({ emo: [], tasks: [], habits: [], ops: [], ...x }), did = text => ({ op: 'add_task', date: D, text, done: true });

describe('мова відповіді', () => {
  const UK = 'Але ж хліб куплено, і читання сьогодні теж було. Це точно не «нічого». Як ти почуваєшся зараз?';
  it('на англійську — не українською', () => expect(sameLang(UK, 'did nothing today', 'en')).toBeNull());
  it('чужі лише окремі речення — прибираємо їх', () => expect(sameLang('Це був гарний день. How are you feeling?', 'did nothing today', 'en')).toBe('How are you feeling?'));
  it('українська ↔ російська, англійська ↔ італійська', () => {
    expect(sameLang('Здорово, что ты это сделала. Как ты сейчас?', 'сьогодні я прибрала і зварила суп', 'uk')).toBeNull();
    expect(sameLang('How are you feeling today?', 'oggi non ho fatto niente', 'it')).toBeNull();
  });
  it.each([[UK, 'та нічого сьогодні не зробила', 'uk'], ['Молоко куплено, и прогулка была — это уже не «ничего». Как ты сейчас?', 'ничего сегодня не сделала', 'ru'], ['Che divertimento! Qual è stato il momento più esilarante?', 'sì, ho riso tanto con mia sorella', 'it'],
    ['I hear you. How did "Подзвонити мамі" go?', 'not much, just tired', 'en'], ['Добраніч, спокійного сну 🌙', 'ладно я вже спати', 'uk'], ['Чудово! 😊', 'ok', 'uk'],
    ['Sounds good! How was the walk?', 'went for a walk today', 'uk'], ['Гарно! Як пройшла прогулянка?', 'went for a walk today', 'uk'], ['Получилось ли Подзвонити мамі?', 'сегодня всё хорошо', 'ru'], ['Як минуло «What is love»?', 'дивилась фільм', 'uk']])('своя мова лишається: %s', (x, u, l) => expect(sameLang(x, u, l)).toBe(x));
  it('порожнє', () => expect(sameLang(null, 'x', 'uk')).toBeNull());
});

describe('думка дня без повторів', () => {
  const th = (thought, x) => tidy(R({ thought, ...x }), 'з мамою чай пили', ctx).thought;
  it('те саме вже в задачах', () => {
    expect(th('З мамою чай пили і дивились старі фото', { ops: [did('Пили з мамою чай і дивились старі фото')] })).toBeUndefined();
    expect(th('З мамою чай пили і дивились старі фото', { ops: [did('Пити чай з мамою і дивитись старі фото')] })).toBeUndefined();
    expect(th('Їли морозиво', { ops: [did('Їсти морозиво')] })).toBeUndefined();
    expect(th('дописав звіт', { tasks: ['t1'] })).toBeUndefined();
    expect(th('Ho finito un libro', { habits: ['h1'] })).toBeUndefined();
  });
  it('повтор — лише перше речення, решта лишається', () => expect(th('Дописав звіт. Мама розповіла смішну історію.', { tasks: ['t1'] })).toBe('Мама розповіла смішну історію.'));
  it('нове не губиться', () => {
    expect(th('з мамою чай пили, плакала', { ops: [did('Пити чай з мамою')] })).toBe('з мамою чай пили, плакала');
    expect(th('Посварилась з сестрою, але потім помирились', { ops: [did('Пропилососила')] })).toBe('Посварилась з сестрою, але потім помирились');
    expect(th('книга про війну дуже зворушила, плакала весь вечір', { habits: ['h1'] })).toBe('книга про війну дуже зворушила, плакала весь вечір');
    expect(th('дописав звіт', {})).toBe('дописав звіт');
    expect(th('ресторан з подругою', { ops: [{ op: 'add_task', date: '2026-12-24', text: 'Ресторан з подругою', done: false }] })).toBe('ресторан з подругою');
  });
});

describe('самопочуття — лише якщо про нього сказано', () => {
  const w = (text, well = 3) => tidy(R({ mood: 4, well }), text, ctx).well;
  it.each(['жахливий день, стрес девʼять, все валиться з рук', 'грустно сегодня, ничего не хочется', 'awful day', 'сильний стрес, жах', 'giornata orribile, sono triste'])('ні: %s', x => expect(w(x)).toBeUndefined());
  it.each(['голова болить', 'втомився, але задоволений', 'я устал', 'so tired', 'sono stanca', 'температура і нежить', 'Самопочуття: так собі', 'почуваюсь погано', 'спина ниет', 'нудить зранку', 'мене знобить', 'ho la febbre', 'my back aches', 'не виспалась і голова важка', 'немає сил', 'нет сил'])('так: %s', x => expect(w(x)).toBe(3));
  it('середнє теж не вигадуємо', () => expect(w('грустно сегодня, ничего не хочется', 2)).toBeUndefined());
  it.each(['Як ти себе почуваєш?', 'Как ты себя чувствуешь?', 'How are you feeling?', 'Come ti senti adesso?'])('відповідь на «%s» лишається', said => expect(tidy(R({ well: 3 }), 'погано', { ...ctx, said }).well).toBe(3));
  it('питання про самопочуття не виправдовує довгу розповідь', () => expect(tidy(R({ well: 3 }), 'stress nine, awful day, wrote the report', { ...ctx, said: 'How are you feeling?' }).well).toBeUndefined());
  it('добре самопочуття не чіпаємо', () => expect(w('чудовий день', 0)).toBe(0));
});

describe('обривок питання', () => {
  it('«Який … день.» прибирає', () => expect(cleanReply('Це дуже виснажливо. Який сьогодні був довгий день. Як ти?')).toBe('Це дуже виснажливо. Як ти?'));
  it.each(['Який гарний вечір!', 'Яка краса.', 'Який був чай?', 'Che bella giornata.', 'Якщо хочеш, розкажи більше про це.', 'Как хорошо, что вы'.slice(0, 16) + '.'])('не чіпає: %s', x => expect(cleanReply(x)).toBe(x));
});

describe('справа, що є звичкою, відмічає звичку', () => {
  const go = (text, x, c = ctx) => tidy(R({ ops: [did(text)], ...x }), text, c);
  it.each([['Camminare tanto', 'h2'], ['Погуляли', 'h2'], ['Went for a walk', 'h2'], ['Вигуляти собаку', 'h2'], ['Прогулялась', 'h2'], ['Почитала', 'h1'], ['Leggere', 'h1']])('%s', (x, id) => { const r = go(x); expect(r.habits).toEqual([id]); expect(r.ops).toEqual([]); });
  it('уже відмічена — без дубля; подробиці йдуть у думку', () => {
    const r = go('Гуляли з подругою в старому парку', { habits: ['h2'] }); expect(r.habits).toEqual(['h2']); expect(r.ops).toEqual([]); expect(r.thought).toBe('Гуляли з подругою в старому парку');
  });
  it('не звичка — лишається справою', () => {
    for (const x of ['Купити книгу', 'Rifare il letto', 'Зварити суп', 'Get ready for the trip']) { const r = go(x); expect(r.ops, x).toHaveLength(1); expect(r.habits).toEqual([]); }
    expect(go('Погуляли', {}, { ...ctx, habits: [{ id: 'h9', n: 'Прогулянка 5 км' }] }).ops).toHaveLength(1);
    expect(tidy(R({ ops: [{ op: 'add_task', date: '2026-12-24', text: 'Погуляти', done: false }] }), 'завтра погуляти', ctx).ops).toHaveLength(1);
  });
});

describe('ШІ не додумує', () => {
  const Z = 'сьогодні зробила зарядку, а ввечері посварилась з братом';
  it('справжній випадок: «зранку»', () => expect(noInvent('Зарядка зранку — це чудовий початок дня. Проте конфлікти з близькими завжди вибивають із колії.', Z)).toBe('Конфлікти з близькими завжди вибивають із колії.'));
  it.each([['День выдался тяжелым и совсем без сил. Хочешь поговорить?', 'грустно сегодня', 'Хочешь поговорить?'], ['Теплий вечір із мамою за чаєм. Які спогади зігріли?', 'з мамою чай пили', 'Які спогади зігріли?'],
    ['A nice walk this morning! How was it?', 'went for a walk', 'A nice walk! How was it?'], ['Bella passeggiata stamattina. Com’era?', 'ho camminato', 'Com’era?'], ['Гарно погуляли з подругою! Що далі?', 'погуляла', 'Що далі?'], ['Утром зарядка — здорово.', 'сделала зарядку', 'Зарядка — здорово.']])('%s', (x, u, w) => expect(noInvent(x, u)).toBe(w));
  it.each([['Зарядка зранку — клас!', 'зранку зробила зарядку'], ['Гарний вечір з братом.', 'ввечері балакали з братом'], ['Як плануєш провести вечір?', 'сон 7'], ['Гарного вечора!', 'сон 7'], ['Спокойной ночи!', 'пойду спать'], ['Добраніч, спокійного сну 🌙', 'я спати'], ['Шкода, що втома не минає.', 'я втомилась'], ['Ти виглядаєш втомленим.', 'дописав звіт, втомився'],
    ['Другий день поспіль суп!', 'зварила суп'], ['Мама, мабуть, зраділа!', 'подзвонила мамі'], ['How was the walk with your mom?', 'walked with my mother'], ['Buona serata!', 'ho letto'], ['Хорошая ночь — восемь часов сна.', 'спала восемь часов ночью']])('не чіпає: %s', (x, u) => expect(noInvent(x, u)).toBe(x));
  it('знає про день: вчорашній план чи минула перемога — не вигадка', () => expect(noInvent('Чудово, що вдалося подзвонити мамі.', 'так {"text":"Подзвонити мамі"}')).toBe('Чудово, що вдалося подзвонити мамі.'));
  it('порожнє', () => expect(noInvent(null, 'x')).toBeNull());
});

describe('запасний текст — мовою людини', () => {
  it.each([['did nothing today', 'uk', 'en'], ['did nothing today', 'en', 'en'], ['oggi non ho fatto niente', 'en', 'it'], ['ничего сегодня не сделала', 'uk', 'ru'], ['нічого не зробила', 'uk', 'uk'], ['нічого не зробила', 'en', 'uk'], ['ничего', 'ru', 'ru'], ['ок 👍', 'it', 'uk'], ['8', 'it', 'it'], ['', 'ru', 'ru']])('%s (застосунок %s) → %s', (x, l, w) => expect(speaks(x, l)).toBe(w));
  it('текст саме тією мовою', () => { expect(tIn('en', 'as_did', 'Buy bread')).toMatch(/^Still, today already has: Buy bread\./); expect(tIn('it', 'as_quiet')).toMatch(/\?$/); });
  it('відповідь зникла повністю — тепла заміна, а не сухий список', () => {
    const f = (r, did) => fitNothing(r, 'did nothing today', did, (l, alone) => `${l || '—'}|${alone}`);
    expect(f(null, ['Buy bread'])).toBe('Buy bread|true');
    expect(f(null, [])).toBe('—|true');
    expect(f('Days like this happen. How are you?', ['Buy bread'])).toBe('Days like this happen. Buy bread|false How are you?');
    expect(f('Days like this happen.', [])).toBe('Days like this happen.');
  });
});

describe('емоції — лише ті, про які сказано', () => {
  const e = (text, emo, c = ctx) => tidy(R({ emo }), text, c).emo;
  it('справжній випадок: сварка — не злість', () => expect(e('сьогодні зробила зарядку, а ввечері посварилась з братом', ['злість'])).toEqual([]));
  it.each([['поссорилась с мамой', ['злість', 'сум']], ['had a fight with my brother', ['злість']], ['ho litigato con mio fratello', ['злість', 'сум']], ['завтра іспит', ['тривога']], ['з мамою чай пили', ['спокій', 'радість']], ['купила сумку', ['сум']], ['народився 5 лютого', ['злість']]])('ні: %s', (x, l) => expect(e(x, l)).toEqual([]));
  it.each([['посварилась з братом, досі злюсь', ['злість']], ['брат мене вибісив', ['злість']], ['я так разозлилась', ['злість']], ['my brother made me so mad', ['злість']], ['che rabbia, ho litigato', ['злість']], ['весь вечір плакала', ['сум']], ['i cried all evening', ['сум']], ['боюсь завтрашнього іспиту', ['тривога']], ['ho paura dell’esame', ['тривога']],
    ['знову не виспалась', ['втома']], ['сил нет вообще', ['втома']], ['completely drained', ['втома']], ['я щаслива', ['радість']], ['дякую мамі за допомогу', ['вдячність']], ['feeling alone', ['самотність']], ['я вся на нервах', ['тривога']], ['мене все дратує і сумно', ['злість', 'сум']]])('так: %s', (x, l) => expect(e(x, l)).toEqual(l));
  it('коротка відповідь на питання асистента про почуття', () => {
    expect(e('так, дуже', ['злість'], { ...ctx, said: 'Ти досі злишся на брата?' })).toEqual(['злість']);
    expect(e('сьогодні ввечері ми ще довго гуляли', ['злість'], { ...ctx, said: 'Ти досі злишся на брата?' })).toEqual([]);
  });
  it('усі фрази живої перевірки з емоціями їх зберігають', () => { const l = CASES.filter(c => c[4]?.emo); expect(l.length).toBeGreaterThan(8); for (const [, x, , , d] of l) expect(e(x, d.emo), x).toEqual(d.emo); });
  it('і у відповіді злості не приписуємо', () => {
    expect(noInvent('Розумію твою злість. Що сталося?', 'посварилась з братом')).toBe('Що сталося?');
    expect(noInvent('Розумію твою злість. Що сталося?', 'посварилась, дуже злюсь')).toBe('Розумію твою злість. Що сталося?');
  });
});

describe('відповідь не лишається самим питанням', () => {
  it.each([['Гарно, що ввечері вдалося почитати. Яка книга?', 'почитала', 'Гарно, що вдалося почитати. Яка книга?'], ['Stretching this morning is great. How was it?', 'did some stretching', 'Stretching is great. How was it?'], ['Вранці, мабуть, було гарно гуляти!', 'гуляла', 'Мабуть, було гарно гуляти!'],
    ['Хорошо, что получилось погулять вечером.', 'гуляла', 'Хорошо, что получилось погулять.'], ['Che bello leggere stasera. Che libro?', 'ho letto', 'Che bello leggere. Che libro?'], ['Пізно ввечері прибирати — це сила волі.', 'прибрала', 'Прибирати — це сила волі.']])('зайве слово прибираємо, речення лишається: %s', (x, u, w) => expect(noInvent(x, u)).toBe(w));
  it.each([['Наслаждайся этим тёплым вечером. Как мама?', 'пили чай с мамой', 'Как мама?'], ['І вранці, і ввечері — молодець. Як ти?', 'гуляла', 'Як ти?'], ['Ввечері втомлена. Як ти?', 'гуляла', 'Як ти?'], ['Зарядка — чудовий початок дня. Як ти?', 'зробила зарядку', 'Як ти?']])('не виходить чисто — прибираємо речення: %s', (x, u, w) => expect(noInvent(x, u)).toBe(w));
  it('сказане людиною не чіпаємо', () => expect(noInvent('Зарядка — чудовий початок дня.', 'прокинулась о сьомій, зробила зарядку')).toBe('Зарядка — чудовий початок дня.'));
  it('після слів про сон «початок дня» — не вигадка', () => expect(noInvent('Eight hours of sleep is a solid start to the day.', 'slept eight hours')).toBe('Eight hours of sleep is a solid start to the day.'));
  const Z = 'Розумію, це непросто.';
  it('справжні випадки: співчуття чи тепло повертаємо', () => {
    const a = 'Сварений з братом вечір — це важко, і злоститися зараз цілком нормально. Про що був той конфлікт?';
    expect(warmUp(noInvent(a, 'посварилась з братом, досі злюсь'), a, Z)).toBe('Розумію, це непросто. Про що був той конфлікт?');
    expect(warmUp('Які спогади? 😊', 'Теплий вечір. Які спогади? 😊', 'Дякую.')).toBe('Дякую. Які спогади? 😊');
  });
  it('не додаємо, коли є тепле речення, коли ШІ сам лише питав або коли немає нічого', () => {
    expect(warmUp('Гарно! Як ти?', 'Гарно! Теплий вечір. Як ти?', Z)).toBe('Гарно! Як ти?');
    expect(warmUp('Як ти?', 'Як ти?', Z)).toBe('Як ти?'); expect(warmUp(null, 'Теплий вечір.', Z)).toBeNull();
  });
});
