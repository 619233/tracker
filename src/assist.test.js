// Етап 6: фрази-приклади з очікуваним результатом для запасних правил асистента + перевірка відповіді ШІ
import { describe, it, expect, vi } from 'vitest';
vi.mock('./sync.js', () => ({ sb: null }));   // без Supabase: правила працюють офлайн
import { parseRules, clean, applyDay, understand, joinSpeech } from './assist.js';

const ctx = {
  tasks: [{ id: 't1', text: 'Англійська 1,5 год' }, { id: 't2', text: 'Подзвонити мамі' }],
  habits: [{ id: 'h1', n: 'Вода 2 л' }, { id: 'h2', n: 'Читання' }, { id: 'h3', n: '10 000 кроків' }, { id: 'h4', n: 'Медитація' }],
};
const E = { emo: [], tasks: [], habits: [] };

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
