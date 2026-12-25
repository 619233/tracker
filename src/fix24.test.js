import { readFileSync } from 'node:fs';
// Правки після тесту 24.12 у справжньому акаунті: похвала з даних, порада, підсумок, питання через раз, думка дня за згодою, мова за замовчуванням
import { describe, it, expect, vi, afterEach } from 'vitest';
vi.mock('./sync.js', () => ({ sb: null }));
import { noRetell, phoneNight, screenPain, braveAt, noWish, fitReply, wantOf, isLong, dayNow, dayWins, praised, askLess, fitWant, noFluff, noOrphan, ownTip, noCount, kindly, cleanTalk, gentle, noInvent, sameLang, speaks } from './talk.js';
import { tidy, askedThought, noList, clean, isRow, hardText, noNap, noOldRow, freshThought, keepWater } from './assist.js';
import { factText } from './i18n.js';
import { langFor } from './store.js';
import { noGuess, genderOf } from './gender.js';

const D = '2026-12-24', H = ['Читання', 'Рух', 'Вода 2 л', 'Сон до 23', 'Англійська', 'Прогулянка', 'Без цукру'].map((n, i) => ({ id: 'h' + i, n }));
const S = d => ({ settings: { habits: H, norm: { sleep: 8, water: 2, stress: 5 } }, days: { [D]: d } }), three = { h0: true, h1: true, h5: true };

describe('чого просить людина', () => {
  it.each(['дай одну пораду', 'Порадь щось на завтра', 'що порадиш?', 'дай мені, будь ласка, пораду', 'посоветуй что-нибудь', 'дай один совет', 'give me one piece of advice', 'any advice?', 'what should I do?', 'dammi un consiglio', 'cosa mi consigli?'])('порада: %s', x => expect(wantOf(x)).toBe('advice'));
  it.each(['підсумуй мій день', 'зроби підсумок дня', 'який підсумок?', 'подведи итог дня', 'sum up my day', 'give me a summary', 'riassumi la giornata', 'fammi un riassunto'])('підсумок: %s', x => expect(wantOf(x)).toBe('summary'));
  it.each(['подруга порадила книгу', 'начальник дал совет', 'я порадувала маму', 'my friend gave me advice', 'сон 7 стрес 3', 'підсумки кварталу здала', 'мама дала пораду', 'mi ha dato un consiglio'])('просто розповідь: %s', x => expect(wantOf(x)).toBeNull());
  it('довга розповідь', () => { expect(isLong('сон 7')).toBe(false); expect(isLong('спала добре, потім поїхала в центр '.repeat(10))).toBe(true); });
});

describe('похвала — конкретне з даних', () => {
  const line = (d, keys, l = 'uk') => dayWins(S(d), d, keys).map(x => factText(l, x));
  it('3 звички з 7 і норма води', () => expect(line({ habits: three, water: 2 }, ['habits', 'water'])).toEqual(['3 звички з 7', 'норма води']));
  it('лише те, що змінила ця розповідь', () => expect(line({ habits: three, water: 2 }, ['water'])).toEqual(['норма води']));
  it('до норми не дотягнуто або звичка одна — мовчимо', () => expect(line({ habits: { h0: true }, water: 1, sleep: 5 }, ['habits', 'water', 'sleep'])).toEqual([]));
  it('видалену звичку не рахуємо', () => expect(line({ habits: { zz: true, h0: true } }, ['habits'])).toEqual([]));
  it('відмінки 4 мовами', () => {
    expect(line({ habits: Object.fromEntries(H.slice(0, 5).map(h => [h.id, true])) }, ['habits'])).toEqual(['5 звичок з 7']);
    expect(line({ habits: three }, ['habits'], 'ru')).toEqual(['3 привычки из 7']); expect(line({ habits: three }, ['habits'], 'en')).toEqual(['3 of 7 habits']); expect(line({ habits: three }, ['habits'], 'it')).toEqual(['3 abitudini su 7']);
  });
  it('стає перед питанням, а якщо норму вже названо — не повторюється', () => {
    expect(praised('Насичений день. Як суп?', 'Уже 3 з 7.')).toBe('Насичений день. Уже 3 з 7. Як суп?');
    expect(praised('Насичений день.', 'Уже 3 з 7.')).toBe('Насичений день. Уже 3 з 7.');
    expect(praised('3 звички з 7 — сильно.', 'Уже 3 з 7.')).toBe('3 звички з 7 — сильно.');
    expect(praised('Гарно.', '')).toBe('Гарно.');
  });
});

describe('день для ШІ — з рахунком і нормами', () => {
  it('скільки зроблено й що лишилось', () => expect(dayNow(S({ habits: three, water: 1, tasks: [{ id: 'a', text: 'Звіт', done: false }] }), D)).toMatchObject({ water: 1, habits: ['Читання', 'Рух', 'Прогулянка'], habits_done: '3 / 7', habits_left: ['Вода 2 л', 'Сон до 23', 'Англійська', 'Без цукру'], tasks_left: ['Звіт'], norm: { water: 2 } }));
});

