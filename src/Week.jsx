// Екран «Тиждень» і картка «Підсумок тижня»
import { useRef, useState } from 'preact/hooks';
import { dayPct, weekDates, fullDay, mondayOf, weekSummary, avg, level, monthKey, sleepLevel, stressLevel, sleepSum, parseIso, addDays, dayEmpty, findGoals, isoDate } from './calc.js';
import { aiAdvice } from './assist.js';
import { DAY_COLORS } from './theme.js';
import { t, tl, locale } from './i18n.js';
import { Icon, Check, Ring } from './icons.jsx';
import { newId } from './store.js';
import { dropGoalPlan, findPlan, savePlan, setGoalText } from './plans.js';
import { EditText } from './EditText.jsx';
import { buzz, bump } from './fx.js';
import { dm, weekLabel } from './Today.jsx';
import { fmt, MOOD, WELL } from './State.jsx';
import { Plans, GoalBell } from './Plans.jsx';
import { Lock, Pick } from './Profile.jsx';

export const pc = p => Math.round(p * 100) + '%';
export const mName = (y, m, month = 'long') => new Date(y, m, 1).toLocaleDateString(locale(), { month });

// Список цілей (тиждень, місяць, рік): k — ключ у s.weeks, f — поле (goals / mgoals / ygoals).
// Під списком — прихований пункт знахідок (етап 8): рахується сам, у s.weeks і лічильник цілей не входить
const KIND = { goals: 'week', mgoals: 'month', ygoals: 'year' };
export function Goals({ s, update, k, f, title, ph, onDeleted, rem, children }) {
  const list = s.weeks[k]?.[f] || [], done = list.filter(g => g.done).length, input = useRef();
  const edit = fn => update(n => { fn(((n.weeks[k] ??= {})[f] ??= [])); });
  const add = e => {
    e.preventDefault();
    const text = input.current.value.trim(); if (!text) return;
    const id = newId();
    edit(l => l.push({ id, text, done: false }));
    input.current.value = ''; bump(`.goal[data-id="${id}"]`, 'in'); input.current.focus();
  };
  const today = isoDate(new Date());
  const tick = id => { update(n => { const g = n.weeks[k][f].find(x => x.id === id); g.done = !g.done; if (g.done) dropGoalPlan(n, id, today); }); buzz(); bump(`.goal[data-id="${id}"]`); };
  const del = (e, id) => {
    const row = e.currentTarget.closest('.goal'); if (row.classList.contains('out')) return;
    row.classList.add('out');
    const i = list.findIndex(g => g.id === id), g = list[i], p = findPlan(s, 'goal-' + id);   // p — нагадування цілі, «Повернути» вертає і його
    setTimeout(() => {
      edit(l => { const j = l.findIndex(x => x.id === id); if (j >= 0) l.splice(j, 1); }); update(n => dropGoalPlan(n, id, today));
      // «Ціль видалено · Повернути» — як у задач
      onDeleted?.(t('deleted_goal'), () => { update(n => { ((n.weeks[k] ??= {})[f] ??= []).splice(i, 0, g); if (p && !p.done) savePlan(n, p, today); }); bump(`.goal[data-id="${g.id}"]`, 'in'); });
    }, 260);
  };
  return <>
    <h2>{title} {list.length > 0 && <span class="n">{t('n_of', done, list.length)}</span>}</h2>
    {children}
    {list.map(g => (
      <div key={g.id} class={`task goal ${g.done ? 'done' : ''}`} data-id={g.id} data-k={k} data-f={f}>
        <button class="tick" onClick={() => tick(g.id)} aria-pressed={g.done} aria-label={t('goal_done', g.text)}><Check /></button>
        <EditText text={g.text} set={v => update(n => setGoalText(n, k, f, g.id, v))} />
        {!g.done && <GoalBell {...{ s, g, update, rem }} />}
        <button class="del" onClick={e => del(e, g.id)} aria-label={t('del', g.text)}><Icon n="x" /></button>
      </div>
    ))}
    {findGoals(s.settings, KIND[f], k).map(g => (
      <div key={g.season} class={`fgoal ${g.done ? 'done' : ''}`}>
        <span class="tick" aria-hidden="true"><Check /></span>
        <span class="txt">{t((g.need === 3 ? 'find3_' : 'find_') + g.season, g.need)}</span><span class="n">{g.n} / {g.need}</span>
      </div>
    ))}
    <form class="add" onSubmit={add}>
      <input ref={input} placeholder={ph} maxLength={120} aria-label={`${title}: ${ph}`} autocomplete="off" />
      <button aria-label={t('add_goal')}><Icon n="plus" /></button>
    </form>
  </>;
}

