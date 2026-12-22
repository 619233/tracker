// Розмова з асистентом: памʼять днів, віхи, прощання, очищення відповіді ШІ
import { describe, it, expect, vi } from 'vitest';
vi.mock('./sync.js', () => ({ sb: null }));
import { addDays } from './calc.js';
import { hardDay, dayInfo, recent, openYesterday, pastWins, askNow, joyDay, milestones, isBye, isYes, noAsk, cleanTalk, cleanReply, fitReply, isNothing, onlyNothing, fitNothing, didToday } from './talk.js';
import { clean, takeWins, applyDay, undoDay, onlyFields, rulesCover, quickAnswer, isFact } from './assist.js';

const D = '2026-12-20';   // неділя
const S = days => ({ settings: { habits: [{ id: 'h1', n: 'Читання' }], regular: [{ id: 'r1', wd: 0, text: 'Спортзал' }], norm: { water: 2 } }, days });
const ctx = { date: D, tasks: [{ id: 't1', text: 'Звіт' }], habits: [{ id: 'h1', n: 'Читання' }], goals: {}, regular: [], plans: [], yesterday: [{ id: 'y1', text: 'Лист' }] };

describe('випадок подруги: сон 8 годин і кілька справ', () => {
  // так відповідає ШІ на «спала вісім годин, прибрала в кімнаті, зварила суп і дописала звіт»
  const ai = () => ({ sleep: 8, tasks: ['t1'], ops: ['прибрати в кімнаті', 'зварити суп'].map(text => ({ op: 'add_task', date: D, text, done: true })), thought: 'Нарешті виспалась', reply: 'Оце вечір! Який суп?' });
  it('усі справи записано одразу, без «Так», і видно в картці', () => {
    const r = takeWins(clean(ai(), ctx), D, () => 'n' + Math.random()), d = { tasks: [{ id: 't1', text: 'Звіт', done: false }] };
    expect(applyDay(d, r)).toEqual(['sleep', 'tasks', 'wins', 'thought']);
    expect(r.ops).toEqual([]); expect(r.reply).toBe('Оце вечір! Який суп?');
    expect(d.tasks.map(x => [x.text, x.done])).toEqual([['Звіт', true], ['Прибрати в кімнаті', true], ['Зварити суп', true]]);
  });
  it('«Скасувати» прибирає додане й повертає відмітку наявної', () => {
    const d = { tasks: [{ id: 'a', text: 'Зварити суп', done: false }] }, r = takeWins(clean(ai(), ctx), D, () => 'n');
    const prev = structuredClone(d), keys = applyDay(d, r); expect(d.tasks).toHaveLength(2);
    undoDay(d, r, prev, keys); expect(d.tasks).toEqual([{ id: 'a', text: 'Зварити суп', done: false }]);
  });
  it('план на завтра й справа іншого дня чекають на «Так»', () => {
    const r = takeWins(clean({ ops: [{ op: 'add_task', date: addDays(D, 1), text: 'а' }, { op: 'add_task', date: addDays(D, -1), text: 'б', done: true }] }, ctx), D, () => 'n');
    expect(r.ops).toHaveLength(2); expect(r.wins).toBeUndefined();
  });
  it('прості правила не ковтають справ, сказаних разом із числами', () => {
    expect(rulesCover(['sleep', 'stress'], 'сон 8, стрес 3 і ще прибрала кухню', ctx)).toBeNull();
    expect(quickAnswer('sleep', '8, прибрала кухню', ctx)).toBeNull();
    expect(quickAnswer('sleep', 'вісім годин', ctx)).toMatchObject({ sleep: 8 });
    for (const x of ['стрес 3, енергія 4, настрій добре', 'стресс три, настроение хорошее', 'stress 3, mood good', 'stress 3, umore buono']) expect(onlyFields(x), x).toBe(true);
  });
});

it('вчорашні задачі — лише з наданого списку', () => { expect(clean({ yesterday_done: ['y1', 'zz'] }, ctx).ydone).toEqual(['y1']); expect(clean({ yesterday_done: 5, reply: 7 }, ctx)).not.toHaveProperty('ydone'); });
it('довга відповідь обрізається на кінці речення', () => { const r = cleanReply('Гарне речення тут. '.repeat(60)); expect(r.length).toBeLessThanOrEqual(700); expect(r.endsWith('.')).toBe(true); expect(cleanReply({})).toBeNull(); });

