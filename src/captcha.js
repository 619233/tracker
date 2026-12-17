// Захист від ботів (Cloudflare Turnstile) перед надсиланням листа з кодом: без нього хтось міг би вичерпати ліміт листів.
// Ключ сайту публічний (приватний — лише в Supabase → Attack Protection). Порожній — перевірки немає, вхід працює як раніше.
export const SITE_KEY = '0x4AAAAAAGyfKwgpIdjIrtQu';

let api;   // скрипт Cloudflare вантажимо лише тоді, коли людина просить код
const loadApi = () => (api ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onload = () => ok(window.turnstile); s.onerror = () => { api = null; s.remove(); no(new Error('captcha')); };
  document.head.append(s);
}));

// одноразовий токен; здебільшого сам, а якщо Cloudflare сумнівається — у box зʼявиться поле «Я людина»
export async function captcha(box, language, key = SITE_KEY) {
  if (!key) return undefined;
  const ts = await loadApi(), el = box.appendChild(document.createElement('div'));
  let id, slow, again = true;
  try {
    return await new Promise((ok, no) => {
      const fail = code => {
        // 3…/6… — Cloudflare засумнівався в браузері: одна нова спроба. Решта (110… — налаштування) сама не мине.
        if (again && /^[36]/.test(code)) { again = false; ts.reset(id); } else no(Object.assign(new Error('captcha'), { code }));
        return true;
      };
      slow = setTimeout(() => no(new Error('captcha')), 120000);   // щоб кнопка не лишилась заблокованою назавжди
      id = ts.render(el, { sitekey: key, language, appearance: 'interaction-only', retry: 'never', callback: ok,
        'error-callback': fail, 'timeout-callback': fail, 'unsupported-callback': fail });
    });
  } finally { clearTimeout(slow); if (id) ts.remove(id); el.remove(); }
}