// Цілі тижня й місяця — одна картка з перемикачем (місяць — за понеділком тижня, як у «Році»)
function GoalsCard({ mon, ...p }) {
  const [m, setM] = useState(0), y = +mon.slice(0, 4), mo = +mon.slice(5, 7) - 1, k = [mon, monthKey(y, mo)], f = ['goals', 'mgoals'], name = mName(y, mo);
  return <Goals key={m} {...p} k={k[m]} f={f[m]} title={t('goals_short')} ph={t(m ? 'new_goal_m' : 'new_goal')}>
    <Pick label={t('goals_short')} items={[t('tab_week'), name[0].toUpperCase() + name.slice(1)]} on={m} set={setM} />
    <p class="note lead">{t(m ? 'gl_month' : 'gl_week')}</p></Goals>;
}

// Картка-підсумок (тиждень і рік, вигляд — з макета): великий %, стовпчики [частка, підпис], 4 плитки [підпис, значення, примітка]
export function Summary({ title, label, pct, done, bars, best, tiles }) {
  return (
    <section class="card wrap" aria-label={title}>
      <div class="wr-h"><span>{title} ✨</span><small>{label}</small></div>
      <div class="wr-big"><b>{pc(pct)}</b><span>{done}</span></div>
      <div class="bars" style={{ '--n': bars.length }}>{bars.map(([p, lb], i) => (
        <div key={i}><i class={i === best ? 'best' : ''} style={{ '--h': p.toFixed(2), animationDelay: 0.1 + i * 0.42 / bars.length + 's' }} /><span>{lb}</span></div>
      ))}</div>
      <div class="wr-grid">{tiles.map(([sm, b, sp], i) => (
        <div key={i} style={{ animationDelay: 0.3 + i * 0.08 + 's' }}><small>{sm}</small><b>{b}</b><span>{sp}</span></div>
      ))}</div>
    </section>
  );
}
export const r1 = x => (x == null ? '—' : fmt(Math.round(x * 10) / 10));

// Підсумок тижня: середнє %, найкращий день, звичка-лідер, сон, задачі
export function WeekWrap({ s, monday, title = t('wrap') }) {
  const H = s.settings.habits, week = weekDates(monday), w = weekSummary(week.map(d => fullDay(s.days[d], H))), DAYS = tl('days');
  if (w.empty) return null;
  return <Summary title={title} label={weekLabel(week)} pct={w.pct} done={t('wrap_done')} best={w.best}
    bars={w.P.map((p, i) => [p, tl('short')[i]])} tiles={[
      [t('best_day'), DAYS[w.best], pc(w.P[w.best])],
      [t('top_habit'), w.top < 0 ? '—' : H[w.top].e + ' ' + H[w.top].n, w.top < 0 ? t('ahead') : t('of_7', w.topCnt)],
      [t('sleep_avg'), r1(w.sleep) + t('u_h'), t('water_x', r1(w.water))],
      [t('tasks_done'), t('n_of', w.tDone, w.tAll), pc(w.tDone / Math.max(w.tAll, 1))],
    ]} />;
}

