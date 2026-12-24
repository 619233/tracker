// Дані в localStorage за датами:
//   settings: { dark, acc, lang:'uk'|'ru'|'en'|'it', norm:{sleep,water,stress}, habits:[{id,e,n,at (щодня нагадати о 'HH:MM')}], regular:[{id,wd,text,at}], yearly:[{id,md:'MM-DD',text,at,rem}] (щорічні дати, plans.js),
//               remind, remindAt:'21:00' (вечірнє), waterRem (false | {every (год), from, to} — нагадувати пити воду), quiet (true — без нагадувань про плани, задачі, звички), news (побачене «Що нового», news.js), season, sound, birthday:'MM-DD', south (true — Південна півкуля, лише для «Інша країна»), findDays:{'YYYY-MM-DD':тема} (знахідки), finds:{тема:к-сть} (знахідки до етапу 8, без дат), hint (скільки разів тапнули звичку — для підказки), welcomed, toured (знайомство пройдено), touredAt:'YYYY-MM-DD' (коли — кнопка повтору 14 днів) }
//   weeks: {'2026-12-14':{goals:[{id,text,done}]}, '2026-01-01':{ygoals:[…]} (цілі року)}
//   days:  {'2026-12-14':{tasks:[{id,text,done,at:'HH:MM',rem (за скільки хв нагадати)}], habits:{[id]:true}, reg (регулярні вже додано), sleep, water, stress, energy, mood, well, emo:[], thought}}
// Формат близький до таблиць Supabase (етап 4): рядок задачі = id + дата + текст + done + порядок у масиві.
import { NORM } from './calc.js';
import { HABIT_EMOJI, LANGS, setLang, tl } from './i18n.js';

const KEY = 'tracker-v1';

export const newId = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);

// звички за замовчуванням вибраною мовою (як у макеті)
export function defHabits(lang) {
  setLang(lang);
  return tl('habits').map((n, i) => ({ id: newId(), e: HABIT_EMOJI[i], n }));
}

// мова на старті: перша знайома серед мов браузера, інакше українська. Англійський браузер — ще не англомовна людина, а мову видно й на першому екрані
export const langFor = list => (list || []).map(x => x.slice(0, 2).toLowerCase()).find(x => ['uk', 'ru', 'it'].includes(x)) || 'uk';

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.days && s.settings) { migrate(s); save(s); return s; }   // зберігаємо одразу, щоб id звичок були сталими
  } catch {}
  const lang = langFor(navigator.languages);
  return migrate({ settings: { dark: matchMedia?.('(prefers-color-scheme: dark)').matches || false, acc: 0, lang, welcomed: false }, days: {} });
}

// Доповнює старі дані (етапи 1–2) новими полями без втрат.
// Етап 2 зберігав звички за позицією: settings.habits = [[емодзі, назва]], day.habits = [true, false…] → тепер id.
export function migrate(s) {
  const st = s.settings;
  if (!LANGS.includes(st.lang)) st.lang = 'uk';
  st.acc ??= 0; st.dark ??= false;   // без кольору екран не намалювався б зовсім
  st.norm = { ...NORM, ...st.norm };
  st.regular ??= [];
  st.yearly ??= [];       // дні народження й інші щорічні дати (plans.js)
  st.remindAt ??= '21:00';
  st.hint ??= 0;
  st.season ??= true;     // сезонне оформлення
  st.sound ??= true;      // звуки фігурок
  st.country ??= 'ua';    // свята якої країни: ua | pl | de | us | ca | gb | none (інша — лише спільні)
  st.easter ??= 'west';   // для «Інша країна»: західний чи православний Великдень
  st.birthday ??= '';     // 'MM-DD' — день народження для теми «День народження»
  st.welcomed ??= true;
  st.auto ??= false;      // тема «Авто» — як у системі телефона
  st.voice = { v: 0, rate: 1, off: false, ...st.voice };   // голос асистента (voice.js)
  st.tips ??= [];
  st.planRemind ??= true;  // «Заплануй цілі тижня» (неділя ввечері й понеділок), вимикається в «Профілі»         // вкладки, де підказку вже закрили   // дані вже були — вітання не показуємо
  if (!st.habits) st.habits = defHabits(st.lang);
  else if (st.habits.some(Array.isArray)) {
    st.habits = st.habits.map(([e, n]) => ({ id: newId(), e, n }));
    Object.values(s.days).forEach(d => {
      if (Array.isArray(d.habits)) d.habits = Object.fromEntries(st.habits.filter((h, i) => d.habits[i]).map(h => [h.id, true]));
    });
  }
  s.weeks ??= {};
  return s;
}

export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