it('план — без балачки, у важкий день — без питання про вчорашнє', () => {
  expect(fitReply({ reply: 'Що замовите?', ops: [{}] }, { got: [] })).toBeNull();
  expect(fitReply({ reply: 'Ой, важко. Вчора планувала звіт, вийшло?', ops: [] }, { got: ['mood'], hard: true }, 'yesterday')).toBe('Ой, важко.');
  expect(fitReply({ reply: 'Гарно. Який суп?', ops: [] }, { got: ['sleep'] }, 'yesterday')).toBe('Гарно. Який суп?');
});

describe('тон, який тримає код', () => {
  it('про себе — без роду', () => {
    for (const [a, b] of [['Рада, що вдалось подзвонити!', 'Приємно, що вдалось подзвонити!'], ['Ого! Я дуже рада чути це.', 'Ого! Приємно чути це.'], ['Рада слышать, что вечер удался', 'Приятно слышать, что вечер удался'], ['Рад, что ты дома', 'Приятно, что ты дома']]) expect(cleanReply(a)).toBe(b);
    for (const x of ['Мама рада, що ти поруч.', 'Ти рада, що закінчила?', 'Порада, що допомогла.']) expect(cleanReply(x)).toBe(x);
  });
  it('речення на «ви» прибираємо, якщо лишається інше', () => {
    expect(cleanReply('Гарний вечір. Що ви їли?')).toBe('Гарний вечір.'); expect(cleanReply('Как вы?')).toBeNull(); expect(cleanReply('Нові страви. Твій вибір!')).toBe('Нові страви. Твій вибір!');
  });
  it.each(['та нічого сьогодні не зробила', 'не зробив нічого', 'ничего сегодня не сделала', 'did nothing today', "I didn't do anything", 'got nothing done', 'oggi non ho fatto niente'])('«нічого»: %s', x => expect(isNothing(x)).toBe(true));
  it.each(['та нічого сьогодні не зробила', 'не зробив нічого', 'ничего сегодня не сделала', 'did nothing today', "I didn't do anything", 'oggi non ho fatto niente'])('лише «нічого»: %s', x => expect(onlyNothing(x)).toBe(true));
  it.each(['нічого не зробила, стрес 8', 'нічого не зробила, тільки прибрала', 'нічого крім супу не зробила', 'did nothing but clean'])('не лише «нічого»: %s', x => expect(onlyNothing(x)).toBe(false));
  it('«нічого»: лишається одне питання — останнє', () => expect(fitNothing('Ти справді зробила щось сьогодні? Купити хліб і читати – це вже кроки вперед! Як пройшов твій день?', 'нічого не зробила', ['Купити хліб'], x => x)).toBe('Купити хліб і читати – це вже кроки вперед! Як пройшов твій день?'));
  it.each(['нічого не болить', 'зробила все', 'nothing hurts'])('не «нічого»: %s', x => expect(isNothing(x)).toBe(false));
  it('на «нічого» називаємо зроблене й не питаємо про завтра', () => {
    const did = didToday({ sleep: 7, done: ['Купити хліб'], habits: ['Читання'] }), f = (r, d = did) => fitNothing(r, 'нічого не зробила', d, l => `А проте: ${l}.`);
    expect(f('Бувають такі дні. Чи плануєш щось на завтра?')).toBe('Бувають такі дні. А проте: Купити хліб, Читання.');
    expect(f('Такий день. Як ти?')).toBe('Такий день. А проте: Купити хліб, Читання. Як ти?');
    expect(f('А хліб куплено, і читання було. Як ти?')).toBe('А хліб куплено, і читання було. Як ти?');
    expect(f('Такі дні теж потрібні. Що зробиш завтра?', [])).toBe('Такі дні теж потрібні.'); expect(f(null, [])).toBe('А проте: .');   // заміну для порожнього дня обирає Assist (as_quiet)
    expect(fitNothing('Що завтра?', 'сон 7', did, String)).toBe('Що завтра?');
  });
  it('саме «нічого не зробила» — не думка дня', () => {
    expect(clean({ thought: 'oggi non ho fatto niente' }, ctx).thought).toBeUndefined();
    expect(clean({ thought: 'Нічого не зробила, бо посварилась з мамою' }, ctx).thought).toBe('Нічого не зробила, бо посварилась з мамою');
  });
  it('розмову закінчує лише людина', () => {
    const b = { reply: 'Гарно посміялись!', bye: true };
    expect(cleanTalk(b, [], false, 'да так, с братом поболтали').bye).toBe(false);
    for (const x of ['ладно я вже спати', 'ok thanks, going to bed', 'всё, пойду', 'vado a dormire']) expect(cleanTalk(b, [], false, x).bye, x).toBe(true);
  });
});