// Висновок ШІ (тиждень і рік): зв'язки в даних (сон ↔ настрій, звичка ↔ стрес), порівняння з минулим періодом, одна порада.
// f — поле в weeks[slot]. Текст зберігається там і синхронізується — новий запит лише за кнопкою. data() — що надіслати ШІ.
export function AiCard({ s, slot, f = 'ai', update, mode, data, sub, openKey }) {
  const [busy, setBusy] = useState(false), [why, setWhy] = useState(null);
  // згорнуто (лише заголовок і початок тексту) — за замовчуванням; вибір памʼятає цей пристрій
  const [open, setOpen] = useState(() => localStorage.getItem(openKey) === '1');
  const toggle = () => { localStorage.setItem(openKey, open ? '0' : '1'); setOpen(!open); };
  const ai = s.weeks[slot]?.[f];
  const ask = async () => {
    setBusy(true); setWhy(null);
    const { text, why } = await aiAdvice(mode, data(), s.settings.lang);
    setBusy(false);
    if (text) { update(n => { (n.weeks[slot] ??= {})[f] = text; }); if (!open) toggle(); } else setWhy(why);
  };
  return (
    <section class={`card ai-week o2 ${open ? 'open' : ''}`}>
      <h2><button class="aw-h" aria-expanded={open} onClick={toggle}>✨ {t('aw_title')}<Icon n="next" /></button></h2>
      {open ? <>
        {ai ? <p>{ai}</p> : <p class="note">{sub}</p>}
        {why && <p class="note" role="status">{t(why === 'off' ? 'aw_off' : why === 'limit' ? 'as_limit' : 'aw_err')}</p>}
        <button class={`go ${ai ? 'again' : ''}`} disabled={busy} onClick={ask}>{busy ? t('as_thinking') : t(ai ? 'aw_again' : 'aw_btn')}</button>
      </> : <p class="note short" onClick={toggle}>{ai || sub}</p>}
    </section>
  );
}

// тиждень: 14 днів (минулий і цей), лише заповнені; звички — назвами, задачі — «зроблено/усього»
function AiWeek({ s, mon, update }) {
  const H = s.settings.habits;
  const data = () => ({ habits: H.map(h => h.n), norm: s.settings.norm, days: [...weekDates(addDays(mon, -7)), ...weekDates(mon)]
    .filter(d => !dayEmpty(s.days[d]) || sleepSum(s.days[d]) != null).map(d => {
      const x = s.days[d], tk = x.tasks || [];
      return { date: d, week: d < mon ? 'last' : 'this', sleep: sleepSum(x), water: x.water, stress: x.stress, energy: x.energy, mood: x.mood, well: x.well,
        emo: x.emo, habits: H.filter(h => x.habits?.[h.id]).map(h => h.n), tasks: `${tk.filter(t => t.done).length}/${tk.length}` };
    }) });
  return <AiCard s={s} slot={mon} update={update} mode="week" data={data} sub={t('aw_sub')} openKey="tracker-aw-open" />;
}

