// Фігурки Microsoft Fluent Emoji 3D (MIT, public/fig/LICENSE.txt; зменшено до 128 px і WebP — ~4 КБ кожна): однакові на всіх телефонах і ПК.
// Файл названо кодами символів без FE0F, напр. 🦊 → 1f98a.webp. Чого немає — лишається звичайним емодзі. 🇺🇦 — свій малюнок (у Fluent прапорів немає; Windows показує його як «UA»).
const HAVE = new Set(['1f1fa-1f1e6','1f30a','1f317','1f319','1f31f','1f32b','1f330','1f331','1f332','1f337','1f338','1f339','1f33a','1f33b','1f33c','1f33e','1f33f','1f341','1f342','1f343','1f344','1f34a','1f34b','1f34e','1f34f','1f350','1f352','1f353','1f35e','1f36a','1f36b','1f36c','1f36d','1f36f','1f370','1f375','1f377','1f379','1f37e','1f380','1f381','1f382','1f383','1f384','1f385','1f386','1f389','1f390','1f3a9','1f3af','1f3b6','1f3c5','1f401','1f407','1f408-200d-2b1b','1f410','1f411','1f41a','1f41d','1f41e','1f41f','1f423','1f425','1f426','1f427','1f430','1f43b','1f43e','1f43f','1f44b','1f47b','1f47c','1f48c','1f493','1f495','1f496','1f497','1f498','1f499','1f49b','1f49d','1f4a4','1f4a5','1f4a7','1f4d6','1f514','1f54a','1f56f','1f577','1f578','1f605','1f635','1f642','1f6b6','1f6f7','1f917','1f92b','1f942','1f955','1f95a','1f95b','1f963','1f965','1f971','1f973','1f976','1f980','1f986','1f987','1f989','1f98a','1f98b','1f98c','1f994','1f9b4','1f9c1','1f9ca','1f9d8','1f9f8','1f9fa','1faa6','1fab6','1fad6','1fad9','1fae7','2600','2603','2615','26f8','2728','2744','2764','2b50']);
const key = e => [...e].filter(c => c !== '️').map(c => c.codePointAt(0).toString(16)).join('-');
const BASE = (import.meta.env?.BASE_URL ?? '/') + 'fig/';   // ?? — щоб модуль вантажився й поза Vite (перевірки в node)
export const picUrl = e => HAVE.has(key(e)) ? BASE + key(e) + '.webp' : null;   // і для <image> усередині SVG (гілки)
export const pic = e => { const u = picUrl(e); return u ? `<img class="fl" src="${u}" alt="" draggable="false">` : e; };
// заздалегідь вантажимо картинки теми, щоб шматочки вибуху й фігурки не зʼявлялись порожніми на повільному інтернеті
const done = new Set();
export const preload = list => list.forEach(e => { const u = e && picUrl(e); if (u && !done.has(u)) { done.add(u); new Image().src = u; } });
// текст із емодзі → безпечний HTML, де емодзі замінено картинками (репліки фігурок, ачівки): старі телефони не мають нових емодзі
export const EMO = /[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*️?/gu;   // прапор — пара літер-індикаторів
const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const picText = t => esc(t).replace(EMO, pic);
