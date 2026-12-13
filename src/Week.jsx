// Екран «Тиждень» і картка «Підсумок тижня»
import { useRef } from 'preact/hooks';
import { dayPct, weekDates, weekPct, fullDay, mondayOf, weekSummary, avg, normPct, level, sleepLevel, stressLevel, parseIso } from './calc.js';
import { DAY_COLORS } from './theme.js';
import { t, tl } from './i18n.js';
import { Icon, Check, Ring, EmptyArt } from './icons.jsx';
import { newId } from './store.js';
import { buzz, bump } from './fx.js';
import { dm, weekLabel } from './Today.jsx';
import { fmt, MOOD, WELL, ENERGY } from './State.jsx';

const pc = p => Math.round(p * 100) + '%';

// Підсумок тижня: середнє %, найкращий день, звичка-лідер, сон, задачі (вигляд — з макета)
export function WeekWrap({ s, monday }) {
  const H = s.settings.habits, week = weekDates(monday), w = weekSummary(week.map(d => fullDay(s.days[d], H))), DAYS = tl('days'), SHORT = tl('short');
  const r1 = x => (x == null ? '—' : fmt(Math.round(x * 10) / 10));
  if (w.empty) return null;
  return (
    <section class="card wrap" aria-label={t('wrap')}>
      <div class="wr-h"><span>{t('wrap')} ✨</span><small>{weekLabel(week)}</small></div>
      <div class="wr-big"><b>{pc(w.pct)}</b><span>{t('wrap_done')}</span></div>
      <div class="bars">{w.P.map((p, i) => (
        <div key={i}><i class={i === w.best ? 'best' : ''} style={{ '--h': p.toFixed(2), animationDelay: 0.1 + i * 0.06 + 's' }} /><span>{SHORT[i]}</span></div>
      ))}</div>
      <div class="wr-grid">
        <div style={{ animationDelay: '.3s' }}><small>{t('best_day')}</small><b>{DAYS[w.best]}</b><span>{pc(w.P[w.best])}</span></div>
        <div style={{ animationDelay: '.38s' }}><small>{t('top_habit')}</small><b>{w.top < 0 ? '—' : H[w.top].e + ' ' + H[w.top].n}</b><span>{w.top < 0 ? t('ahead') : t('of_7', w.topCnt)}</span></div>
        <div style={{ animationDelay: '.46s' }}><small>{t('sleep_avg')}</small><b>{r1(w.sleep)}{t('u_h')}</b><span>{t('water_x', r1(w.water))}</span></div>
        <div style={{ animationDelay: '.54s' }}><small>{t('tasks_done')}</small><b>{t('n_of', w.tDone, w.tAll)}</b><span>{pc(w.tDone / Math.max(w.tAll, 1))}</span></div>
      </div>
    </section>
  );
}

