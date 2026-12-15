// Файл «мої дані»: нічого не загублено, текст людини не стає розміткою, працює всіма мовами
import { describe, it, expect } from 'vitest';
import { reportHtml } from './report.js';
import { LANGS, setLang } from './i18n.js';

const s = {
  settings: { lang: 'uk', norm: { sleep: 8, water: 2, stress: 5 }, habits: [{ id: 'h1', e: '📖', n: 'Читання' }], regular: [{ id: 'r', wd: 0, text: 'Прибирання' }] },
  weeks: { '2026-12-14': { goals: [{ id: 'g', text: 'Резюме', done: true }] }, '2026-12-01': { mgoals: [{ id: 'm', text: 'Місячна' }] }, '2026-01-01': { ygoals: [{ id: 'y', text: 'Річна' }] } },
  days: {
    '2026-11-30': { tasks: [{ id: 'a', text: 'Старе', done: false }] },
    '2026-12-13': { tasks: [] },
    '2026-12-14': { tasks: [{ id: 'b', text: '<script>x</script>', done: true }], habits: { h1: true }, sleep: 7.5, water: 0, stress: 3, energy: 5, mood: 0, well: 4, emo: ['радість'], thought: 'Гарно & тихо' },
  },
};

describe('reportHtml', () => {
  it('містить усі записи, новіші — вище, порожні дні пропущено', () => {
    setLang('uk'); const h = reportHtml(s);
    for (const x of ['Старе', '✓ &lt;script&gt;', '📖 Читання', '7,5 год', '0 л', '3 / 10', '😄 Чудово', 'Хворію', 'радість', 'Гарно &amp; тихо', 'Резюме', 'Місячна', 'Річна', 'Пн — Прибирання']) expect(h).toContain(x);
    expect(h).not.toContain('<script');
    expect(h).not.toContain('13 грудня</h3>');
    expect(h.indexOf('14 грудня</h3>')).toBeLessThan(h.indexOf('30 листопада</h3>'));
  });
  it('усі мови й порожній трекер', () => {
    for (const l of LANGS) {
      setLang(l);
      for (const x of [s, { ...s, days: {}, weeks: {} }]) expect(reportHtml(x)).not.toMatch(/undefined|NaN|Invalid|rep_/);
    }
    setLang('uk');
  });
});