export function Week({ s, date, today, update, step, openDay, goToday, onDeleted, locked, onLock, notify, rem }) {
  const dark = s.settings.dark, dc = DAY_COLORS[dark ? 'dark' : 'light'], H = s.settings.habits, N = s.settings.norm;
  const DAYS = tl('days'), SHORT = tl('short'), MOOD_LB = tl('mood'), WELL_LB = tl('well');
  const week = weekDates(date), mon = week[0], days = week.map(d => fullDay(s.days[d], H));
  const thisMon = mondayOf(today), when = mon === thisMon ? 'this_week' : mon < thisMon ? 'last_week' : 'next_week';

  // середні значення стану за тиждень (лише заповнені дні)
  const a = k => avg(days.map(d => d[k]));
  const sl = avg(days.map(sleepSum)), wa = a('water'), st = a('stress'), en = a('energy'), mo = a('mood'), we = a('well');
  // плитки стану: [емодзі, значення, підпис, колір]
  const stats = [
    ['😴', sl, () => r1(sl) + t('u_h'), t('sleep'), sleepLevel(sl, N)],
    ['💧', wa, () => r1(wa) + t('u_l'), t('water'), level(wa / N.water)],
    ['🌡', st, () => `${r1(st)} / 10`, t('stress'), stressLevel(st, N)],
    [en == null ? '⚡' : ['🪫', '😮‍💨', '🔋', '⚡', '🚀'][Math.round(en) - 1], en, () => `${r1(en)} / 5`, t('energy'), en >= 4 ? 'var(--high)' : en >= 3 ? 'var(--mid)' : 'var(--low)'],
    [mo == null ? '🙂' : MOOD[Math.round(mo)], mo, () => MOOD_LB[Math.round(mo)], t('mood'), 'var(--text)'],
    [we == null ? '💪' : WELL[Math.round(we)], we, () => WELL_LB[Math.round(we)], t('well'), 'var(--text)'],
  ];

  return (
    <div>
      <header class="top">
        <div class="t">{when === 'this_week' ? <small>{t(when)}</small> : <button class="back" onClick={goToday}>{t('this_week')}</button>}
          <h1>{t('tab_week')}<span>, {weekLabel(week)}</span></h1></div>
        <button class="icon-btn" onClick={() => step(-1)} aria-label={t('prev_w')}><Icon n="prev" /></button>
        <button class="icon-btn" onClick={() => step(1)} aria-label={t('next_w')}><Icon n="next" /></button>
      </header>

      <nav class="strip" aria-label={t('days_strip')}>
        {week.map((d, i) => (
          <button key={d} class={d === today ? 'today' : ''} aria-label={t('open_day', `${DAYS[i]}, ${dm(d)}`)} onClick={() => openDay(d)}>
            {SHORT[i]}<Ring size={36} pct={dayPct(days[i])} color={dc[i]} label={parseIso(d).getDate()} fs={11} />
          </button>
        ))}
      </nav>

      {/* підсумок і для поточного тижня — головна картка вкладки */}
      <WeekWrap s={s} monday={mon} title={t(when === 'last_week' ? 'wrap' : when)} />
      {days.some(d => sleepSum(d) != null || dayPct(d) > 0) && <AiWeek s={s} mon={mon} update={update} />}
      <div class="grid"><div class="col">
        <h3 class="grp o2">{t('wk_ahead')}</h3>
        <section class="card o2 goals-c"><GoalsCard {...{ s, update, mon, onDeleted, rem }} /></section>
        <section class="card o2"><Lock on={locked} ask={onLock}><Plans s={s} today={today} update={update} onDeleted={onDeleted} {...notify} /></Lock></section>
      </div><div class="col">
        <h3 class="grp o3">{t('wk_how')}</h3>
        <section class="card o3"><h2>{t('habits')}</h2>
          <div class="hm" role="group" aria-label={t('habits_week')}>
            {SHORT.map(d => <span key={d} class="hd">{d}</span>)}<span />
            {H.map(({ id, e, n }, i) => {
              const cnt = days.filter(d => d.habits[i]).length;
              return [
                <span key={'n' + id} class="nm"><span class="e">{e}</span>{n}</span>,
                ...days.map((d, j) => (
                  // лише перегляд: відмічають звички на «Сьогодні»
                  <span key={j} role="img" class={`dot ${d.habits[i] ? 'y' : ''} ${week[j] === today ? 'cur' : ''}`} style={{ '--dc': dc[j] }}
                    aria-label={`${n}, ${DAYS[j]}: ${d.habits[i] ? '✓' : '—'}`}><i /></span>
                )),
                <span key={'c' + id} class="cnt">{cnt}/7</span>,
              ];
            })}
          </div>
        </section>
        <section class="card o4"><h2>{t('state')} <span class="n">{t('avg_week')}</span></h2>
          <div class="tiles">{stats.map(([e, v, val, lb, col]) => (
            <div key={lb} class="tile"><span class="e" aria-hidden="true">{e}</span>
              <b style={{ color: v == null ? 'var(--sub)' : col }}>{v == null ? '—' : val()}</b><small>{lb}</small></div>
          ))}</div>
        </section>
      </div></div>
    </div>
  );
}