describe('питання — не в кожній відповіді', () => {
  it('після питання — без питання', () => expect(askLess('Гарно. А що далі?', true)).toBe('Гарно.'));
  it('перше питання лишається', () => expect(askLess('Гарно. А що далі?', false)).toBe('Гарно. А що далі?'));
  it('саме питання лишаємо: порожньої відповіді не буває', () => expect(askLess('А що далі?', true)).toBe('А що далі?'));
});

describe('порада й підсумок', () => {
  it('на пораду — без зустрічного питання', () => expect(fitWant('Випий склянку води зараз. А як ти спиш?')).toBe('Випий склянку води зараз.'));
  it('саме питання — не порада', () => expect(fitWant('А що тебе турбує?')).toBeNull());
});

describe('думка дня', () => {
  it.each(['думка дня: сварка нічого не варта', 'запиши в думку, що мама права', 'мысль дня — отдыхать', 'thought of the day: rest', 'pensiero del giorno: riposo'])('сама просить записати: %s', x => expect(askedThought(x)).toBe(true));
  it.each(['посварилась з братом, досі злюсь', 'I thought it was fine', 'я думаю, все добре'])('не просить: %s', x => expect(askedThought(x)).toBe(false));
  it('перелік чисел і станів — не думка', () => {
    const th = (text, thought) => tidy({ emo: [], tasks: [], habits: [], ops: [], sleep: 7, thought }, text, { date: D, tasks: [], habits: [] }).thought;
    expect(th('сон 7, трохи втомлена', 'Сон 7 годин і трохи втоми')).toBeUndefined();
    expect(th('сон 7, бабуся приїхала', 'Сон 7 годин і трохи втоми. Бабуся приїхала.')).toBe('Бабуся приїхала.');
    expect(th('думка дня: сон 8 годин', 'Сон 8 годин')).toBe('Сон 8 годин');
  });
  it('і у відповіді таких речень немає, якщо є інші', () => {
    expect(noList('Сон 7 годин і трохи втоми. Сьогодні можна лягти раніше.')).toBe('Сьогодні можна лягти раніше.');
    expect(noList('Сон 7 годин і трохи втоми.')).toBe('Сон 7 годин і трохи втоми.');
    expect(noList('Норма води є. Гарний темп!')).toBe('Норма води є. Гарний темп!'); expect(noList(null)).toBeNull();
  });
});

// справжні відповіді живого ШІ 24.12
describe('зайве у відповідях ШІ', () => {
  it.each([
    ['Ти сьогодні добре попрацювала: прочитала, погуляла і зробила зарядку. Після такого дня втома зрозуміла.', 'Після такого дня втома зрозуміла.'],
    ['Feeling good is a nice boost. Keep up the habit streak!', 'Feeling good is a nice boost.'],
    ['Чудово, що бабуся надихає! Спробуй щось нове, наприклад, танцювати, щоб відчути ту енергію.', 'Чудово, що бабуся надихає!'],
    ['Звучить смачно! Якщо потрібен рецепт, можу поділитися простим способом.', 'Звучить смачно!'],
    ['Хороший вечер. Попробуй завтра отдохнуть.', 'Хороший вечер.'], ['Bella serata. Continua così!', 'Bella serata.']])('%s', (a, b) => expect(noFluff(a)).toBe(b));
  it('саме зайве — нічого, застосунок скаже своє', () => expect(noFluff('Так тримати!')).toBeNull());
  it('пораду звернутися по допомогу не чіпаємо', () => { const x = 'Ти не один. Спробуй зателефонувати близькій людині.'; expect(noFluff(x)).toBe(x); const y = 'You are not alone. Try to call someone you trust.'; expect(noFluff(y)).toBe(y); });
  it('звичайні слова лишаються', () => { const x = 'Прогулянка в обід — хороша ідея. Можу уявити, як це смішно.'; expect(noFluff(x)).toBe(x); expect(noFluff(null)).toBeNull(); });
  it('порада — одна, без довеска', () => {
    expect(fitWant('Спробуй перед сном коротку медитацію, бо сьогодні стрес 6. Це просте завдання з твоїх залишкових звичок.')).toBe('Спробуй перед сном коротку медитацію, бо сьогодні стрес 6.');
    expect(fitWant('Води поки 1 літр із 2. Постав склянку біля ліжка.')).toBe('Води поки 1 літр із 2. Постав склянку біля ліжка.');
  });
});

