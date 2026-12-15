import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

// відбиток усіх звуків: замінили запис — адреса змінюється, і пристрої не грають старий зі свого кешу
const snd = createHash('md5');
for (const f of readdirSync('public/snd').sort()) if (f.endsWith('.mp3')) snd.update(f).update(readFileSync('public/snd/' + f));

// порт 5174: 5173 зайнятий сервером макета («maket»)
export default defineConfig({
  plugins: [preact()],
  base: './',
  define: { __SND__: JSON.stringify(snd.digest('hex').slice(0, 8)) },
  server: { port: 5174, strictPort: true, host: '127.0.0.1' },
  test: { environment: 'node' },
});
