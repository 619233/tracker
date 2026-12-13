import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isoDate, addDays, weekday, move, clamp, fullDay, dayPct, addRegular, dayEmpty, seasonKey } from './calc.js';
import { setDeco, placeDeco, applyDeco, initDecor } from './decor.js';
import { themeVars } from './theme.js';
import { Icon, EmptyArt } from './icons.jsx';
import { load, save, newId } from './store.js';
import { t, setLang } from './i18n.js';
import { startSync, track } from './sync.js';
import { Profile, Welcome } from './Profile.jsx';
import { buzz, bump, flushBumps, celebrate } from './fx.js';
import { Today } from './Today.jsx';
import { Week } from './Week.jsx';

let paintDone = null;   // завершує View Transition, коли Preact намалював новий стан

export function App() {
  const cur = useRef(null);
  cur.current ??= load();
  const [s, setS] = useState(cur.current);
  const today = isoDate(new Date());
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState('today');
  const [undo, setUndo] = useState(null);   // { text, restore, n } — останнє видалене (задача, звичка…) і як його повернути
  const enter = useRef(true);               // картки «виростають» по черзі лише при першому відкритті
  const scroll = useRef();
  const st = useRef(); st.current = { date, tab };

  // зміна даних: копія → правка → збереження (одразу, без чекання перемальовування)
  const update = fn => { const n = structuredClone(cur.current); fn(n); cur.current = n; save(n); track(n); setS(n); };

  // синхронізація з Supabase: дані з хмари приходять сюди (уже збережені в localStorage)
  const [sync, setSync] = useState({ st: 'off' });
  useEffect(() => startSync(() => cur.current, n => { cur.current = n; setS(n); }, setSync), []);

  // перехід між днями/вкладками (View Transitions: екран перетікає; у старих браузерах — без анімації)
  const go = (fn, dir) => {
    if (!document.startViewTransition) return fn();
    document.documentElement.dataset.dir = dir > 0 ? 'next' : dir < 0 ? 'prev' : 'fade';
    const vt = document.startViewTransition(() => new Promise(r => { paintDone = r; fn(); setTimeout(r, 200); }));
    vt.ready.catch(() => {});   // швидкі перемикання переривають попередній перехід — це нормально
  };
  const setDay = (d, dir) => { if (d !== st.current.date) go(() => setDate(d), dir); };
  // крок свайпу / стрілок: на «Сьогодні» — день, на «Тижні» — тиждень
  const step = dir => setDay(addDays(st.current.date, st.current.tab === 'week' ? 7 * dir : dir), dir);
  const openDay = d => go(() => { setDate(d); setTab('today'); }, 0);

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
      const tk = e.target.closest?.('.task:not(.goal)');
      if (tk && e.altKey && /^Arrow(Up|Down)$/.test(e.key)) {
        e.preventDefault();
        const from = +tk.dataset.i, to = from + (e.key === 'ArrowUp' ? -1 : 1);
        moveTask(from, to);
        const last = document.querySelectorAll('.task').length - 1;
        requestAnimationFrame(() => document.querySelector(`.task[data-i="${clamp(to, 0, last)}"] .tick`)?.focus());
        return;
      }
      if (e.target.closest?.('input,textarea') || !['today', 'week'].includes(st.current.tab)) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(initDecor, []);

  const moveTask = (from, to) => update(n => { const d = n.days[st.current.date]; d.tasks = move(d.tasks, from, to); });

  // свайп між днями + перетягування задачі за весь рядок (логіка з макета)
  useEffect(() => {
    const el = scroll.current; let sw = null, drag = null;
    const down = e => {
      sw = e.target.closest('input,textarea,button,form,.chips,.tags') ? null : { x: e.clientX, y: e.clientY };
      const row = e.target.closest('.task:not(.goal)'); if (!row || e.target.closest('button') || e.button > 0) return;
      drag = { row, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, touch: e.pointerType !== 'mouse' };
      if (drag.touch) drag.timer = setTimeout(startDrag, 300);   // палець: утримати 0,3 с
    };
    const startDrag = () => {
      const d = drag; if (!d || d.on) return; d.on = true; sw = null;
      d.rows = [...d.row.parentElement.querySelectorAll('.task')]; d.from = d.to = d.rows.indexOf(d.row);
      d.tops = d.rows.map(r => r.offsetTop); d.h = d.row.offsetHeight;
      try { d.row.setPointerCapture(d.id); } catch {}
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
      const d = drag; if (!d) return; clearTimeout(d.timer); drag = null; if (!d.on) return;
      // рядок доїжджає на своє нове місце, потім зберігаємо порядок
      const last = d.rows[d.to], off = d.to > d.from ? d.tops[d.to] + last.offsetHeight - d.h - d.tops[d.from] : d.tops[d.to] - d.tops[d.from];
      d.row.style.transition = 'transform .18s ease-out'; d.row.style.transform = `translateY(${off}px)`;
      setTimeout(() => {
        // Preact перевикористає ці ж вузли — прибираємо наші стилі без анімації назад
        d.rows.forEach(r => { r.style.transition = 'none'; r.style.transform = ''; r.classList.remove('drag'); });
        moveTask(d.from, d.to);
        requestAnimationFrame(() => requestAnimationFrame(() => d.rows.forEach(r => (r.style.transition = ''))));
      }, 180);
    };
    const up = e => {
      endDrag();
      if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
      if (['today', 'week'].includes(st.current.tab) && Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    };
    const cancel = () => { sw = null; endDrag(); };
    const touchmove = e => { if (drag?.on) e.preventDefault(); };   // поки тягнемо, сторінка не прокручується
    const ctx = e => { if (e.target.closest('.task')) e.preventDefault(); };   // і не зʼявляється меню довгого натискання
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', moveEv); el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel); el.addEventListener('touchmove', touchmove, { passive: false }); el.addEventListener('contextmenu', ctx);
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', moveEv); el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel); el.removeEventListener('touchmove', touchmove); el.removeEventListener('contextmenu', ctx);
    };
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
    if (addRegular(d, cur.current.settings.regular, weekday(date), newId)) update(n => { n.days[date] = d; });
  }, [date, s.settings.regular]);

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
  // shortcut: таймер живе, лише поки застосунок відкритий або згорнутий; надійні push навіть із закритим — етап 4 (Supabase + Web Push)
  const perm = typeof Notification === 'undefined' ? 'denied' : Notification.permission;
  const setRemind = async on => {
    if (on && perm !== 'granted' && (await globalThis.Notification?.requestPermission()) !== 'granted') return update(n => { n.settings.remind = false; });
    update(n => { n.settings.remind = on; });
  };
  useEffect(() => {
    const { remind, remindAt } = s.settings; if (!remind || perm !== 'granted') return;
    const [h, m] = remindAt.split(':').map(Number), at = new Date(); at.setHours(h, m, 0, 0);
    const ms = at - Date.now(); if (ms <= 0) return;   // час уже минув — людина й так у застосунку
    const tm = setTimeout(async () => {
      const d = isoDate(new Date());
      if (localStorage.getItem('tracker-reminded') === d || !dayEmpty(cur.current.days[d])) return;
      localStorage.setItem('tracker-reminded', d);
      const reg = await navigator.serviceWorker?.getRegistration(), o = { body: t('remind_text'), icon: './icon-192.png', tag: 'evening' };
      reg ? reg.showNotification(t('remind_title'), o) : new Notification(t('remind_title'), o);
    }, ms);
    return () => clearTimeout(tm);
  }, [s.settings.remind, s.settings.remindAt]);

  const shown = useRef(null); if (undo) shown.current = undo;   // текст підказки лишається, поки вона згасає
  const { dark, acc, lang, welcomed, season, sound, birthday, finds = {}, foundDay } = s.settings;
  setLang(lang);   // мова для t() — до малювання дочірніх компонентів
  // тема сезону/свята за датою (null — вимкнено); знахідка зберігає лічильник за сезон
  setDeco({ key: season && welcomed ? seasonKey(date, birthday) : null, date, tab, sound, finds, foundDay,
    onFind: (fam, id) => update(n => { const f = n.settings.finds ??= {}; f[fam] = (f[fam] || 0) + 1; n.settings.foundDay = id; }) });
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#14182B' : '#F7F5F0'); }, [dark]);
  const toggleTheme = () => { update(n => { n.settings.dark = !n.settings.dark; }); bump('.top .icon-btn'); };
  const tabBtn = (k, l) => (
    <button class={tab === k ? 'on' : ''} aria-current={tab === k} onClick={() => k !== tab && go(() => setTab(k), 0)}><Icon n={k} />{l}</button>
  );

  return (
    <div id="app" class={`app ${dark ? 'dark' : ''} ${welcomed ? '' : 'welcome-mode'}`} style={themeVars(dark, acc, weekday(date))}>
      <div class="scroll" id="scroll" ref={scroll}>
        {!welcomed ? <Welcome s={s} sync={sync} update={update} />
        : tab === 'today' ? (
          <Today s={s} date={date} today={today} enter={enter.current} update={update} editDay={editDay} setDay={setDay} onDeleted={taskDeleted}
            toggleTheme={toggleTheme} onHabit={onHabit} />
        ) : tab === 'week' ? (
          <Week s={s} date={date} today={today} update={update} editDay={editDay} step={step} openDay={openDay} onHabit={onHabit} />
        ) : tab === 'set' ? (
          <Profile s={s} sync={sync} update={update} onDeleted={onDeleted} install={install} notifyPerm={perm} setRemind={setRemind} />
        ) : (
          <div class="placeholder"><EmptyArt title={t('year_soon')} sub={t('year_sub')} /></div>
        )}
      </div>
      <div id="decor" aria-hidden="true" />
      {welcomed && <nav class="tabs" aria-label={t('sections')}>
        <div class="brand">{t('brand')}</div>
        {tabBtn('today', t('tab_today'))}{tabBtn('week', t('tab_week'))}
        {/* асистент — етап 6; поки кнопка лише на своєму місці */}
        <button class="mic" aria-label={t('mic_soon')} title={t('mic_soon')}><Icon n="mic" /><span class="lbl">{t('mic')}</span></button>
        {tabBtn('year', t('tab_year'))}{tabBtn('set', t('tab_set'))}
      </nav>}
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