describe('порожня порада й питання без початку', () => {
  it.each(['Звичайно, ось моя порада.', 'Конечно, вот мой совет:', "Sure, here's my advice.", 'Certo, ecco un consiglio!'])('%s — не порада', x => expect(fitWant(x)).toBeNull());
  it('своя порада — з даних дня', () => {
    expect(ownTip(S({}), { water: 1, sleep: 5 })).toEqual(['as_tip_water', 1, 2]); expect(ownTip(S({}), { water: 2, sleep: 7 })).toEqual(['as_tip_sleep', 7, 8]);
    expect(ownTip(S({}), { habits: { h0: true } })).toEqual(['as_tip_habit', 'Рух']); expect(ownTip({ settings: { habits: [], norm: { sleep: 8, water: 2 } } }, {})).toEqual(['as_tip_rest']);
  });
  it('питання про прибране речення зникає, інші лишаються', () => {
    const b = 'Шкода, що так сталося. Сподіваюся, ви швидко порозумієтеся. Як плануєш це зробити?';
    expect(noOrphan('Шкода, що так сталося. Як плануєш це зробити?', b)).toBe('Шкода, що так сталося.'); expect(noOrphan(b, b)).toBe(b);
    expect(noOrphan('Гарно. Як вийшов пиріг?', 'Гарно. Ви класні. Як вийшов пиріг?')).toBe('Гарно. Як вийшов пиріг?'); expect(noOrphan(null, b)).toBeNull();
    expect(noOrphan('Stretching is great. How was it?', 'Stretching this morning is great. How was it?')).toBe('Stretching is great. How was it?');   // речення лише скорочено
  });
});

// Людина не просить похвали, поради чи жалю — лише розповідає. Потребу (need) розуміє ШІ, а код не має йому заважати й не має радити невчасно
describe('потреба без прохань', () => {
  const tip = 'Третя така ніч поспіль, звісно, що вдень як у тумані. Спробуй сьогодні лишити телефон на кухні.', C = { tasks: [], habits: [] };
  it('need приймаємо лише відомий', () => { expect(clean({ need: 'advice' }, C).need).toBe('advice'); expect(clean({ need: 'x' }, C).need).toBeUndefined(); expect(cleanTalk({ reply: 'Ох.', need: 'support' }, []).need).toBe('support'); });
  it('порада лишається, коли потрібна саме вона, навіть якщо людина втомлена', () => {
    expect(noFluff(tip, 'advice')).toBe(tip); expect(gentle(tip, 'знову спала чотири години, вдень як зомбі', true, 'Хочеш розповісти?', 'advice')).toBe(tip);
  });
  it.each(['support', 'listen', 'praise', undefined])('%s — без порад', n => expect(noFluff(tip, n)).toBe('Третя така ніч поспіль, звісно, що вдень як у тумані.'));
  it.each(['Завтра непростий день. Як плануєш розпочати підготовку сьогодні?', 'Завтра непростий день. How do you plan to start?'])('проблему не повертаємо питанням: %s', x => expect(noFluff(x, 'advice')).toBe('Завтра непростий день.'));
  it('послуг не пропонуємо', () => expect(noFluff('Свята без людей поруч — це тоскно. Якщо захочеш, можу підняти настрій розмовою чи порадою.', 'support')).toBe('Свята без людей поруч — це тоскно.'));
  it('не «соромно» і не «плачати»', () => { expect(kindly('Соромно, що так вийшло з іспитом. Плачати пів дня — важко.')).toBe('Прикро, що так вийшло з іспитом. Плакати пів дня — важко.'); expect(kindly('Стыдно, что так вышло.')).toBe('Обидно, что так вышло.'); expect(kindly('Мені було соромно за нього.')).toBe('Мені було соромно за нього.'); });
  it.each(['сьогодні завалила іспит, проплакала пів дня', 'провалила экзамен', 'I failed the exam', 'посварилась з хлопцем'])('важке видно зі слів: %s', x => expect(hardText(x)).toBe(true));
  it('порада без вигаданої лічби', () => {
    expect(noCount('Спробуй завтра читати 15 хвилин, щоб завершити 3 звички з 7.')).toBe('Спробуй завтра читати 15 хвилин.'); expect(noCount('Почитай перед сном, щоб швидше заснути.')).toBe('Почитай перед сном, щоб швидше заснути.'); expect(noCount(null)).toBeNull();
  });
  it('після сварки — про сварку', () => { expect(isRow('посварилась з хлопцем через дурницю')).toBe(true); expect(ownTip(S({}), {}, true)).toEqual(['as_tip_row']); });
  const st = (text, stress, said) => tidy({ emo: [], tasks: [], habits: [], ops: [], stress }, text, { date: D, tasks: [], habits: [], said }).stress;
  it.each([['спала сім годин, на роботі трохи понервувала, але все здала', 2], ['немного понервничала', 3], ['a bit nervous today', 3]])('стрес не додумуємо: %s', (x, n) => expect(st(x, n)).toBeUndefined());
  it.each([['стрес шість', 6], ['high stress', 8], ['агресія сьогодні на чотири', 4]])('названий лишаємо: %s', (x, n) => expect(st(x, n)).toBe(n));
  it('відповідь на питання про стрес', () => expect(st('десь на шістку, енергії три, настрій нормальний', 6, 'Ще бракує: стрес, енергія, настрій')).toBe(6));
  it('«не знаю, з чого почати» — не думка дня', () => { const r = { emo: [], tasks: [], habits: [], ops: [], thought: 'Я навіть не знаю, з чого почати. Бабуся показувала фото.' }; expect(tidy(r, 'я навіть не знаю з чого почати бабуся показувала фото', { date: D, tasks: [], habits: [] }).thought).toBe('Бабуся показувала фото.'); });
});

