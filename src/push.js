// Нагадування при закритому трекері: підписка цього пристрою на push. Надсилає supabase/functions/remind, показує public/sw.js.
import { VAPID } from './vapid.js';

const b64 = b => b && btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// true — підписано; помилка — не вдалося (лишається таймер). При кожному відкритті оновлює часовий пояс і підписку
export async function pushOn(sb) {
  if (!VAPID || !('PushManager' in window)) throw new Error('no push');
  const { pushManager: pm } = await navigator.serviceWorker.ready;
  let sub = await pm.getSubscription();
  if (sub && b64(sub.options.applicationServerKey) !== VAPID) { await sub.unsubscribe(); sub = null; }   // ключ замінили
  sub ??= await pm.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID });
  const { error } = await sb.rpc('push_save', { p_endpoint: sub.endpoint, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    p_key: b64(sub.getKey('p256dh')), p_auth: b64(sub.getKey('auth')) });   // ними сервер шифрує текст плану для цього пристрою
  if (error) throw error;
  return true;
}

// вихід з акаунта: цьому пристрою більше не нагадуємо (якщо рядок не видалився — сервер прибере його за відповіддю 410)
export async function pushOff(sb) {
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
    if (!sub) return;
    await sb.from('push_subs').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  } catch (e) { console.warn('push', e); }
}

// тексти сповіщень мовою інтерфейсу — для service worker (словника й localStorage він не бачить)
export const pushTexts = list => globalThis.caches?.open('tracker-msg')
  .then(c => c.put('./remind', new Response(JSON.stringify(list)))).catch(() => {});
