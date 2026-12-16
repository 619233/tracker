// Поки після запуску не звірились із хмарою, застосунок про це знає (знайомство не блимає)
import { expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ auth: null, fail: false, cloud: { settings: [{ data: { welcomed: true, toured: true }, updated_at: '2026-12-15T10:00:00Z' }] } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({
  auth: { onAuthStateChange: f => { h.auth = f; } },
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