describe('живі розповіді 24.12, функція v48', () => {
  it('співчуття про чужий вчинок лишається', () => { const x = 'Шкода, що інструктор так вчинив і ти знову не склала водіння. Це дуже розчаровує.'; expect(noGuess(x, 'не склала водіння втретє, інструктор ще й накричав при всіх')).toBe(x); });
  it('«я уже одетая стояла» — рід видно, співчуття лишається', () => { const x = 'Жаль, что подруга снова отменила встречу, когда ты уже была готова.'; expect(noGuess(x, 'подруга опять отменила встречу в последний момент, я уже одетая стояла')).toBe(x); });
  it('план на завтра, а людині важко — відповідь видно; просто план — лише картка', () => { const r = need => ({ reply: 'Почни з одного слайда.', ops: [{ op: 'add_task' }], need }); expect(fitReply(r('advice'), { got: [] }, null)).toBe('Почни з одного слайда.'); expect(fitReply(r('listen'), { got: [] }, null)).toBe(null); });
  it('без анкетних питань після поради й похвали', () => {
    expect(noFluff('Залиш телефон подалі від ліжка. Як ти ставишся до такої ідеї?', 'advice')).toBe('Залиш телефон подалі від ліжка.'); expect(noFluff('Класно, що дзвінок позаду! Як ти себе почуваєш після цього?', 'praise')).toBe('Класно, що дзвінок позаду!');
    expect(noFluff('Ох, це боляче. Як ти себе почуваєш?', 'support', true)).toBe('Ох, це боляче. Як ти себе почуваєш?'); expect(noFluff('Чотири ночі поспіль — забагато. Може, хай телефон ночує на кухні?', 'advice')).toBe('Чотири ночі поспіль — забагато. Може, хай телефон ночує на кухні?');
  });
  it('гортання й «відкрити й закрити файл» — не зроблені справи', () => {
    const ops = l => tidy({ emo: [], tasks: [], habits: [], ops: l.map(text => ({ op: 'add_task', done: true, date: D, text })) }, 'x', { date: D, tasks: [], habits: [] }).ops.map(o => o.text);
    expect(ops(['Гортати відео', 'Відкрити файл і закрити', 'Сидіти в телефоні', 'Помити вікно', 'Написати листа', 'Відкрити рахунок'])).toEqual(['Помити вікно', 'Написати листа', 'Відкрити рахунок']);
  });
});

