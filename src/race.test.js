// Інший пристрій записав той самий день між нашим читанням і відправкою: його задача не губиться
import { expect, it, vi } from 'vitest';

const h = vi.hoisted(() => { const c = { rows: {}, n: 0, onPull: null }; c.put = (t, k, data) => { (c.rows[t] ??= {})[k] = { [{ days: 'day', weeks: 'week' }[t] || 'user_id']: k, data, updated_at: `2026-12-16T10:00:${String(++c.n).padStart(2, '0')}Z` }; }; return c; });
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({
  auth: { onAuthStateChange: f => { h.auth = f; }, storageKey: 'x' },
  from: t => {
    const col = { days: 'day', weeks: 'week' }[t] || 'user_id', page = (a, b) => { const r = { data: Object.values(h.rows[t] || {}).slice(a, b + 1) }; if (t === 'days') { h.onPull?.(); h.onPull = null; } return Promise.resolve(r); };
    return {
      select: () => ({ order: () => ({ range: (a, b) => { const q = { gt: () => q, then: (...f) => page(a, b).then(...f) }; return q; } }) }),
      upsert: (rows, o) => ({ select: async () => ({ data: rows.filter(r => !(o?.ignoreDuplicates && h.rows[t]?.[r[col]])).map(r => (h.put(t, r[col], r.data), r)) }) }),
      update: ({ data }) => { let k, le; const q = { eq: (c, v) => { if (c === col) k = v; return q; }, lte: (c, v) => { le = v; return q; }, select: async () => (h.rows[t][k].updated_at > le ? { data: [] } : (h.put(t, k, data), { data: [{ [col]: k }] })) }; return q; },
    };
  },
}) }));

it('одночасна правка двох пристроїв', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.test'); vi.stubEnv('VITE_SUPABASE_KEY', 'k'); vi.useFakeTimers();
  const ls = {}; vi.stubGlobal('localStorage', { getItem: k => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; }, removeItem: k => { delete ls[k]; } });
  vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { addEventListener() {}, visibilityState: 'visible', documentElement: {} });
  const { startSync, track } = await import('./sync.js'), D = '2026-12-16', T = id => ({ id, text: id, done: false });
  h.put('settings', 'u', { welcomed: true, habits: [] }); h.put('days', D, { tasks: [T('a')], habits: {} });
  let s = { settings: { welcomed: true, habits: [] }, days: {}, weeks: {} };
  startSync(() => s, n => { s = n; }, () => {});
  h.auth('INITIAL_SESSION', { user: { id: 'u', email: 'a@b.c' } }); await vi.advanceTimersByTimeAsync(5000);
  expect(s.days[D].tasks.map(t => t.id)).toEqual(['a']);
  s = structuredClone(s); s.days[D].tasks.push(T('тут')); track(s);
  h.onPull = () => h.put('days', D, { tasks: [T('a'), T('там')], habits: {} });   // саме між читанням і відправкою
  await vi.advanceTimersByTimeAsync(20000);
  const ids = x => x.tasks.map(t => t.id).sort();
  expect(ids(h.rows.days[D].data)).toEqual(['a', 'там', 'тут']); expect(ids(s.days[D])).toEqual(['a', 'там', 'тут']);
});