describe('розмова', () => {
  const open = [{ id: 'y1', text: 'Лист' }];
  it('після прощання й останньої репліки питань немає', () => {
    expect(cleanTalk({ reply: 'Гарного сну 🌙 А що завтра?', bye: true }, open, false, 'йду спати')).toMatchObject({ bye: true, reply: null });   // тоді застосунок прощається сам
    expect(cleanTalk({ reply: 'Гарного сну! А що завтра?' }, open, true).reply).toBe('Гарного сну!');
    expect(noAsk('Клас. Справді? Тепло.')).toBe('Клас. Тепло.');
  });
  it('сміття від ШІ не ламає', () => { for (const x of [null, 5, 'x', { reply: 3, thought: [], yesterday_done: 'y1' }]) expect(cleanTalk(x, open)).toEqual({ reply: null, thought: null, ydone: [], log: false, bye: false }); });
  it.each(['Дякую!', 'дякую, на добраніч', 'спасибо', 'спокойной ночи', 'Thanks!', 'good night', 'grazie mille', 'Buonanotte'])('прощання: %s', x => expect(isBye(x)).toBe(true));
  it.each(['дякую, а ще я читала', 'спасибо маме за ужин', 'thanks to Anna I finished', 'ні'])('не прощання: %s', x => expect(isBye(x)).toBe(false));
  it('«так» 4 мовами', () => { for (const x of ['Так!', 'да', 'yes', 'sì', 'так, вийшло', 'зробила']) expect(isYes(x), x).toBe(true); for (const x of ['так собі', 'ні', 'не вийшло']) expect(isYes(x), x).toBe(false); });
  it('числа й прохання — не розмова', () => { expect(isFact('сон 7', ctx)).toBe(true); expect(isFact('нагадай завтра про лист', ctx)).toBe(true); expect(isFact('та подруга насмішила', ctx)).toBe(false); });
});

describe('памʼять і питання', () => {
  const s = S({ '2026-12-10': { tasks: [{ id: 'a', text: 'Скласти іспит', done: true }, { id: 'r1-2026-12-10', text: 'Спортзал', done: true }] }, '2026-12-17': { sleep: 5, thought: 'важко' }, '2026-12-19': { tasks: [{ id: 'y', text: 'Лист', done: false }] }, [D]: { habits: { h1: true }, tasks: [] } });
  it('останні дні — лише непорожні', () => expect(recent(s, D)).toEqual([{ date: '2026-12-17', sleep: 5, thought: 'важко' }]));
  it('сьогодні — назвами', () => expect(dayInfo(s, D)).toEqual({ habits: ['Читання'] }));
  it('банка перемог — без регулярних', () => expect(pastWins(s, D)).toEqual([{ date: '2026-12-10', text: 'Скласти іспит' }]));
  it('одне питання й раз на день', () => {
    const d = [0, 1, 2, 3].map(i => addDays(D, i)); expect(d.filter(joyDay)).toHaveLength(1);
    const n = d.find(x => !joyDay(x)), q = S({ [addDays(n, -1)]: { tasks: [{ id: 'y', text: 'Лист', done: false }] } });
    expect(openYesterday(q, n)).toEqual([{ id: 'y', text: 'Лист' }]); expect(askNow(q, n, { asked: [] })).toBe('yesterday'); expect(askNow(q, n, { asked: ['yesterday'] })).toBeNull();
    expect(askNow(q, d.find(joyDay), { asked: [] })).toBe('joy');
  });
  it('важкий день', () => { expect(hardDay({ mood: 3 })).toBe(true); expect(hardDay({ stress: 8 })).toBe(true); expect(hardDay({ emo: ['сум'] })).toBe(true); expect(hardDay({ mood: 1, stress: 4, energy: 3 })).toBe(false); });
});

describe('віхи', () => {
  const fill = (n, f, end = D) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(end, -i), f(i)]));
  it('вода 7 з 7 за тиждень', () => expect(milestones(S(fill(7, () => ({ water: 2 }))), D).map(x => x.id)).toEqual(['w-water', 'd-7']));
  it('пропуск нічого не обнуляє: 10 разів — це 10 разів', () => { const s = S(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [addDays(D, -3 * i), { habits: { h1: true } }]))); expect(milestones(s, D)).toEqual([{ id: 't-h1-10', k: 'as_ms_times', name: 'Читання', n: 10 }]); });
  it('без сьогоднішнього внеску віхи немає', () => expect(milestones(S({ ...fill(10, () => ({ habits: { h1: true } }), '2026-12-19'), [D]: { sleep: 7 } }), D)).toEqual([]));
});