describe('живі розповіді 24.12, функція v50', () => {
  const LONG = 'ну день був такий собі зранку проспала бо лягла пізно спала шість годин потім бігла на автобус він поїхав прямо перед носом на роботі шеф знову все переробляв по три рази стрес десь сім випила літр води потім зайшла до бабусі вона напекла млинців ми сиділи сміялись з її кота він вкрав млинець ще я помила посуд і погуляла з собакою';
  const ctx = { date: D, tasks: [], habits: H }, day = (text, o = {}) => tidy({ emo: [], tasks: [], habits: [], ops: [], ...o }, text, ctx), done = l => l.map(text => ({ op: 'add_task', done: true, date: D, text }));
  it.each(['нагадуй мені про читання о девʼятій вечора', 'нагадуй про читання о 21 і постав норму сну вісім годин'])('нагадування про звичку — щоденне: %s', x => expect(day(x, { ops: [{ op: 'add_task', date: D, text: 'Читання', at: '21:00', rem: 0 }] }).ops).toEqual([{ op: 'habit_time', id: 'h0', at: '21:00' }]));
  it.each([['нагадай сьогодні про читання о 21', 'Читання'], ['нагадуй купити книгу для читання о 21', 'Купити книгу для читання']])('разова справа лишається: %s', (x, text) => expect(day(x, { ops: [{ op: 'add_task', date: D, text, at: '21:00' }] }).ops[0].op).toBe('add_task'));
  it('зайві справи', () => expect(day('x', { ops: done(['Бігла на автобус', 'Stare at the screen since morning without a break', 'Ran for the bus', 'Пробігла пʼять кілометрів', 'Купити квиток на автобус', 'Помила посуд', 'Почистити екран']) }).ops.map(o => o.text)).toEqual(['Пробігла пʼять кілометрів', 'Купити квиток на автобус', 'Помила посуд', 'Почистити екран']));
  it('довга розповідь: настрій і подія не губляться', () => { const r = day(LONG, { sleep: 6, ops: done(['Зайшла до бабусі', 'Помила посуд']) }); expect(r.mood).toBe(2); expect(r.thought).toMatch(/^Зайшла до бабусі.*млинець$/); });
  it.each([['день так себе', 2], ['my day was so-so', 2], ['giornata così così', 2], ['сон такий собі', undefined]])('настрій дня: %s', (x, m) => expect(day(x).mood).toBe(m));
  it('названий ШІ настрій не чіпаємо', () => expect(day('день такий собі', { mood: 3 }).mood).toBe(3));
  it('«нічого не зробила» — підтримка, а не порада', () => { expect(day('сегодня вообще ничего не сделала, пролежала весь день, сил нет', { need: 'advice' }).need).toBe('support'); });
  it.each(['знову до третьої гортала рілси, спала чотири години', 'опять до трёх ночи сидела в телефоне', 'scrolling tiktok till 3 am again', 'di nuovo sul telefono fino a notte fonda'])('телефон уночі — потрібна порада: %s', x => { expect(phoneNight(x)).toBe(true); expect(day(x, { need: 'listen' }).need).toBe('advice'); });
  it.each(['зателефонувала мамі до другої пари', 'дивилась фільм', 'купила новий телефон', 'I read till night'])('не про телефон уночі: %s', x => expect(phoneNight(x)).toBe(false));
  it('переказ її слів прибираємо', () => {
    expect(noRetell('Ти спала шість годин, випила літр води і прогулялася з собакою. Приємно, що був час у бабусі.', LONG)).toBe('Приємно, що був час у бабусі.');
    expect(noRetell('Ти гортала рілси до третьої, спала лише чотири години і на парах відключалась. Це явно виснажило.', 'знову до третьої гортала рілси, спала чотири години, на парах просто відключалась')).toBe('Це явно виснажило.');
    for (const x of ['Ти пережила сварку з мамою, це дуже боляче.', 'You did it, and it was scary.']) expect(noRetell(x, 'посварилась з мамою через дрібницю')).toBe(x);
  });
  const LAB = 'день так собі прокинулась о сьомій поїхала в універ там здала лабу яку два тижні боялась показувати викладач навіть посміхнувся потім у маршрутці зустріла однокласницю';
  it('порожні побажання прибираємо', () => {
    expect(noWish('Приємно, що вийшов борщ. Сподіваюся, вечір пройшов так само приємно 😊')).toBe('Приємно, що вийшов борщ.');
    expect(noWish('Виглядає, що був важкий день. Сподіваюся, завтра вдасться відпочити.')).toBeNull();
    expect(noWish('Как больно. Ты заслуживаешь, чтобы тебя поздравили.')).toBe('Как больно.');
    expect(noWish('Sorry about the headache. I hope you can find some relief soon.')).toBe('Sorry about the headache.');
    for (const x of ['Ти провела насичений день, а прогулянка підняла настрій.', 'День видався насиченим.', 'Какой насыщенный день!', 'What a busy day!', 'You had a full day.', 'Che giornata intensa!']) expect(noWish(x + ' Кіт-злодій 😄'), x).toBe('Кіт-злодій 😄');
    for (const x of ['Кіт просто злодій 😄', 'Це надійний план.', 'Насичений смак у того борщу.']) expect(noWish(x)).toBe(x);
  });
  it.each(['headache again, I stare at the screen since morning', 'болить голова, весь день за компом', 'глаза болят от экрана', 'mal di testa, tutto il giorno davanti allo schermo'])('біль від екрана — порада: %s', x => { expect(screenPain(x)).toBe(true); expect(day(x, { need: 'support' }).need).toBe('advice'); });
  it.each(['болить голова', 'весь день за компом', 'дивилась на екран'])('не біль від екрана: %s', x => expect(screenPain(x)).toBe(false));
  it('зроблене попри страх: похвала й думка дня', () => {
    const r = day(LAB, { need: 'listen' }); expect(r.need).toBe('praise'); expect(r.brave).toBe(true); expect(r.thought).toMatch(/^Здала лабу, ?яку|^Здала лабу яку два тижні боялась показувати/);
    for (const x of ['наконец сдала отчёт, который месяц откладывала', 'finally called the dentist, I was scared for weeks', 'ho fatto l’esame che rimandavo da mesi']) expect(braveAt(x), x).toBeGreaterThanOrEqual(0);
    for (const x of ['боялась грози', 'здала лабу', 'не здала лабу, бо боялась', 'боюсь, що не здам']) expect(braveAt(x), x).toBe(-1);
  });
  it('лист про власне свято — не справа', () => expect(day('x', { ops: done(['Написала себе о дне рождения', 'Написала о дне рождения', 'Написала привітання з днем народження']) }).ops.map(o => o.text)).toEqual(['Написала привітання з днем народження']));
  const LAB2 = LAB + ' сто років не бачились проговорили всю дорогу вдома прибрала на кухні і зварила борщ стрес був пʼять ввечері трохи почитала';
  it('фільтри не викидають конкретне з довгої розповіді', () => {
    const cat = 'Бабуся з млинцями створила затишок, а кіт, що вкрав млинець, додав веселого сюрпризу.'; expect(noGuess(cat, LONG)).toBe(cat);
    expect(genderOf(LAB2)).toBe('f'); const lab = 'А як ти впоралася з тією лабою, яку боялася показувати, це круто!'; expect(noGuess(lab, LAB2)).toBe(lab);
    expect(noGuess('Приємно, що вкрав годину для себе.', LONG)).toBeNull();
    const mint = 'The instructor turned it into a funny moment with that mint.'; expect(noInvent(mint, 'my instructor gave me a mint')).toBe(mint); expect(noInvent('Your mom is right.', 'a mint')).toBeNull();
  });
  it.each([['шеф кричав, Микола мовчав', null], ['мама прийшла і зварила борщ', null], ['день був довгий, шеф сказав своє', null], ['шеф сказав своє а я пішла додому', 'f']])('рід: %s', (x, g) => expect(genderOf(x)).toBe(g));
  it('записи довгої розповіді', () => {
    const r = day(LAB2, { thought: 'однокласницю сто років не бачились проговорили всю дорогу', ops: done(['Здала лабу яку два тижні боялась показувати викладач навіть посміхнувся', 'Зварила борщ']) });
    expect(r.ops.map(o => o.text)).toEqual(['Здала лабу', 'Зварила борщ']); expect(r.thought).toMatch(/^Зустріла однокласницю сто років/); expect(r.thought).toMatch(/Здала лабу яку два тижні боялась/);
    const g = day(LONG, { water: 1, thought: 'шеф знову все переробляв по три рази', ops: done(['Випила літр води', 'Зайшла до бабусі']) }); expect(g.ops.map(o => o.text)).toEqual(['Зайшла до бабусі']); expect(g.thought).toMatch(/^Шеф знову/); expect(g.thought).toMatch(/вкрав млинець/);
    expect(day('x', { ops: done(['Сидели в очереди три часа', 'Preso il treno in piedi', 'Повезти папу в больницу']) }).ops.map(o => o.text)).toEqual(['Повезти папу в больницу']);
  });
  it.each([
    ['okay so I had my first driving lesson then I went home cleaned the bathroom and slept for an hour', 1, undefined],
    ['поспала годину', 1, undefined], ['прийшла з пар і поспала годину', 1, undefined], ['вдень поспала дві години', 2, undefined], ['після роботи спав годину', 1, undefined], ['подрімала пів години', 0.5, undefined],
    ['днём поспала часик', 1, undefined], ['потом пришла домой и поспал полтора часа', 1.5, undefined], ['вздремнула час после обеда', 1, undefined],
    ['took a nap for an hour', 1, undefined], ['I slept two hours in the afternoon', 2, undefined], ['ho fatto un pisolino di un’ora', 1, undefined], ['nel pomeriggio ho dormito un’ora', 1, undefined],
    ['спала шість годин, вдень поспала ще годину', 7, 6], ['спала 6 годин і вдень ще годину', 7, 6], ['спала сім годин потім після обіду подрімала годину', 8, 7], ['ночью спала 5 часов, днём ещё два часа', 7, 5], ['slept 6 hours, then took a nap for an hour', 7, 6], ['ho dormito sei ore e nel pomeriggio un’ora', 7, 6],
    ['лягла о 23 встала о 7, вдень подрімала годину', 9, 8],
  ])('денна дрімота — не сон за ніч: %s', (x, ai, want) => { expect(day(x, { sleep: ai }).sleep).toBe(want); });
  it.each([['спала годину, жах', 1], ['спала дві години', 2], ['прийшла додому пізно, лягла і спала дві години', 2], ['жах як втомилась, прийшла додому і спала дві години за ніч', 2], ['поспала всього дві години', 2], ['за ніч поспала годину', 1], ['Сон: поспала годину', 1], ['поспала шість годин', 6], ['slept 2 hours last night', 2], ['only slept an hour', 1], ['спала 6 годин, вдень гуляла дві години', 6], ['вдень працювала, спала сім годин', 7], ['спала вісім годин, потім пішла на роботу', 8], ['ho dormito due ore', 2], ['лягла о другій, спала чотири години', 4]])('нічний сон лишається: %s', (x, n) => expect(day(x, { sleep: n }).sleep).toBe(n));
  it('живий прогін v51: дрібниці', () => {
    expect(day('x', { ops: done(['Легла в час ночи', 'Встала в семь', 'Вздрёмнула часик', 'Pisolo di un’ora sul divano', 'Woke up at 7', 'Лягла о 23', 'Встановила полицю', 'Полила квіти']) }).ops.map(o => o.text)).toEqual(['Встановила полицю', 'Полила квіти']);
    expect(day('после обеда вздрёмнула часик', { sleep: 1 }).sleep).toBeUndefined();
    expect(screenPain('очі болять, з самого ранку за ноутбуком')).toBe(true); expect(screenPain('болить спина, несла ноутбук')).toBe(false);
    const x = 'сьогодні вперше виступила на семінарі, руки тряслись, пів року від цього тікала', r = day(x, { need: 'listen', thought: 'пів року від цього тікала', ops: done(['Виступила на семінарі']) });
    expect(r.need).toBe('praise'); expect(r.thought).toBe('Сьогодні вперше виступила на семінарі, руки тряслись, пів року від цього тікала');
    expect(day('спала дві години, бо дописувала курсову, зате здала', { thought: 'бо дописувала курсову, зате здала' }).thought).toBe('Дописувала курсову, зате здала');
  });
  it.each([['спала дві години, зате здала курсову', 'Здала курсова', 'Здала курсову'], ['помила посуд і купила хліба', 'Купила хліб', 'Купила хліба'], ['подзвонила бабусі, бабуся рада', 'Подзвонила бабуся', 'Подзвонила бабуся'], ['cleaned the bathrooms', 'Cleaned bathroom', 'Cleaned bathroom']])('справа її словами: %s', (x, a, b) => expect(day(x, { ops: done([a]) }).ops[0].text).toBe(b));
  it('дрімота без ШІ й не як справа', () => { expect(noNap({ sleep: 1 }, 'вдень поспала годину')).toEqual({ nap: 1 }); expect(day('x', { ops: done(['Поспала годину', 'Slept for an hour', 'Took a nap', 'Постелити ліжко']) }).ops.map(o => o.text)).toEqual(['Постелити ліжко']); });
  it('без «якщо хочеш поділитися»', () => { expect(kindly('Я з тобою, якщо хочеш поділитися.')).toBe('Я з тобою.'); expect(kindly('Обидно. Я рядом, если захочешь поговорить.')).toBe('Обидно. Я рядом.'); });
});