export function Week({ s, date, today, update, editDay, step, openDay, onHabit }) {
  const dark = s.settings.dark, dc = DAY_COLORS[dark ? 'dark' : 'light'], H = s.settings.habits, N = s.settings.norm;
  const DAYS = tl('days'), SHORT = tl('short'), MOOD_LB = tl('mood'), WELL_LB = tl('well');
  const week = weekDates(date), mon = week[0], days = week.map(d => fullDay(s.days[d], H));
  const goals = s.weeks[mon]?.goals || [], gDone = goals.filter(g => g.done).length;
  const tasks = days.flatMap(d => d.tasks), tDone = tasks.filter(t => t.done).length;
  const hDone = days.reduce((a, d) => a + d.habits.filter(Boolean).length, 0);
  const thisMon = mondayOf(today);
  const wrap = mon < thisMon;   // минулі тижні — з підсумком (поточний підсумок — на «Сьогодні» з неділі 18:00)
  const input = useRef();

  const editGoals = fn => update(n => { fn(((n.weeks[mon] ??= {}).goals ??= [])); });
  const addGoal = e => {
    e.preventDefault();
    const text = input.current.value.trim(); if (!text) return;
    const id = newId();
    editGoals(l => l.push({ id, text, done: false }));
    input.current.value = ''; bump(`.goal[data-id="${id}"]`, 'in'); input.current.focus();
  };
  const tickGoal = id => { editGoals(l => { const g = l.find(x => x.id === id); g.done = !g.done; }); buzz(); bump(`.goal[data-id="${id}"]`); };
  const delGoal = (e, id) => {
    const row = e.currentTarget.closest('.goal'); if (row.classList.contains('out')) return;
    row.classList.add('out');
    setTimeout(() => editGoals(l => { const i = l.findIndex(g => g.id === id); if (i >= 0) l.splice(i, 1); }), 260);
  };
  const mark = (j, i) => { const id = H[i].id; editDay(week[j], d => { d.habits[id] = !d.habits[id]; }); buzz(); bump(`.hm [data-c="${i}-${j}"]`); onHabit(); };

  // середні значення стану за тиждень (лише заповнені дні)
  const a = k => avg(days.map(d => d[k]));
  const sl = a('sleep'), wa = a('water'), st = a('stress'), en = a('energy'), mo = a('mood'), we = a('well');
  const r1 = x => fmt(Math.round(x * 10) / 10);
  const stats = [
    ['😴', t('sleep'), sl, () => r1(sl) + t('u_h'), () => t('of_norm', pc(normPct(sl, N.sleep))), sleepLevel(sl, N)],
    ['💧', t('water'), wa, () => r1(wa) + t('u_l'), () => t('of_goal', pc(normPct(wa, N.water))), level(wa / N.water)],
    ['🌡', t('stress'), st, () => `${r1(st)} / 10`, () => t('limit_x', N.stress), stressLevel(st, N)],
    ['⚡', t('energy'), en, () => ENERGY[5 - Math.round(en)], () => t('of_5', r1(en)), en >= 4 ? 'var(--high)' : en >= 3 ? 'var(--mid)' : 'var(--low)'],
    [mo == null ? '🙂' : MOOD[Math.round(mo)], t('mood'), mo, () => MOOD_LB[Math.round(mo)], () => '', 'var(--text)'],
    [we == null ? '💪' : WELL[Math.round(we)], t('well'), we, () => WELL_LB[Math.round(we)], () => '', 'var(--text)'],
  ];

  return (
    <div>
      <header class="top">
        <div class="t"><small>{t(mon === thisMon ? 'this_week' : mon < thisMon ? 'last_week' : 'next_week')}</small>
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

      {wrap && <WeekWrap s={s} monday={mon} />}
      <div class="grid"><div class="col">
        <section class="card hero o1">
          <Ring size={104} pct={weekPct(days)} color="var(--day)" label={pc(weekPct(days))} fs={24} />
          <div class="info"><b>{t('week_done')}</b>
            <div class="pill"><span>{t('tasks')}</span><span>{tDone} / {tasks.length}</span></div>
            <div class="pill"><span>{t('habits')}</span><span>{hDone} / {H.length * 7}</span></div>
            <div class="pill"><span>{t('goals_short')}</span><span>{gDone} / {goals.length}</span></div></div>
        </section>

        <section class="card o2"><h2>{t('goals')} <span class="n">{t('n_of', gDone, goals.length)}</span></h2>
          {goals.length ? goals.map(g => (
            <div key={g.id} class={`task goal ${g.done ? 'done' : ''}`} data-id={g.id}>
              <button class="tick" onClick={() => tickGoal(g.id)} aria-pressed={g.done} aria-label={t('goal_done', g.text)}><Check /></button>
              <span class="txt">{g.text}</span>
              <button class="del" onClick={e => delGoal(e, g.id)} aria-label={t('del', g.text)}><Icon n="x" /></button>
            </div>
          )) : <EmptyArt title={t('no_goals')} sub={t('no_goals_sub')} />}
          <form class="add" onSubmit={addGoal}>
            <input ref={input} placeholder={t('new_goal')} maxLength={120} aria-label={t('new_goal')} autocomplete="off" />
            <button aria-label={t('add_goal')}><Icon n="plus" /></button>
          </form>
        </section>
      </div><div class="col">
        <section class="card o3"><h2>{t('habits')} {s.settings.hint < 3 && <span class="n">{t('tap_done')}</span>}</h2>
          <div class="hm" role="table" aria-label={t('habits_week')}>
            {SHORT.map(d => <span key={d} class="hd">{d}</span>)}<span />
            {H.map(({ id, e, n }, i) => {
              const cnt = days.filter(d => d.habits[i]).length;
              return [
                <span key={'n' + id} class="nm"><span class="e">{e}</span>{n}</span>,
                ...days.map((d, j) => (
                  <button key={j} data-c={`${i}-${j}`} class={`dot ${d.habits[i] ? 'y' : ''} ${week[j] === today ? 'cur' : ''}`} style={{ '--dc': dc[j] }}
                    aria-pressed={d.habits[i]} aria-label={`${n}, ${DAYS[j]}`} onClick={() => mark(j, i)}><i /></button>
                )),
                <span key={'c' + id} class="cnt">{cnt}/7</span>,
              ];
            })}
          </div>
        </section>

        <section class="card o4"><h2>{t('state')} <span class="n">{t('avg_week')}</span></h2>
          {stats.map(([e, lb, v, val, sub, col]) => (
            <div key={lb} class="stat"><span class="e" aria-hidden="true">{e}</span><span class="lb">{lb}</span>
              {v == null ? <b class="none">—</b> : <><small>{sub()}</small><b style={{ color: col }}>{val()}</b></>}</div>
          ))}
        </section>
      </div></div>
    </div>
  );
}
