// Емодзі сну: денний змінюється за своїми категоріями й не повторює нічний
import { it, expect } from 'vitest';
import { LIVE } from './State.jsx';
const N = { sleep: 8, water: 2, stress: 5 }, L = LIVE(N), hours = Array.from({ length: 49 }, (_, i) => i / 2), uniq = k => [...new Set(hours.map(L[k].ico))];
it('денний сон змінює емодзі на всьому повзунку', () => { expect(uniq('nap')).toEqual(['🌱', '🐈', '🐑', '🐨', '🐼', '🐢', '🦔', '🦉']); });
it('стільки ж, як у нічного, і порівну — по 3 години', () => { expect(uniq('nap').length).toBe(uniq('sleep').length); expect(hours.map(L.nap.ico).filter(e => e === '🌱').length).toBe(6); expect([2.5, 3, 20.5, 21, 24].map(L.nap.ico)).toEqual(['🌱', '🐈', '🦔', '🦉', '🦉']); });
it('денні емодзі не повторюють нічних', () => { const n = uniq('sleep'); expect(uniq('nap').filter(e => n.includes(e))).toEqual([]); });