describe('зроблена справа — у минулому часі й відмічена', () => {
  const D = '2026-12-24', day = (text, o, tasks = []) => tidy({ emo: [], tasks: [], habits: [], ...o }, text, { date: D, tasks, habits: [] }), done = l => l.map(text => ({ op: 'add_task', date: D, text }));
  it('така справа вже є в списку — відмічаємо її, другої не додаємо', () => { for (const t of ['Подзвонити в банк', 'Подзвонила в банк']) { const r = day('подзвонила в банк', { ops: [{ op: 'add_task', date: D, text: t, done: true }] }, [{ id: 'a', text: 'Подзвонити в банк' }]); expect([r.tasks, r.ops]).toEqual([['a'], []]); } });
  it.each([['finally called the bank about that fee', 'Call the bank about that fee', 'Called the bank about that fee'], ['stopped the subscription and tried a new gym', 'Try a new gym', 'Tried a new gym'],
    ['зварила борщ', 'Зварити борщ', 'Зварила борщ'], ['нарешті записалась до лікаря', 'Записатися до лікаря', 'Записалась до лікаря'], ['позвонил в банк', 'Позвонить в банк', 'Позвонил в банк'], ['ho chiamato la banca', 'Chiamare la banca', 'Chiamato la banca']])('%s: %s → %s', (x, a, b) => {
    for (const d of [true, false]) { const o = day(x, { ops: done([a]).map(o => ({ ...o, done: d })) }).ops[0]; expect([o.text, o.done]).toEqual([b, true]); }
  });
  it.each([['так і не подзвонила в банк', 'Подзвонити в банк'], ['I haven’t called the bank', 'Call the bank'], ['non ho chiamato la banca', 'Chiamare la banca'], ['подзвонила мамі, треба подзвонити в банк', 'Подзвонити в банк'], ['завтра забрати посилку', 'Забрати посилку']])('ще не зроблене лишається планом: %s', (x, a) => {
    const o = day(x, { ops: done([a]).map(o => ({ ...o, done: false })) }).ops[0]; expect([o.text, o.done]).toEqual([a, false]);
  });
});

