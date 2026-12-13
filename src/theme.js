// Кольори — з Code.gs (THEMES / ACCENTS / DAY_COLORS), як у макеті сьогодні.html
// [назва (переклади — i18n.js, accents), світла тема, темна тема]
export const ACCENTS = [
  ['Графіт / Срібло', '#475569', '#CBD5E1'], ['Смарагд / Золото', '#0D4C3C', '#EFC07B'], ['Сапфір / Лаванда', '#3B6A9C', '#B4C6FC'],
  ['Вишня / Корал', '#9E3B4B', '#E39E9E'], ['Хвойний ліс / Мʼята', '#326B53', '#97C7AE'], ['Пильна троянда', '#84556B', '#E2A8BE'],
  ['Шиферний ірис', '#545B8C', '#C7BFE6'],
];
export const DAY_COLORS = {
  light: ['#7E9F85', '#6F93B8', '#8F82AD', '#B87882', '#C2886B', '#B39A5E', '#789AA6'],
  dark: ['#6FB89A', '#6CB4EE', '#A78BFA', '#E07A8E', '#E6A17C', '#DFC16E', '#96BAC6'],
};

// CSS-змінні теми для кореня застосунку (решта палітри — у styles.css, класи .app і .app.dark)
export function themeVars(dark, acc, dayIdx) {
  const dc = DAY_COLORS[dark ? 'dark' : 'light'];
  return {
    '--acc': ACCENTS[acc][dark ? 2 : 1],
    '--day': dc[dayIdx],
    // сонце в ілюстраціях — колір дня, але пн і нд зеленуваті, тож для них теплий золотий
    '--sun': dayIdx === 0 || dayIdx === 6 ? (dark ? '#E2B866' : '#D9A04F') : dc[dayIdx],
  };
}
