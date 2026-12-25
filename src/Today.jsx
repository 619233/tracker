import { useEffect, useRef, useState } from 'preact/hooks';
import { dayPct, weekDates, weekday, parseIso, fullDay, mondayOf } from './calc.js';
import { DAY_COLORS } from './theme.js';
import { t, tl, locale } from './i18n.js';
import { Icon, Check, Ring, EmptyArt } from './icons.jsx';
import { newId } from './store.js';
import { DAWN, taskFrom, setTaskAt, setTaskText } from './plans.js';
import { EditText } from './EditText.jsx';
import { TimeField } from './Picker.jsx';
import { buzz, bump, settled } from './fx.js';
import { StateCard } from './State.jsx';

const greet = () => { const h = new Date().getHours(); return t(h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'); };
export const dm = s => parseIso(s).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
// «14–20 грудня» або «28 грудня – 3 січня», якщо тиждень на межі місяців
export const weekLabel = w => parseIso(w[0]).getMonth() === parseIso(w[6]).getMonth() ? `${parseIso(w[0]).getDate()}–${dm(w[6])}` : `${dm(w[0])} – ${dm(w[6])}`;

// Кільце дня: відсоток плавно «доганяє» нове значення (~0,5 с). Час кадру буває раніший за t0 — без межі 0 на мить виходив мінус
function HeroRing({ pct }) {
  const [p, setP] = useState(pct), shown = useRef(pct);
  useEffect(() => {
    const from = shown.current, t0 = performance.now(); let raf;
    const step = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / 500)), v = from + (pct - from) * (1 - (1 - k) ** 3);
      shown.current = v; setP(v); if (k < 1) raf = requestAnimationFrame(step);
    };
    if (from !== pct) raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [pct]);
  return <div id="heroRing"><Ring size={104} pct={p} color="var(--day)" label={Math.round(p * 100) + '%'} fs={24} /></div>;
}

