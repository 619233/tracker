// «Що нового» після оновлення: один показ на вкладку, де щось змінилось (ключ — вкладка, тож двох на одну бути не може).
// Рамка охоплює все, що підходить під селектор: «а, б» — обидві картки разом (текст про обидві — і рамка на обидві).
// Нове оновлення: змінити v, вкладки й тексти news_* в i18n.js. Побачене — settings.news, спільне для всіх пристроїв.
export const NEWS = { v: '2026-12-17', tabs: { today: ['.card.o2'], week: ['.goals-c, .goals-c + .card', 'header.top'], set: ['.menu', 'header.top'] } };
export const newsSteps = Object.entries(NEWS.tabs).map(([tab, sels]) => [tab, sels, 'news_' + tab]);
