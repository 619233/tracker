// Перевірка «я людина»: токен одноразовий, віджет завжди прибираємо, невдача — зрозуміла помилка
import { beforeEach, expect, it, vi } from 'vitest';
import { captcha } from './captcha.js';

const el = () => ({ remove: vi.fn() }), box = { appendChild: x => x };
let act;
const ts = { render: vi.fn((_, o) => { queueMicrotask(() => act(o)); return 'w'; }), remove: vi.fn() };   // один на файл: captcha.js запамʼятовує скрипт
beforeEach(() => {
  ts.remove.mockClear();
  vi.stubGlobal('window', { turnstile: ts });
  vi.stubGlobal('document', { createElement: el, head: { append: s => s.onload() } });
});
it('без ключа перевірки немає', async () => { expect(await captcha(box, 'uk', '')).toBe(undefined); });
it('Cloudflare відмовив — одна нова спроба, далі помилка з кодом; заборонену адресу не повторюємо', async () => {
  let n = 0, opt; ts.reset = vi.fn(() => queueMicrotask(() => act(opt)));
  act = o => { opt = o; n++ ? o.callback('tok2') : o['error-callback']('600010'); }; expect(await captcha(box, 'uk', 'k')).toBe('tok2'); expect(ts.reset).toHaveBeenCalledTimes(1);
  act = o => { opt = o; o['error-callback']('600010'); }; await expect(captcha(box, 'uk', 'k')).rejects.toMatchObject({ message: 'captcha', code: '600010' }); expect(ts.reset).toHaveBeenCalledTimes(2);
  act = o => o['error-callback']('110200'); await expect(captcha(box, 'uk', 'k')).rejects.toMatchObject({ code: '110200' }); expect(ts.reset).toHaveBeenCalledTimes(2);
});
it('успіх віддає токен, помилка — «captcha»; віджет прибрано в обох випадках', async () => {
  act = o => o.callback('tok'); expect(await captcha(box, 'uk', 'k')).toBe('tok'); expect(ts.remove).toHaveBeenCalledTimes(1);
  act = o => o['error-callback'](); await expect(captcha(box, 'uk', 'k')).rejects.toThrow('captcha'); expect(ts.remove).toHaveBeenCalledTimes(2);
});
