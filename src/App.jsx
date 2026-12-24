import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isoDate, addDays, weekday, move, clamp, fullDay, dayPct, addRegular, dayEmpty, seasonKey, isSouth, planMonday } from './calc.js';
import { setDeco, placeDeco, applyDeco, initDecor } from './decor.js';
import { themeVars } from './theme.js';
import { Icon } from './icons.jsx';
import { load, save } from './store.js';
import { t, setLang } from './i18n.js';
import { sb, startSync, track, adopt } from './sync.js';
import { pushOn, pushTexts } from './push.js';
import { notifyTexts } from './notify.js';
import { Ask } from './Ask.jsx';
import { yearlyOn, duePlans, fireAt, movePlan } from './plans.js';
import { Profile, Welcome } from './Profile.jsx';
import { buzz, bump, flushBumps, celebrate, settled } from './fx.js';
import { Today } from './Today.jsx';
import { Week } from './Week.jsx';
import { Year } from './Year.jsx';
import { Assist } from './Assist.jsx';
import { Tour } from './Tour.jsx';
import { newsSeen, newsSteps } from './news.js';

let paintDone = null;
const TIPS = { today: 'tip_today', week: 'tip_week', year: 'tip_year' };   // підказка при першому відкритті вкладки   // завершує View Transition, коли Preact намалював новий стан

