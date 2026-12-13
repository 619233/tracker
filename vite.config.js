import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// порт 5174: 5173 зайнятий сервером макета («maket»)
export default defineConfig({
  plugins: [preact()],
  base: './',
  server: { port: 5174, strictPort: true, host: '127.0.0.1' },
  test: { environment: 'node' },
});
