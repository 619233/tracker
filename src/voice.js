// Голос асистента: фрази заздалегідь озвучено (tools/voice/gen.py, модель Supertonic 3) і лежать у public/voice/<голос>/<мова>/<фраза>.mp3.
// Тому на всіх пристроях звучить однаково, без лімітів і ключів. Вибір — settings.voice: { v: 0..2, rate: 0..2, off }.
import { LANGS, li } from './i18n.js';

export const VOICES = 3, RATE = [0.88, 1, 1.15];   // повільно / звичайно / швидко (висота голосу не змінюється)
export const CLIPS = ['hello', 'try', 'saved', 'ok', 'none', 'missing', 'sleep', 'water', 'stress', 'energy', 'mood', 'well', 'thought', 'tell', 'all', 'skip', 'undone', 'confirm', 'done', 'no'];

let audio, turn = 0;
const ready = new Map();   // адреса → Promise<blob-адреса>; через fetch, бо тоді service worker збереже файл і для роботи без інтернету
const load = u => {
  if (!ready.has(u)) ready.set(u, fetch(u).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(URL.createObjectURL).catch(() => { ready.delete(u); return null; }));
  return ready.get(u);
};
export function hush() { turn++; audio?.pause(); }

// сказати фрази поспіль; нова репліка обриває попередню. Не вдалося завантажити чи браузер заборонив звук — лишається текст
export async function speak(clips, { v, rate, off }) {
  hush(); if (off) return;
  const me = turn, a = (audio ??= new Audio()), urls = clips.map(c => load(`./voice/${v + 1}/${LANGS[li()]}/${c}.mp3`));
  for (const p of urls) {
    const u = await p; if (me !== turn) return; if (!u) continue;
    a.src = u; a.playbackRate = RATE[rate] ?? 1;
    const end = new Promise(r => { a.onended = a.onpause = a.onerror = r; });
    try { await a.play(); } catch { return; }
    await end; if (me !== turn) return;
  }
}