export function App() {
  const cur = useRef(null);
  cur.current ??= load();
  const [s, setS] = useState(cur.current);
  const today = isoDate(new Date());
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState('today');
  const [sec, setSec] = useState(null);   // відкритий розділ «Профілю» або null — меню
  const [yr, setYr] = useState(+today.slice(0, 4));   // рік на вкладці «Рік» (тут, щоб гортати свайпом і стрілками)
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)'), f = e => setSysDark(e.matches);
    m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);
  const [voice, setVoice] = useState(false);   // вікно асистента дня (етап 6) — для дня, вибраного на екрані
  // тап по вечірньому нагадуванню: асистент на сьогодні; по плану — його день (застосунок закритий — ?assist=1 / ?day=…, відкритий — повідомлення від service worker)
  const openAssist = () => { setDate(isoDate(new Date())); setTab('today'); setVoice(true); };
  useEffect(() => {
    const q = new URLSearchParams(location.search), show = d => { if (/^\d{4}-\d\d-\d\d$/.test(d) && addDays(d, 0) === d) { setDate(d); setTab('today'); setVoice(false); } };
    if (q.has('assist') || q.has('day')) { history.replaceState(null, '', location.pathname); q.has('day') ? show(q.get('day')) : openAssist(); }
    const f = e => (e.data?.assist ? openAssist() : e.data?.day && show(e.data.day));
    navigator.serviceWorker?.addEventListener('message', f); return () => navigator.serviceWorker?.removeEventListener('message', f);
  }, []);
  const [undo, setUndo] = useState(null);   // { text, restore, n } — останнє видалене (задача, звичка…) і як його повернути
  const enter = useRef(true);               // картки «виростають» по черзі лише при першому відкритті
  const scroll = useRef();
  const st = useRef(); st.current = { date, tab, yr };

  // зміна даних: копія → правка → збереження (одразу, без чекання перемальовування)
  // shortcut: копіюємо весь стан; за 10 років записів на слабкому телефоні це ~0,3 с на тап — тоді копіювати лише змінений день
  const update = fn => { const n = structuredClone(cur.current); fn(n); cur.current = n; save(n); track(n); setS(n); };

  // синхронізація з Supabase: дані з хмари приходять сюди (уже збережені в localStorage)
  const [sync, setSync] = useState({ st: 'off' });
  useEffect(() => startSync(() => cur.current, n => { cur.current = n; setS(n); }, setSync), []);
  // трекер відкрито ще в одній вкладці: беремо її зміни, інакше наступна правка тут стерла б їх; вийшли там — виходимо й тут
  useEffect(() => {
    const f = e => { if (e.key !== 'tracker-v1') return; if (!e.newValue) return location.reload();
      const n = JSON.parse(e.newValue); cur.current = n; adopt(n); setS(n); };
    addEventListener('storage', f); return () => removeEventListener('storage', f);
  }, []);
  // Настав новий день, а трекер відкритий (чи згорнутий) ще з учора — переходимо на сьогодні, щоб записи не потрапили у вчора.
  // Але не тоді, коли людина саме дописує вчорашній день: лише після 10 хв без дотиків. Перемальовує нас синхронізація (раз на 10 с)
  const touched = useRef(Date.now()), wasToday = useRef(today);
  useEffect(() => {
    const f = () => { touched.current = Date.now(); };
    addEventListener('pointerdown', f, true); addEventListener('keydown', f, true);
    return () => { removeEventListener('pointerdown', f, true); removeEventListener('keydown', f, true); };
  }, []);
  useEffect(() => {
    const was = wasToday.current; if (was === today || voice || Date.now() - touched.current < 6e5) return;
    wasToday.current = today;
    if (date === was) setDate(today);
    if (yr === +was.slice(0, 4)) setYr(+today.slice(0, 4));
  });

  // без входу закрито асистента й більшість «Профілю»: замість дії — віконце «увійди» (ask = 'lock').
  // Записи гостя це не чіпає. Без налаштованого Supabase (st = 'off') входу немає — тож і замків немає.
  const member = sync.st === 'off' || sync.member;
  // поки не звірились із хмарою (знайомство могли пройти на іншому пристрої), його не показуємо — інакше воно блимне й зникне
  const settling = !!sb && (sync.st === 'off' || (sync.first && sync.st === 'sync'));
  const [ask, setAsk] = useState(null);   // null | 'lock' | 'blocked'

  // перехід між днями/вкладками (View Transitions: екран перетікає; у старих браузерах — без анімації)
  const go = (fn, dir) => {
    if (!document.startViewTransition) return fn();
    document.documentElement.dataset.dir = dir > 0 ? 'next' : dir < 0 ? 'prev' : 'fade';
    const vt = document.startViewTransition(() => new Promise(r => { paintDone = r; fn(); setTimeout(r, 200); }));
    vt.ready.catch(() => {});   // швидкі перемикання переривають попередній перехід — це нормально
    // поки йде перехід (0,4 с), дотики до екрана й вкладок браузер віддає <html>, тобто губить (зокрема другий тап подвійного):
    // завершуємо анімацію й передаємо дотик кнопці, що під пальцем
    const miss = e => {
      if (e.target !== document.documentElement) return;
      vt.skipTransition(); requestAnimationFrame(() => document.elementFromPoint(e.clientX, e.clientY)?.closest('button')?.click());
    };
    addEventListener('click', miss); vt.finished.finally(() => removeEventListener('click', miss));
  };
  const setDay = (d, dir) => { if (d !== st.current.date) go(() => setDate(d), dir); };
  // крок свайпу / стрілок: на «Сьогодні» — день, на «Тижні» — тиждень
  const step = dir => (st.current.tab === 'year' ? go(() => setYr(st.current.yr + dir), dir)
    : setDay(addDays(st.current.date, st.current.tab === 'week' ? 7 * dir : dir), dir));
  const openDay = d => go(() => { setDate(d); setTab('today'); }, 0);
  // кнопки «Сьогодні» / «Цей тиждень» / «Цей рік» і подвійний тап по вкладці
  const goToday = () => setDay(today, st.current.date > today ? -1 : 1);
  const goYear = () => { const cy = +today.slice(0, 4); if (st.current.yr !== cy) go(() => setYr(cy), cy < st.current.yr ? -1 : 1); };

  // правка одного дня (задачі, звички, стан); конфеті — лише в момент закриття дня на 100%
  const editDay = (date, fn) => {
    let was, after;   // рахуємо по свіжих даних, а не по пропсах (кілька швидких тапів до перемальовування)
    update(n => {
      const d = n.days[date] ??= { tasks: [] }, H = n.settings.habits; d.habits ??= {};
      was = dayPct(fullDay(d, H)); fn(d); after = dayPct(fullDay(d, H));
    });
    if (after === 1 && was < 1) requestAnimationFrame(celebrate);
  };

  useLayoutEffect(() => {
    flushBumps();
    placeDeco(); applyDeco();   // сезонні прикраси — поверх щойно намальованого
    if (paintDone) { scroll.current.scrollTop = 0; paintDone(); paintDone = null; }
    enter.current = false;
  });

  // клавіатура: ←/→ — інший день; Alt+↑↓ на задачі — перемістити
  useEffect(() => {
    const onKey = e => {
      const tk = e.target.closest?.('.task');
      if (tk && e.altKey && /^Arrow(Up|Down)$/.test(e.key)) {
        e.preventDefault();
        const box = tk.parentElement, rows = [...box.querySelectorAll('.task')], from = rows.indexOf(tk), to = from + (e.key === 'ArrowUp' ? -1 : 1);
        moveRow(tk, from, to);
        requestAnimationFrame(() => box.querySelectorAll('.task')[clamp(to, 0, rows.length - 1)]?.querySelector('.tick')?.focus());
        return;
      }
      if (e.target.closest?.('input,textarea') || !['today', 'week', 'year'].includes(st.current.tab)) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(initDecor, []);

  // перетягування: задача дня, ціль (тижня / місяця / року: data-k — ключ у weeks, data-f — поле) або рядок «Профілю» (data-sort — список у settings) чи подія календаря
  const dragged = useRef(0);
  const moveRow = (row, from, to) => from !== to && update(n => {
    const { k, f, sort } = row.dataset;
    if (sort === 'plans') movePlan(n, isoDate(new Date()), from, to);
    else if (sort) n.settings[sort] = move(n.settings[sort], from, to);
    else if (f) n.weeks[k][f] = move(n.weeks[k][f], from, to);
    else { const d = n.days[st.current.date]; d.tasks = move(d.tasks, from, to); }
  });

  // свайп між днями + перетягування задачі за весь рядок (логіка з макета)
  useEffect(() => {
    const el = scroll.current; let sw = null, drag = null;
    const down = e => {
      // пальцем можна почати й на кнопці: рух убік браузер тапом не вважає
      sw = e.target.closest(`input,textarea,form,.chips,.tags${e.pointerType === 'mouse' ? ',button' : ''}`) ? null : { x: e.clientX, y: e.clientY };
      const row = e.target.closest('.task,.row[data-sort]'); if (!row || e.target.closest('button:not(.emo,.pl),select') || e.button > 0 || !settled(e)) return;
      // текст саме правлять (там утримання — виділення) або між рядками відкрито каталог іконок
      if ((e.target.matches('input') && e.target === document.activeElement) || (row.dataset.sort && row.parentElement.querySelector('.icons'))) return;
      drag = { row, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, touch: e.pointerType !== 'mouse' };
      if (drag.touch) drag.timer = setTimeout(startDrag, 300);   // палець: утримати 0,3 с
    };
    const startDrag = () => {
      const d = drag; if (!d || d.on) return; d.on = true; sw = null;
      d.rows = [...d.row.parentElement.querySelectorAll(d.row.dataset.sort ? '.row[data-sort]' : '.task')]; d.from = d.to = d.rows.indexOf(d.row);
      d.tops = d.rows.map(r => r.offsetTop); d.h = d.row.offsetHeight;
      try { d.row.setPointerCapture(d.id); } catch {}
      if (d.row.dataset.sort) document.activeElement?.blur();   // миша встигла поставити курсор у назву
      d.row.classList.add('drag'); buzz();
    };
    const dragTo = dy => {
      const d = drag, mid = d.tops[d.from] + d.h / 2 + dy;
      d.row.style.transform = `translateY(${dy}px) scale(1.03)`;
      let to = d.from;
      d.rows.forEach((r, k) => { const c = d.tops[k] + r.offsetHeight / 2; if (k < d.from && mid <= c) to = Math.min(to, k); if (k > d.from && mid >= c) to = Math.max(to, k); });
      d.to = to;
      d.rows.forEach((r, k) => { if (r !== d.row) r.style.transform = `translateY(${d.from < k && k <= to ? -d.h : to <= k && k < d.from ? d.h : 0}px)`; });
    };
    const moveEv = e => {
      const d = drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.on) {
        if (d.touch) { if (Math.hypot(dx, dy) > 8) { clearTimeout(d.timer); drag = null; } return; }   // палець рушив раніше — це прокрутка
        if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) startDrag(); else if (Math.abs(dx) > 6) { drag = null; return; } else return;
      }
      e.preventDefault(); dragTo(dy);
    };
    const endDrag = () => {
      const d = drag; if (!d) return; clearTimeout(d.timer); drag = null; if (!d.on) return; dragged.current = Date.now();
      // рядок доїжджає на своє нове місце, потім зберігаємо порядок
      const last = d.rows[d.to], off = d.to > d.from ? d.tops[d.to] + last.offsetHeight - d.h - d.tops[d.from] : d.tops[d.to] - d.tops[d.from];
      d.row.style.transition = 'transform .18s ease-out'; d.row.style.transform = `translateY(${off}px)`;
      setTimeout(() => {
        // Preact перевикористає ці ж вузли — прибираємо наші стилі без анімації назад
        d.rows.forEach(r => { r.style.transition = 'none'; r.style.transform = ''; r.classList.remove('drag'); });
        moveRow(d.row, d.from, d.to);
        requestAnimationFrame(() => requestAnimationFrame(() => d.rows.forEach(r => (r.style.transition = ''))));
      }, 180);
    };
    const up = e => {
      endDrag();
      if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
      if (['today', 'week', 'year'].includes(st.current.tab) && Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    };
    const cancel = () => { sw = null; endDrag(); };
    const touchmove = e => { if (drag?.on) e.preventDefault(); };   // поки тягнемо, сторінка не прокручується
    const ctx = e => { if (drag || (e.target.closest('.task') && !e.target.matches('input'))) e.preventDefault(); };   // і не зʼявляється меню довгого натискання
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', moveEv); el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel); el.addEventListener('touchmove', touchmove, { passive: false }); el.addEventListener('contextmenu', ctx);
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', moveEv); el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel); el.removeEventListener('touchmove', touchmove); el.removeEventListener('contextmenu', ctx);
    };
  }, []);

  // Палець, який гортав екран або спинив його на ходу, нічого не натискає: ні настрій, ні звичку, ні задачу
  useEffect(() => {
    const el = scroll.current; let p = null, scrolled = 0;
    const on = { scroll: () => { scrolled = Date.now(); },
      pointerdown: e => { p = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY, run: Date.now() - scrolled < 120 }; },
      // поле чи список відкриває сам браузер, без click: спинили екран пальцем на ньому — не відкриваємо
      touchend: e => { if (p?.run && e.cancelable && e.target.matches('input,select,textarea') && e.target !== document.activeElement) e.preventDefault(); },
      click: e => { if (e.detail && Date.now() - dragged.current < 100) { e.preventDefault(); e.stopPropagation(); return; }   // відпустили перетягнутий рядок — це не тап
        if (p && e.detail && (p.run || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10)) { e.preventDefault(); e.stopPropagation(); } } };
    for (const k in on) el.addEventListener(k, on[k], { capture: true, passive: false });
    return () => { for (const k in on) el.removeEventListener(k, on[k], true); };
  }, []);

  // «Задачу видалено · Повернути» з таймером 5 с
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(t); }, [undo]);
  const onDeleted = (text, restore) => setUndo({ text, restore, n: Date.now() });   // n — щоб таймер стартував заново
  const taskDeleted = u => onDeleted(t('deleted'), () => {
    update(n => { (n.days[u.date] ??= { tasks: [] }).tasks.splice(u.i, 0, u.t); });
    if (u.date === st.current.date) bump(`.task[data-id="${u.t.id}"]`, 'in');
  });
  const doUndo = () => { const u = undo; if (!u) return; setUndo(null); u.restore(); };

  // регулярні задачі зʼявляються в сьогоднішньому й майбутніх днях, коли їх відкривають
  useEffect(() => {
    if (date < today) return;
    const d = structuredClone(cur.current.days[date] || { tasks: [] });
    if (addRegular(d, [...cur.current.settings.regular, ...yearlyOn(cur.current.settings, date)], weekday(date), date)) update(n => { n.days[date] = d; });
  }, [date, s.settings.regular, s.settings.yearly, s.days[date]]);   // days — бо день із хмари може прийти без них

  // підказка «тап — виконано» зникає після 3 відміток звичок
  const onHabit = () => cur.current.settings.hint < 3 && update(n => { n.settings.hint++; });

  // «Встановити»: браузер віддає подію, коли застосунок можна поставити як програму (Chrome / Edge / Android)
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => matchMedia('(display-mode: standalone)').matches);
  useEffect(() => {
    const bip = e => { e.preventDefault(); setPrompt(e); }, done = () => { setInstalled(true); setPrompt(null); };
    addEventListener('beforeinstallprompt', bip); addEventListener('appinstalled', done);
    return () => { removeEventListener('beforeinstallprompt', bip); removeEventListener('appinstalled', done); };
  }, []);
  const install = { prompt, installed, run: () => prompt.prompt().then(() => setPrompt(null)) };

  // Вечірнє нагадування: о settings.remindAt, якщо сьогодні нічого не заповнено (раз на день).
  // З акаунтом нагадує сервер (push, і при закритому трекері). Без акаунта або якщо підписатися не вдалося — таймер,
  // що живе, лише поки застосунок відкритий або згорнутий.
  const perm = typeof Notification === 'undefined' ? 'none' : Notification.permission;   // none — iPhone, де трекер не додано на екран
  const [pushed, setPushed] = useState(null);   // true — цей пристрій підписано, false — не вдалося
  useEffect(() => {
    if (!sync.email || perm !== 'granted') return setPushed(null);   // і без вечірнього: плани нагадуємо окремо
    let live = true;
    pushOn(sb).catch(e => (console.warn('push', e), false)).then(ok => live && setPushed(ok));
    return () => { live = false; };
  }, [sync.email, perm]);
  useEffect(() => { pushTexts(notifyTexts(s.settings.lang)); }, [s.settings.lang]);
  // після входу один раз на пристрій — одразу запит браузера. Він дозволений лише після дотику:
  // якщо «Увійти» натиснули щойно — питаємо зараз, інакше — з першим дотиком
  useEffect(() => {
    const { remind, welcomed, toured } = s.settings;
    if (!sync.email || sync.st !== 'ok' || !welcomed || !toured || voice || perm === 'none' || localStorage.getItem('tracker-asked')) return;
    if (perm === 'granted' ? remind != null : remind === false) return;
    const req = () => { localStorage.setItem('tracker-asked', '1'); setRemind(true); };
    if (navigator.userActivation?.isActive) return req();
    addEventListener('click', req, { once: true });
    return () => removeEventListener('click', req);
  }, [sync.st, s.settings.welcomed, s.settings.toured, voice]);
  // план із нагадуванням: потрібен лише дозвіл браузера, вечірнє сповіщення (settings.remind) не чіпаємо
  const forPlan = useRef(false);
  const allow = async () => {
    if (perm === 'granted' || perm === 'none') return;
    forPlan.current = true; const slow = setTimeout(() => setAsk('blocked'), 6000), got = await Notification.requestPermission();
    clearTimeout(slow); setAsk(got === 'granted' ? null : 'blocked'); update(() => {});
  };
  // «Увімкнути» нагадування про плани, задачі й звички
  const loud = () => { update(n => { n.settings.quiet = false; }); allow(); };
  const rem = { allow, loud, lock: member ? null : () => setAsk('lock') };   // для дзвіночків у рядках задач і цілей
  const setRemind = async on => {
    forPlan.current = false;
    if (on && perm !== 'granted' && perm !== 'none') {
      // заборонено або браузер тихо сховав запит (відповіді немає) — показуємо, де дозволити
      const slow = setTimeout(() => setAsk('blocked'), 6000), got = await Notification.requestPermission();
      clearTimeout(slow);
      if (got !== 'granted') return setAsk('blocked');   // налаштування не чіпаємо: на інших пристроях нагадування лишається
      setAsk(null);
    } else if (on && perm === 'none') return update(() => {});   // лише перемалювати
    update(n => { n.settings.remind = on; });
  };
  // дозвіл змінили в налаштуваннях браузера — підхоплюємо одразу, без перезапуску
  useEffect(() => {
    let st; const on = () => { if (st.state === 'granted') { setAsk(null); update(n => { if (!forPlan.current) n.settings.remind = true; }); } else update(() => {}); };
    navigator.permissions?.query({ name: 'notifications' }).then(x => { st = x; st.addEventListener('change', on); }).catch(() => {});
    return () => st?.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const { remind, remindAt } = s.settings; if (!member || !remind || perm !== 'granted' || pushed) return;
    const [h, m] = remindAt.split(':').map(Number), at = new Date(); at.setHours(h, m, 0, 0);
    const ms = at - Date.now(); if (ms <= 0) return;   // час уже минув — людина й так у застосунку
    const tm = setTimeout(async () => {
      const d = isoDate(new Date());
      if (localStorage.getItem('tracker-reminded') === d || !dayEmpty(cur.current.days[d])) return;
      localStorage.setItem('tracker-reminded', d);
      (await navigator.serviceWorker?.getRegistration())?.active?.postMessage({ remind: true });   // текст вибирає й показує sw.js
    }, ms);
    return () => clearTimeout(tm);
  }, [member, s.settings.remind, s.settings.remindAt, perm, pushed]);

  // Плани, коли push на пристрої немає: перевіряємо самі, поки трекер відкритий або згорнутий
  useEffect(() => {
    if (!member || perm !== 'granted' || pushed) return;
    const f = async () => {
      let told = []; try { told = JSON.parse(localStorage.getItem('tracker-told')) || []; } catch {}
      const due = duePlans(cur.current, new Date()).map(x => ({ ...x, key: x.id + fireAt(x.date, x.at, x.rem).getTime() })), list = due.filter(x => !told.includes(x.key));
      if (!list.length) return;
      localStorage.setItem('tracker-told', JSON.stringify(due.map(x => x.key)));
      (await navigator.serviceWorker?.getRegistration())?.active?.postMessage({ plans: { lang: cur.current.settings.lang, list } });
    };
    const tm = setInterval(f, 20000); return () => clearInterval(tm);   // не одразу: спершу дамо push підключитися, щоб не нагадати двічі
  }, [member, perm, pushed]);

  // підказка плавно згортається, потім зберігаємо, що її закрили
  const fadeOut = (e, fn) => { e.currentTarget.parentElement.classList.add('out'); setTimeout(() => update(fn), 420); };
  // «Заплануй цілі тижня» — на «Сьогодні», доки на тиждень немає цілей і нагадування не закрито
  const pm = s.settings.welcomed && tab === 'today' && s.settings.planRemind && planMonday(new Date(), s.weeks);
  const plan = pm && s.settings.planSkip !== pm ? pm : null;
  const shown = useRef(null); if (undo) shown.current = undo;   // текст підказки лишається, поки вона згасає
  // «Авто»: тема як у системі телефона. Лише для показу — у сховище не пишемо,
  // інакше два пристрої з різною системною темою перезаписували б одне одного через хмару
  const v = s.settings.auto && s.settings.dark !== sysDark ? { ...s, settings: { ...s.settings, dark: sysDark } } : s;
  const { dark, acc, lang, welcomed, season, sound, birthday, country, easter } = v.settings;
  setLang(lang);   // мова для t() — до малювання дочірніх компонентів
  // тема сезону/свята за датою (null — вимкнено); знахідка зберігає свою дату
  setDeco({ key: season && welcomed ? seasonKey(date, birthday, country, easter, isSouth(v.settings)) : null, date, today, tab, sound, st: v.settings,
    onFind: (fam, d) => update(n => { (n.settings.findDays ??= {})[d] = fam; }) });
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#14182B' : '#F7F5F0'); }, [dark]);
  // вкладка «Сьогодні» — завжди сьогоднішній день; повторний тап по відкритій вкладці повертає її в «зараз» (цей тиждень, цей рік)
  // один тап — лише перемкнути вкладку (вибрана дата лишається); подвійний — повернутись у «зараз»
  const lastTap = useRef({});
  const tabTap = k => {
    const now = Date.now(), dbl = lastTap.current.k === k && now - lastTap.current.t < 400;
    lastTap.current = { k, t: dbl ? 0 : now };
    if (k !== st.current.tab) go(() => { setTab(k); setSec(null); }, 0); else if (k === 'set' && sec) openSec(null);
    if (dbl) k === 'year' ? goYear() : goToday();
  };
  const tourTab = k => { setTab(k); setSec(null); };   // показ веде в меню «Профілю», а не в розділ, з якого його запустили
  const openSec = k => { go(() => setSec(k), k ? 1 : -1); document.getElementById('scroll').scrollTo({ top: 0, behavior: 'instant' }); };
  // системна «Назад» повертає з розділу в меню, а не закриває трекер
  useEffect(() => { if (sec && !history.state?.sec) history.pushState({ sec: 1 }, ''); else if (!sec && history.state?.sec) history.back(); }, [sec]);
  useEffect(() => { const f = () => setSec(null); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const toggleTheme = () => { update(n => { n.settings.dark = !dark; n.settings.auto = false; }); bump('.top .icon-btn'); };
  const tabBtn = (k, l) => (
    <button class={tab === k ? 'on' : ''} aria-current={tab === k} onClick={() => tabTap(k)}><Icon n={k} />{l}</button>
  );

  return (
    <div id="app" class={`app ${dark ? 'dark' : ''} ${welcomed ? '' : 'welcome-mode'}`} style={themeVars(dark, acc, weekday(date))}>
      <div class="scroll" id="scroll" role="main" ref={scroll}>
        {welcomed && TIPS[tab] && !s.settings.tips?.includes(tab) && (
          <div class="tip" role="note"><span>💡 {t(TIPS[tab])}</span>
            <button onClick={e => fadeOut(e, n => { n.settings.tips = [...(n.settings.tips || []), tab]; })}>{t('got_it')}</button></div>
        )}
        {plan && <div class="tip" role="note"><span>🗓 {t('plan_tip')}</span>
          <button onClick={() => go(() => { setDate(plan); setTab('week'); }, 0)}>{t('plan_go')}</button>
          <button class="x" aria-label={t('plan_skip')} onClick={e => fadeOut(e, n => { n.settings.planSkip = plan; })}><Icon n="x" /></button></div>}
        {!welcomed ? <Welcome s={v} sync={sync} update={update} />
        : tab === 'today' ? (
          <Today s={v} date={date} today={today} enter={enter.current} update={update} editDay={editDay} setDay={setDay} onDeleted={taskDeleted}
            toggleTheme={toggleTheme} onHabit={onHabit} goToday={goToday} rem={rem}
            water={{ rem: v.settings.waterRem, lock: !member && (() => setAsk('lock')), set: r => { update(n => { n.settings.waterRem = r; }); if (r) loud(); } }}
            editHabits={() => { if (!member) return setAsk('lock'); go(() => { setTab('set'); setSec('habits'); }, 0); }} />
        ) : tab === 'week' ? (
          <Week s={v} date={date} today={today} update={update} step={step} openDay={openDay} goToday={goToday} onDeleted={onDeleted}
            locked={!member} onLock={() => setAsk('lock')} notify={{ perm, pushed, allow, loud }} rem={rem} />
        ) : tab === 'set' ? (
          <Profile sec={sec} setSec={openSec} s={v} sync={sync} update={update} onDeleted={onDeleted} install={install} notifyPerm={perm} pushed={pushed} setRemind={setRemind} allow={allow} loud={loud} locked={!member} onLock={() => setAsk('lock')}
            replayTour={() => update(n => { n.settings.toured = false; })} replayNews={() => update(n => { n.settings.news = ''; })} />
        ) : (
          <Year s={v} y={yr} today={today} update={update} openDay={openDay} step={step} goYear={goYear} onDeleted={onDeleted} rem={rem} />
        )}
      </div>
      <div id="decor" aria-hidden="true" />
      {welcomed && <nav class="tabs" aria-label={t('sections')}>
        <div class="brand">{t('brand')}</div>
        {tabBtn('today', t('tab_today'))}{tabBtn('week', t('tab_week'))}
        <button class="mic" aria-label={t('mic')} title={t('mic')} onClick={() => (member ? setVoice(true) : setAsk('lock'))}><Icon n="mic" /><span class="lbl">{t('mic')}</span></button>
        {tabBtn('year', t('tab_year'))}{tabBtn('set', t('tab_set'))}
      </nav>}
      {/* знайомство для новачка — один раз, на «Сьогодні» */}
      {welcomed && !s.settings.toured && !voice && !settling && <Tour guest={!member} tab={tab} setTab={tourTab} onDone={() => update(n => { n.settings.toured = true; n.settings.touredAt = isoDate(new Date()); n.settings.news = newsSeen(n.settings.news); })} />}
      {welcomed && s.settings.toured && !voice && !settling && newsSteps(s.settings.news).length > 0 && <Tour news={newsSteps(s.settings.news)} tab={tab} setTab={tourTab} onDone={() => { update(n => { n.settings.news = newsSeen(n.settings.news); }); go(() => setTab('today'), 0); }} />}
      {ask === 'lock' && <Ask title={t('lock_t')} text={t('lock')} yes={t('lock_go')} no={t('later')} onNo={() => setAsk(null)}
        onYes={() => { setAsk(null); go(() => { setTab('set'); setSec('account'); }, 0); setTimeout(() => document.querySelector('[data-sec=account] input')?.focus(), 450); }}>
        {/* приклад: що саме відкриється після входу */}
        <div class="demo"><small>{t('demo')}</small><div class="msg me">{t('demo_me')}</div>
          <div class="rows talk"><p>{t('demo_re')}</p>{t('demo_rows').split('|').map(x => <div key={x} class="msg saved">✓ {x}</div>)}</div></div>
      </Ask>}
      {ask === 'blocked' && <Ask arrow={!installed} title={t('perm_t')} text={t(installed ? 'perm_app' : 'perm_web')} yes={t('perm_ok')} onYes={() => setAsk(null)} onNo={() => setAsk(null)} />}
      {voice && member && <Assist s={v} date={date} day={v.days[date] || { tasks: [] }} editDay={editDay} update={update} canReport={!!sync.email} allow={allow} onClose={() => setVoice(false)} />}
      <div class={`toast ${undo ? 'on' : ''}`} role="status" aria-live="polite">
        {shown.current && <>
          <span>{shown.current.text}</span>
          <Countdown key={shown.current.n} />
          <button onClick={doUndo} tabIndex={undo ? 0 : -1}>{t('undo')}</button>
        </>}
      </div>
    </div>
  );
}

// круговий таймер у підказці: скільки секунд лишилось, щоб повернути
function Countdown() {
  const [n, setN] = useState(5);
  useEffect(() => { const t = setInterval(() => setN(x => Math.max(1, x - 1)), 1000); return () => clearInterval(t); }, []);
  return <span class="cd" aria-label={t('secs_left')}><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /></svg><b>{n}</b></span>;
}