export function Today({ s, date, today, enter, update, editDay, setDay, onDeleted, toggleTheme, onHabit, goToday, editHabits, rem, water }) {
  const dark = s.settings.dark, dc = DAY_COLORS[dark ? 'dark' : 'light'], H = s.settings.habits, DAYS = tl('days'), SHORT = tl('short');
  const week = weekDates(date), wd = weekday(date), D = d => fullDay(s.days[d], H);
  const day = D(date), tasks = day.tasks;
  const pct = dayPct(day), tDone = tasks.filter(t => t.done).length, hDone = day.habits.filter(Boolean).length;
  const left = tasks.length + H.length - tDone - hDone;
  const input = useRef(), edit = fn => editDay(date, fn);

  const toggle = id => { edit(d => { const t = d.tasks.find(x => x.id === id); t.done = !t.done; }); buzz(); bump(`.task[data-id="${id}"]`); };
  // довге натискання (0,5 с) на звичку — відкрити їх редагування в «Профілі»; звичайний тап після цього не спрацьовує
  const lp = useRef(null), at = useRef([0, 0]);
  const hold = { onPointerDown: e => { lp.current = null; if (!settled(e)) return; at.current = [e.clientX, e.clientY]; lp.current = setTimeout(() => { lp.current = 'held'; buzz(); editHabits(); }, 500); },
    onPointerMove: e => { if (Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 10) clearTimeout(lp.current); },   // повели пальцем — це гортання
    onPointerUp: () => clearTimeout(lp.current), onPointerLeave: () => clearTimeout(lp.current), onPointerCancel: () => clearTimeout(lp.current),
    onContextMenu: e => e.preventDefault() };
  const habit = id => { edit(d => { d.habits[id] = !d.habits[id]; }); buzz(); bump(`.habit[data-v="${id}"]`); onHabit(); };
  const add = e => {
    e.preventDefault();
    const text = input.current.value.trim(); if (!text) return;
    const id = newId();
    update(n => { (n.days[date] ??= { tasks: [] }).tasks.push({ id, text, done: false }); });
    input.current.value = ''; bump(`.task[data-id="${id}"]`, 'in'); input.current.focus();
  };
  // рядок відʼїжджає вправо і складається, інші плавно підтягуються
  const del = (e, id) => {
    const row = e.currentTarget.closest('.task'); if (row.classList.contains('out')) return;
    row.classList.add('out');
    setTimeout(() => {
      let u;
      update(n => { const l = n.days[date].tasks, i = l.findIndex(t => t.id === id); if (i >= 0) u = { date, i, t: l.splice(i, 1)[0] }; });
      if (u) onDeleted(u);
    }, 260);
  };

  return (
    <div class={enter ? 'enter' : ''}>
      <header class="top">
        <div class="t">{mondayOf(date) === mondayOf(today) ? <small>{greet()} · {t('week_of', weekLabel(week))}</small>
          : <button class="back" onClick={goToday}>{t('tab_today')}</button>}
          <h1>{DAYS[wd]}<span>, {dm(date)}</span></h1></div>
        <button class="icon-btn" onClick={toggleTheme} aria-label={t(dark ? 'theme_light' : 'theme_dark')}><Icon n={dark ? 'sun' : 'moon'} /></button>
      </header>

      <nav class="strip" aria-label={t('days_strip')}>
        {week.map((d, i) => (
          <button key={d} class={`${d === date ? 'on' : ''} ${d === today ? 'today' : ''}`} aria-label={`${DAYS[i]}, ${dm(d)}`} aria-current={d === date}
            onClick={() => setDay(d, d > date ? 1 : -1)}>
            {SHORT[i]}<Ring size={36} pct={dayPct(D(d))} color={dc[i]} label={parseIso(d).getDate()} fs={11} />
          </button>
        ))}
      </nav>

      <div class="grid"><div class="col">
        <section class="card hero o1">
          <HeroRing pct={pct} />
          <div class="info"><b>{pct === 1 ? t('day_closed') : left === 1 ? t('left_1') : t('left_n', left)}</b>
            <div class="pill"><span>{t('tasks')}</span><span>{tDone} / {tasks.length}</span></div>
            <div class="pill"><span>{t('habits')}</span><span>{hDone} / {H.length}</span></div></div>
        </section>

        <section class="card o2"><h2>{t('tasks')} <span class="n">{t('n_of', tDone, tasks.length)}</span></h2>
          {tasks.length ? tasks.map((tk, i) => (
            <div key={tk.id} class={`task ${tk.done ? 'done' : ''}`} data-id={tk.id} data-i={i}>
              <button class="tick" onClick={() => toggle(tk.id)} aria-pressed={tk.done} aria-label={t('done_x', tk.text)}><Check /></button>
              <EditText text={tk.text} set={v => update(n => setTaskText(n, date, tk.id, v))} />
              {tk.done || date < today ? tk.at && <small class="at">{tk.at}</small>
                : <TimeField short clear={!taskFrom(s, tk.id, date)?.at} lock={rem.lock} icon={s.settings.quiet || (tk.at && tk.rem == null && !taskFrom(s, tk.id, date)) ? 'clock' : 'bell'}
                    value={tk.at || (tk.rem != null ? DAWN : '')} label={`${t('pl_time')}, ${tk.text}`}
                    set={at => { update(n => setTaskAt(n, date, tk.id, at, new Date())); if (at && !s.settings.quiet) rem.allow(); }} />}
              <button class="del" onClick={e => del(e, tk.id)} aria-label={t('del', tk.text)}><Icon n="x" /></button>
            </div>
          )) : <EmptyArt title={tl('empty')[wd % 3]} sub={t('add_hint')} />}
          <form class="add" onSubmit={add}>
            <input ref={input} placeholder={t('new_task')} maxLength={120} aria-label={t('new_task')} autocomplete="off" />
            <button aria-label={t('add_task')}><Icon n="plus" /></button>
          </form>
        </section>

        <section class="card o5"><h2>{t('thought')}</h2>
          <textarea rows={3} maxLength={5000} placeholder={tl('thought')[wd]} aria-label={t('thought')} value={day.thought || ''} onInput={e => { const v = e.currentTarget.value; edit(d => { d.thought = v; }); }} />
        </section>
      </div><div class="col">
        <section class="card o3"><h2>{t('habits')} {H.length > 0 && hDone === H.length ? <span class="n all">{t('all_done')}</span> : s.settings.hint < 3 && <span class="n">{t('tap_done')}</span>}</h2>
          <div class="habits">
            {H.map(({ id, e, n }, i) => {
              const cnt = week.filter(d => s.days[d]?.habits?.[id]).length;
              return (
                <button key={id} class={`habit ${day.habits[i] ? 'done' : ''}`} data-v={id} aria-pressed={day.habits[i]} aria-label={t('habit_today', n)} {...hold} onClick={() => { if (lp.current === 'held') { lp.current = null; return; } habit(id); }}>
                  <span class="hd"><span class="e">{e}</span><span class="nm">{n}</span></span>
                  <span class="wk" aria-label={t('n_of_7', cnt)}>
                    {week.map(d => <i key={d} class={`${s.days[d]?.habits?.[id] ? 'y' : ''} ${d === date ? 'cur' : ''}`} />)}
                    <span class="ck"><Check /></span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <StateCard day={day} edit={edit} N={s.settings.norm} water={water} nap={s.settings.nap} />
      </div></div>
    </div>
  );
}
