import { it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { VOICES, CLIPS } from './voice.js';
import { tl, LANGS } from './i18n.js';

it('кожну фразу озвучено всіма голосами й мовами', () => {
  for (let v = 1; v <= VOICES; v++) for (const l of LANGS) for (const c of CLIPS) expect(statSync(`public/voice/${v}/${l}/${c}.mp3`).size, `${v}/${l}/${c}`).toBeGreaterThan(1500);
  const used = [...readFileSync('src/Assist.jsx', 'utf8').matchAll(/NEED = \[(.*?)\]/g)][0][1].match(/\w+/g);   // поля, про які питає асистент
  for (const k of used) expect(CLIPS).toContain(k);
});
// tl('…') без списку в словнику валить увесь екран — перевіряємо всі ключі з коду
it('усі списки tl(…) є у словнику', () => {
  const src = readdirSync('src').filter(f => /\.jsx?$/.test(f) && !f.includes('.test.')).map(f => readFileSync('src/' + f, 'utf8')).join('\n');
  const keys = [...new Set([...src.matchAll(/\btl\('(\w+)'\)/g)].map(m => m[1]))];
  expect(keys.length).toBeGreaterThan(5);
  for (const k of keys) expect(Array.isArray(tl(k)), k).toBe(true);
});
