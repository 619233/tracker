// «Що нового» після оновлення: кожне непобачене оновлення — окремі кроки зі своєю підсвіткою. Пропустила людина кілька —
// кроків більше (до 5): по вкладках, щоб не стрибати туди-сюди, а на вкладці — від новішого до старішого.
// Нове оновлення: дописати рядок ПЕРШИМ (v — дата; друге за день — '2026-12-17b') і тексти <ключ> та <ключ>t в i18n.js.
// Доробки до того самого — не нове оновлення: правимо текст наявного кроку, а v не чіпаємо, щоб вікно не зʼявлялося знову.
// Рядки, старші за 2 місяці, видаляємо разом із текстами. Побачене — settings.news, спільне для всіх пристроїв.
export const NEWS = [
  { v: '2026-12-25', tabs: { today: ['.card.o4 .sl', 'news_sleep'], set: ['.mi[data-k=norms]', 'news_nap'] } },
  { v: '2026-12-22', tabs: { today: ['nav.tabs .mic', 'news_talk'] } },
  { v: '2026-12-18e', tabs: { today: ['.card.o2', 'news_edit'] } },
  { v: '2026-12-18d', tabs: { set: ['.mi[data-k=habits]', 'news_icon'] } },
  { v: '2026-12-18b', tabs: { today: ['nav.tabs .mic', 'news_ai'] } },
  { v: '2026-12-18', tabs: { today: ['.card.o4 .sl:has(.wbell)', 'news_water'] } },
  { v: '2026-12-17', tabs: { today: ['.card.o2', 'news_today'], week: ['.goals-c, .goals-c + .card', 'news_week'], set: ['.menu', 'news_set'] } },
];
// не відкочуємо назад: стара версія застосунку на іншому пристрої не має показувати все знову
export const newsSeen = seen => (seen > NEWS[0].v ? seen : NEWS[0].v);
// кнопка повтору — лише 14 днів після оновлення, далі це вже не нове
export const newsFresh = (now = Date.now()) => now - Date.parse(NEWS[0].v.slice(0, 10)) < 14 * 864e5;
// не більше 5 кроків, скільки б людина не пропустила: 4 найновіші з підсвіткою, а решта — одним списком назв наприкінці
const TABS = ['today', 'week', 'year', 'set'];
export function newsSteps(seen, all = NEWS) {
  const fresh = all.filter(n => n.v > (seen || '')).flatMap(n => TABS.filter(tab => n.tabs[tab]).map(tab => [tab, [n.tabs[tab][0], 'header.top'], n.tabs[tab][1]]));
  const top = fresh.slice(0, fresh.length > 5 ? 4 : 5), rest = fresh.slice(top.length).map(x => x[2]);
  top.sort((a, b) => TABS.indexOf(a[0]) - TABS.indexOf(b[0]));
  return rest.length ? [...top, [top.at(-1)[0], [], rest]] : top;
}