describe('стара думка дня', () => {
  it('ШІ її не отримує', () => { const s = { settings: { habits: [], norm: {} }, days: { '2026-12-24': { sleep: 7, thought: 'Посварилась з другом' } } }; expect(JSON.stringify(dayNow(s, '2026-12-24'))).not.toMatch(/Посварилась|thought/); });
  it.each([['It is hard to carry the weight of a quarrel. The cake sounds lovely.', 'baked a cake with my aunt', '', 'The cake sounds lovely.'], ['Після сварки важко.', 'спекла торт', '', null], ['Після сварки важко.', 'посварилась з другом', '', 'Після сварки важко.'], ['Після сварки важко.', 'він досі не пише', 'посварилась з другом', 'Після сварки важко.'], ['After a quarrel it is hard.', 'baked a lemon cake with my aunt today', 'посварилась з другом', null]])('%s ← %s', (a, x, p, b) => expect(noOldRow(a, x, p)).toBe(b));
  it.each([['Посварилась з другом', 'Сварка з другом', ''], ['Посварилась з другом\nПосварився з другом', '', 'Посварилась з другом'], ['Сварка з другом\nСпекла торт з тіткою', 'Посварилась з другом через гроші', 'Спекла торт з тіткою'], ['Мама приїхала', 'Мама не приїхала', 'Мама приїхала'], ['Посварилась з сестрою', 'Посварилась з другом', 'Посварилась з сестрою'], ['Quarrel with my friend', 'Had a fight with my friend', '']])('без дублів: %s + %s', (a, k, b) => expect(freshThought(a, k)).toBe(b));
});

