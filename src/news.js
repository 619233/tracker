// «Що нового» після оновлення: кожне непобачене оновлення — окремі кроки зі своєю підсвіткою. Пропустила людина кілька —
// кроків просто більше: по вкладках, щоб не стрибати туди-сюди, а на вкладці — від новішого до старішого.
// Нове оновлення: дописати рядок ПЕРШИМ (v — дата; друге за день — '2026-12-17b') і тексти <ключ> та <ключ>t в i18n.js.
// Рядки, старші за 2 місяці, видаляємо разом із текстами. Побачене — settings.news, спільне для всіх пристроїв.
export const NEWS = [
  { v: '2026-12-18b', tabs: { today: ['nav.tabs .mic', 'news_ai'], set: ['.mi[data-k=habits]', 'news_icon'] } },
  { v: '2026-12-18', tabs: { today: ['.card.o4 .sl:has(.wbell)', 'news_water'] } },
  { v: '2026-12-17', tabs: { today: ['.card.o2', 'news_today'], week: ['.goals-c, .goals-c + .card', 'news_week'], set: ['.menu', 'news_set'] } },
];
// не відкочуємо назад: стара версія застосунку на іншому пристрої не має показувати все знову
export const newsSeen = seen => (seen > NEWS[0].v ? seen : NEWS[0].v);
// кнопка повтору — лише 14 днів після оновлення, далі це вже не нове
export const newsFresh = (now = Date.now()) => now - Date.parse(NEWS[0].v.slice(0, 10)) < 14 * 864e5;
export function newsSteps(seen, all = NEWS) {
  const fresh = all.filter(n => n.v > (seen || ''));
  return ['today', 'week', 'year', 'set'].flatMap(tab => fresh.filter(n => n.tabs[tab]).map(({ tabs: { [tab]: [q, key] } }) => [tab, [q, 'header.top'], key]));
}
