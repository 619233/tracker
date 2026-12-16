// Перевірка «я людина»: токен одноразовий, віджет завжди прибираємо, невдача — зрозуміла помилка
import { beforeEach, expect, it, vi } from 'vitest';
import { captcha } from './captcha.js';

const el = () => ({ remove: vi.fn() }), box = { appendChild: x => x };
let ts, act;
beforeEach(() => {
  ts = { render: vi.fn((_, o) => { queueMicrotask(() => act(o)); return 'w'; }), remove: vi.fn() };
  vi.stubGlobal('window', { turnstile: ts });
  vi.stubGlobal('document', { createElement: el, head: { append: s => s.onload() } });
});
it('без ключа перевірки немає', async () => { expect(await captcha(box, 'uk', '')).toBe(undefined); });
it('успіх віддає токен, помилка — «captcha»; віджет прибрано в обох випадках', async () => {
  const first = ts; act = o => o.callback('tok'); expect(await captcha(box, 'uk', 'k')).toBe('tok'); expect(ts.remove).toHaveBeenCalledTimes(1);
  act = o => o['error-callback'](); await expect(captcha(box, 'uk', 'k')).rejects.toThrow('captcha'); expect(first.remove).toHaveBeenCalledTimes(2);
});
