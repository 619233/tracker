// Ключі для нагадувань (VAPID), один раз: node scripts/vapid.mjs
// Публічний — у src/vapid.js (його можна в git), приватний — лише в буфер обміну → Supabase → Secrets → VAPID_KEY.
// Нові ключі (--new) роблять старі підписки недійсними: пристрої підпишуться знову, коли відкриють трекер.
import { generateKeyPairSync } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../src/vapid.js', import.meta.url), code = readFileSync(file, 'utf8');
if (!code.includes("''") && !process.argv.includes('--new')) {
  console.log('Ключі вже створено. Якщо приватний загубився — запустіть з --new.');
  process.exit(1);
}
const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
execFileSync('clip', { input: `${x}.${y}.${d}` });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString('base64url');
writeFileSync(file, code.replace(/'[^']*';/, `'${pub}';`));
console.log('Готово: публічний ключ — у src/vapid.js, приватний — у буфері обміну. Вставте його в секрет VAPID_KEY.');
