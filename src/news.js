// «Що нового» після оновлення: один показ на вкладку, навіть якщо людина пропустила кілька оновлень, —
// тоді в одному вікні будуть тексти всіх непобачених, від новішого до старішого, а рамка охопить усе, про що вони.
// Нове оновлення: дописати рядок ПЕРШИМ (v — дата; друге за день — '2026-12-17b') і тексти <ключ> та <ключ>t в i18n.js.
// Тримаємо до 3 останніх: довше вже ніхто не читає; старий рядок разом із текстами видаляємо.
// Побачене — settings.news, спільне для всіх пристроїв. Рамка охоплює все під селектором: «а, б» — обидві картки.
export const NEWS = [
  { v: '2026-12-18', tabs: { today: ['.card.o4 .sl:has(.wbell)', 'news_water'] } },
  { v: '2026-12-17', tabs: { today: ['.card.o2', 'news_today'], week: ['.goals-c, .goals-c + .card', 'news_week'], set: ['.menu', 'news_set'] } },
];
// не відкочуємо назад: стара версія застосунку на іншому пристрої не має показувати все знову
export const newsSeen = seen => (seen > NEWS[0].v ? seen : NEWS[0].v);
// кнопка повтору — лише 14 днів після оновлення, далі це вже не нове
export const newsFresh = (now = Date.now()) => now - Date.parse(NEWS[0].v.slice(0, 10)) < 14 * 864e5;
export function newsSteps(seen, all = NEWS) {
  const fresh = all.filter(n => n.v > (seen || ''));
  return ['today', 'week', 'year', 'set'].map(tab => [tab, fresh.map(n => n.tabs[tab]).filter(Boolean)]).filter(([, l]) => l.length)
    .map(([tab, l]) => [tab, [[...new Set(l.map(x => x[0]))].join(', '), 'header.top'], l.map(x => x[1])]);
}
