// Голос асистента: системні голоси пристрою (speechSynthesis) + тон і швидкість.
// Набір голосів на телефоні й ПК різний, тому вибір зберігаємо на пристрої, а не в синхронізованих налаштуваннях.
import { locale } from './i18n.js';

const KEY = 'tracker-voice', syn = globalThis.speechSynthesis;
export const PITCH = [0.75, 1, 1.3], RATE = [0.85, 1, 1.2];   // глибший / звичайний / вищий; повільно / звичайно / швидко
syn?.getVoices();   // Chrome завантажує список не одразу — просимо заздалегідь

const norm = l => l.toLowerCase().replace('_', '-');   // Android пише «uk_UA»
// голоси мови loc: спершу точний регіон (en-GB), якщо немає — будь-який; не більше 8
export function pickVoices(list, loc) {
  const l = norm(loc), any = list.filter(v => norm(v.lang).split('-')[0] === l.split('-')[0]), exact = any.filter(v => norm(v.lang) === l);
  return (exact.length ? exact : any).slice(0, 8);
}
// «Microsoft Polina Online (Natural) - Ukrainian (Ukraine)» → «Polina»
export const voiceName = n => n.match(/^Microsoft (\p{L}+?)(?:Multilingual)?(?=\s|$)/u)?.[1] || n.replace(/^Google /, '');

export function loadVoice() {
  let v; try { v = JSON.parse(localStorage.getItem(KEY)); } catch {}
  return { off: false, pitch: 1, rate: 1, ...v, by: { ...v?.by } };   // by: { мова: voiceURI }
}
export function saveVoice(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} dispatchEvent(new Event(KEY)); }
export const onVoiceChange = fn => { addEventListener(KEY, fn); return () => removeEventListener(KEY, fn); };   // голос вимкнули у вікні асистента — оновити картку в «Профілі»

export const voices = () => pickVoices(syn?.getVoices() || [], locale());
export const current = (v, list = voices()) => list.find(x => x.voiceURI === v.by[locale()]) || list[0];
export const hush = () => syn?.cancel();
export const onVoices = fn => { syn?.addEventListener?.('voiceschanged', fn); return () => syn?.removeEventListener?.('voiceschanged', fn); };

// немає голосу мови інтерфейсу на пристрої — лише текст
export function speak(txt, v = loadVoice()) {
  const x = !v.off && current(v); if (!x) return;
  const u = new SpeechSynthesisUtterance(txt.replace(/[«»]/g, ''));
  u.lang = locale(); u.voice = x; u.pitch = PITCH[v.pitch] ?? 1; u.rate = RATE[v.rate] ?? 1;
  hush(); syn.speak(u);
}
