import { defineConfig, loadEnv } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

// відбиток усіх звуків: замінили запис — адреса змінюється, і пристрої не грають старий зі свого кешу
const snd = createHash('md5');
for (const f of readdirSync('public/snd').sort()) if (f.endsWith('.mp3')) snd.update(f).update(readFileSync('public/snd/' + f));

// CSP: навіть якщо колись знайдеться XSS, чужий скрипт не запуститься і не відправить щоденник на сторонню адресу.
// GitHub Pages не дає своїх заголовків, тому через <meta>; лише в збірці — у dev Vite сам вставляє скрипти в сторінку.
const csp = api => ({ name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: [
  "default-src 'self'", "script-src 'self' https://challenges.cloudflare.com", 'frame-src https://challenges.cloudflare.com', `connect-src 'self' ${api}`, "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com',
  "img-src 'self' data:", "media-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ') } }] });

// порт 5174: 5173 зайнятий сервером макета («maket»)
export default defineConfig(({ mode }) => ({
  plugins: [preact(), csp(loadEnv(mode, '.', 'VITE_').VITE_SUPABASE_URL || '')],
  base: './',
  define: { __SND__: JSON.stringify(snd.digest('hex').slice(0, 8)) },
  server: { port: 5174, strictPort: true, host: '127.0.0.1' },
  test: { environment: 'node' },
}));
