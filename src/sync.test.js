// Поки після запуску не звірились із хмарою, застосунок про це знає (знайомство не блимає)
import { expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ auth: null, fail: false, cloud: { settings: [{ data: { welcomed: true, toured: true }, updated_at: '2026-12-15T10:00:00Z' }] } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: (...a) => (h.opts = a[2], {
  auth: { onAuthStateChange: f => { h.auth = f; }, storageKey: 'sb-x-auth-token', signOut: async () => ({ error: new Error('503') }) },
  from: t => ({ select: () => Object.assign(Promise.resolve(h.fail ? { error: new Error('x') } : { data: h.cloud[t] || [] }), { gt: () => Promise.resolve({ data: [] }) }), upsert: async () => ({}) }),
}) }));

it('first: так до першої спроби (і невдалої), далі — ні; дані приходять раніше за «ok»', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.test'); vi.stubEnv('VITE_SUPABASE_KEY', 'k'); vi.useFakeTimers();
  const ls = {}; vi.stubGlobal('localStorage', { getItem: k => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; }, removeItem: k => { delete ls[k]; } });
  vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { addEventListener() {}, visibilityState: 'visible', documentElement: {} });
  const { startSync, run } = await import('./sync.js');
  let s = { settings: { welcomed: true }, days: {}, weeks: {} }; const log = [];
  startSync(() => s, n => { s = n; }, i => log.push([i.st, i.first, !!s.settings.toured]));
  h.fail = true; vi.spyOn(console, 'warn').mockImplementation(() => {});
  h.auth('INITIAL_SESSION', { user: { id: 'u', email: 'a@b.c' } }); await vi.advanceTimersByTimeAsync(5);
  h.fail = false; await run(); await run();
  expect(log).toEqual([['sync', true, false], ['err', false, false], ['sync', false, false], ['ok', false, true], ['sync', false, true], ['ok', false, true]]);
});

it('сесію з адреси сторінки не беремо; «Вийти» прибирає ключ входу, навіть коли сервер не відповів, і не чіпає чужого', async () => {
  const { signOut } = await import('./sync.js');
  expect(h.opts.auth.detectSessionInUrl).toBe(false);
  const ls = { 'sb-x-auth-token': 't', 'tracker-v1': '{}', 'tracker-sync': '{}', other: '1' };
  Object.defineProperties(ls, { getItem: { value: k => ls[k] ?? null }, setItem: { value: (k, v) => { ls[k] = v; } }, removeItem: { value: k => { delete ls[k]; } } });
  vi.stubGlobal('localStorage', ls); vi.stubGlobal('location', { reload: vi.fn() });
  expect(await signOut()).toBe(true);
  expect(Object.keys(ls)).toEqual(['other']);
  expect(location.reload).toHaveBeenCalled();
});

// settings синхронізуються цілим рядком, тож знахідки обох пристроїв обʼєднуємо, хто б не «переміг»
it('злиття з хмарою не губить знахідок', async () => {
  const { merge } = await import('./sync.js');
  const mk = (acc, ...d) => ({ acc, habits: [], findDays: Object.fromEntries(d.map(x => [x, 'winter'])) });
  const both = ['2026-12-17', '2026-12-18'];
  for (const [dirty, first, acc] of [[{}, false, 2], [{ s: 1 }, false, 1], [{ s: 1 }, true, 2], [{}, true, 2]]) {
    const s = { settings: mk(1, both[0]), days: {}, weeks: {} };
    expect(merge(s, [{ k: 's', data: mk(2, both[1]) }], dirty, first, () => 7)).toBe(true);
    expect(Object.keys(s.settings.findDays).sort()).toEqual(both);
    expect(s.settings.acc).toBe(acc);
    expect(dirty.s).toBeTruthy();   // обʼєднане має повернутися в хмару
  }
  // хмара вже знає все — зайвої відправки немає
  const s = { settings: mk(1, both[0]), days: {}, weeks: {} }, dirty = {};
  merge(s, [{ k: 's', data: mk(2, ...both) }], dirty, false, () => 7);
  expect(dirty).toEqual({});
});