describe('розповідь не затирає вже записану воду', () => {
  const run = (text, v, have) => { const r = { water: v }, kept = keepWater(r, text, have); return [r.water, kept]; };
  it.each([['had a glass of water after the run', 0.25], ['drank a bottle of water on the bus', 0.5], ['today I had 3 glasses of water', 0.75], ['випила склянку води', 0.25], ['drank about one and a half litres of water', 1.5]])('менше за записане — лишаємо: %s', (x, v) => expect(run(x, v, 2)).toEqual([undefined, true]));
  it.each([['another glass of water before bed', 0.25, 2.25], ['ввечері ще випила склянку води', 0.25, 2.25], ['выпила ещё один стакан воды', 0.25, 2.25], ['ancora un bicchiere d’acqua', 0.25, 2.25], ['one more bottle of water', 4, 4]])('«ще склянка» додається: %s', (x, v, o) => expect(run(x, v, 2)).toEqual([o, false]));
  it.each([['вода 1,5', 1.5], ['water: 1', 1], ['насправді випила 1 літр', 1], ['actually I drank 1 litre', 1], ['all in all 1.5 litres of water, in total', 1.5]])('пряме виправлення замінює: %s', (x, v) => expect(run(x, v, 2)).toEqual([v, false]));
  it('більше за записане чи порожній день — пишемо; без води — нічого', () => { expect(run('drank 3 litres', 3, 2)).toEqual([3, false]); expect(run('a glass of water', 0.25, undefined)).toEqual([0.25, false]); expect(run('water stayed the same', 2, 2)).toEqual([undefined, false]); const r = {}; expect(keepWater(r, 'x', 2)).toBe(false); expect(r).toEqual({}); });
});

describe('мова за замовчуванням', () => {
  it.each([[['en-US'], 'uk'], [['en-US', 'uk'], 'uk'], [['ru-RU', 'uk'], 'ru'], [['it'], 'it'], [['pl', 'en'], 'uk'], [[], 'uk'], [undefined, 'uk']])('%s → %s', (l, o) => expect(langFor(l)).toBe(o));
});

describe('відповідь мовою розповіді', () => {
  const RU = 'поругалась с сестрой из-за ерунды, теперь сижу на кухне и на душе паршиво';
  it('українська відповідь на російську розповідь не проходить', () => {
    expect(sameLang('Після такої сварки важко на душі.', RU, 'uk')).toBeNull(); expect(sameLang('После такой ссоры на душе тяжело.', RU, 'uk')).toBe('После такой ссоры на душе тяжело.');
    expect(sameLang('Гарно! Це був спокійний день.', 'went for a walk today', 'uk')).toBeNull();
  });
  // функція на сервері — окремий файл, тому перевіряємо її власне визначення мови
  const src = readFileSync('supabase/functions/assistant/index.ts', 'utf8');
  const server = new Function(src.slice(src.indexOf('const WORDS'), src.indexOf('const grammar')).replaceAll(': string', '') + 'return langOf;')();
  it.each([[RU, 'uk', 'ru'], ['сдала отчёт в последний день', 'uk', 'ru'], ['сдала экзамен', 'uk', 'ru'], ['посварилась з мамою', 'ru', 'uk'], ['забрала велосипед, заїхала по каву', 'ru', 'uk'], ['took a nap after the work', 'uk', 'en'], ['oggi ho pulito il bagno', 'uk', 'it'],
    ['bagno pulito', 'it', 'it'], ['7', 'ru', 'ru'], ['сон 7', 'ru', 'ru'], ['сон 7', 'uk', 'uk'], ['сон 7', 'en', 'uk'],
    ['а вечером помирились, даже посмеялись вместе', 'en', 'ru'], ['сходил к врачу, купил хлеба', 'uk', 'ru'], ['погулял, поработал, почитал книгу', 'uk', 'ru'], ['когда вернулась, поела', 'uk', 'ru'], ['потом она позвонила', 'en', 'ru'], ['купив хлеб', 'ru', 'uk'], ['погуляв, попрацював', 'ru', 'uk'], ['вона подзвонила', 'ru', 'uk'], ['треба поспати', 'ru', 'uk'], ['журнал, футбол', 'uk', 'uk'], ['журнал, футбол', 'ru', 'ru'], ['актив', 'ru', 'ru']])('%s (%s) → %s', (x, l, y) => { expect(server(x, l)).toBe(y); expect(speaks(x, l)).toBe(y); });
});

describe('денний сон із розповіді — окремо від нічного', () => {
  it.each([['вдень поспала годину', 1, 1, undefined], ['спала 6 годин і вдень ще годину', 7, 1, 6], ['slept 6 hours, then took a nap for half an hour', 6.5, 0.5, 6], ['после обеда поспал 2 часа', 2, 2, undefined], ['ho dormito 7 ore e un pisolino di 30 minuti', 7.5, 0.5, 7]])('%s', (x, ai, nap, night) => {
    const r = noNap({ sleep: ai }, x); expect(r.nap).toBe(nap); expect(r.sleep).toBe(night);
  });
  it('без тривалості нічого не вигадуємо', () => expect(noNap({ sleep: 1 }, 'вдень трохи подрімала')).toEqual({ nap: true }));
});
