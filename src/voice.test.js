import { it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { pickVoices, voiceName } from './voice.js';
import { tl } from './i18n.js';
const v = (name, lang) => ({ name, lang });

it('голоси: точний регіон, інакше — будь-який тієї ж мови', () => {
  const l = [v('a', 'en-US'), v('b', 'en-GB'), v('c', 'uk_UA'), v('d', 'ru-RU')];
  expect(pickVoices(l, 'en-GB').map(x => x.name)).toEqual(['b']);
  expect(pickVoices(l.slice(0, 1), 'en-GB').map(x => x.name)).toEqual(['a']);
  expect(pickVoices(l, 'uk-UA').map(x => x.name)).toEqual(['c']);
  expect(pickVoices(l, 'it-IT')).toEqual([]);
});
it('голоси: коротка назва', () => {
  expect(voiceName('Microsoft Polina Online (Natural) - Ukrainian (Ukraine)')).toBe('Polina');
  expect(voiceName('Microsoft GiuseppeMultilingual Online (Natural) - Italian (Italy)')).toBe('Giuseppe');
  expect(voiceName('Google italiano')).toBe('italiano');
  expect(voiceName('Українська Україна')).toBe('Українська Україна');
});
// tl('…') без списку в словнику валить увесь екран — перевіряємо всі ключі з коду
it('усі списки tl(…) є у словнику', () => {
  const src = readdirSync('src').filter(f => /\.jsx?$/.test(f) && !f.includes('.test.')).map(f => readFileSync('src/' + f, 'utf8')).join('\n');
  const keys = [...new Set([...src.matchAll(/\btl\('(\w+)'\)/g)].map(m => m[1]))];
  expect(keys.length).toBeGreaterThan(5);
  for (const k of keys) expect(Array.isArray(tl(k)), k).toBe(true);
});
