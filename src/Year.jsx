// Екран «Рік»: підсумок року (як «Підсумок тижня»), карта року (тап по дню — відкрити день), цілі року
import { useState } from 'preact/hooks';
import { yearStats, yearKey, avg, dayPct, fullDay, isoDate, weekday, dayEmpty, sleepSum } from './calc.js';
import { t, tl } from './i18n.js';
import { Icon, EmptyArt } from './icons.jsx';
import { dm } from './Today.jsx';
import { Goals, Summary, AiCard, pc, r1, mName } from './Week.jsx';

export function Year({ s, y, today, update, openDay, step, goYear, onDeleted, rem }) {
  const cy = +today.slice(0, 4);
  const r = yearStats(s, y), H = s.settings.habits, M = r.months;
  const bm = M.reduce((b, x, i) => ((x.pct ?? -1) > (M[b].pct ?? -1) ? i : b), 0), top = r.top[0];
  const yd = Object.keys(s.days).filter(k => k.startsWith(y + '-')).map(k => s.days[k]);

  return (
    <div>
      <header class="top">
        <div class="t">{y === cy ? <small>{t('this_year')}</small> : <button class="back" onClick={goYear}>{t('this_year')}</button>}<h1>{t('tab_year')}<span>, {y}</span></h1></div>
        <button class="icon-btn" onClick={() => step(-1)} aria-label={t('prev_y')}><Icon n="prev" /></button>
        <button class="icon-btn" onClick={() => step(1)} aria-label={t('next_y')}><Icon n="next" /></button>
      </header>

      {r.weeks.length ? (
        <Summary title={t('year_wrap')} label={y} pct={r.pct} done={t('year_done')} best={M[bm].pct == null ? -1 : bm}
          bars={M.map((x, i) => [x.pct ?? 0, mName(y, i, 'short').slice(0, 3)])} tiles={[
            [t('best_month'), M[bm].pct == null ? '—' : mName(y, bm), M[bm].pct == null ? '' : pc(M[bm].pct)],
            [t('top_habit'), top ? H[top.i].e + ' ' + H[top.i].n : '—', top ? t('days_n', top.n) : t('ahead')],
            [t('sleep_avg'), r1(avg(yd.map(sleepSum))) + t('u_h'), t('water_x', r1(avg(yd.map(d => d.water))))],
            [t('tasks_done'), t('n_of', r.tDone, r.tAll), pc(r.tDone / Math.max(r.tAll, 1))],
          ]} />
      ) : <section class="card"><EmptyArt title={t('year_empty')} sub={t('year_empty_sub')} /></section>}

      {r.weeks.length > 0 && <AiYear s={s} y={y} update={update} />}
      <div class="grid"><div class="col">
        <section class="card o1"><h2>{t('year_map')}</h2><small class="map-hint">{t('map_hint')}</small>
          <YearMap s={s} y={y} today={today} openDay={openDay} />
        </section>
      </div><div class="col">
        <section class="card o2">
          <Goals s={s} update={update} k={yearKey(y)} f="ygoals" title={t('year_goals', y)} ph={t('new_goal_any')} onDeleted={onDeleted} rem={rem} />
        </section>
      </div></div>
    </div>
  );
}

// Висновок ШІ за рік: по місяцях — середній стан, скільки днів кожна звичка, задачі; плюс цілі року
function AiYear({ s, y, update }) {
  const H = s.settings.habits;
  const data = () => {
    const months = [];
    for (let m = 0; m < 12; m++) {
      const p = `${y}-${String(m + 1).padStart(2, '0')}-`, ds = Object.keys(s.days).filter(k => k.startsWith(p)).map(k => s.days[k]).filter(d => !dayEmpty(d) || sleepSum(d) != null);
      if (!ds.length) continue;
      const a = k => { const v = avg(ds.map(d => d[k])); return v == null ? null : Math.round(v * 10) / 10; }, tk = ds.flatMap(d => d.tasks || []);
      months.push({ month: p.slice(0, 7), days: ds.length, sleep: avg(ds.map(sleepSum)), water: a('water'), stress: a('stress'), energy: a('energy'), mood: a('mood'), well: a('well'),
        habits: Object.fromEntries(H.map(h => [h.n, ds.filter(d => d.habits?.[h.id]).length])), tasks: `${tk.filter(x => x.done).length}/${tk.length}` });
    }
    return { habits: H.map(h => h.n), norm: s.settings.norm, goals: (s.weeks[yearKey(y)]?.ygoals || []).map(g => ({ text: g.text, done: g.done })), months };
  };
  // 1 січня буває понеділком (2029) — тоді в цьому ж рядку вже лежить висновок тижня
  return <AiCard s={s} slot={yearKey(y)} f={weekday(yearKey(y)) ? 'ai' : 'yai'} update={update} mode="year" data={data} sub={t('ay_sub')} openKey="tracker-ay-open" />;
}

// 12 рядків-місяців по днях; насиченість кольору дня = % виконання дня.
// Тап по назві місяця — під рядком плавно розгортається цей місяць календарем із великими клітинками.
// live — місяці, чиї клітинки намальовано: відкритий і ті, що ще згортаються.
function YearMap({ s, y, today, openDay }) {
  const H = s.settings.habits, [z, setZ] = useState(null), [live, setLive] = useState([]), SHORT = tl('short');
  const cell = (d, cls = '', label) => {
    const rec = s.days[d], p = rec ? dayPct(fullDay(rec, H)) : 0;
    return <button key={d} class={`${cls} ${d === today ? 'now' : ''} ${d > today ? 'fut' : ''} ${p > 0.55 ? 'hi' : ''}`} onClick={() => openDay(d)}
      style={p ? { background: `color-mix(in srgb,var(--day) ${Math.round(25 + 75 * p)}%,var(--ring))` } : null}
      aria-label={`${dm(d)}: ${rec ? pc(p) : '—'}`}>{label}</button>;
  };
  return (
    <div class="ymap">{Array.from({ length: 12 }, (_, m) => {
      const n = new Date(y, m + 1, 0).getDate(), days = Array.from({ length: n }, (_, i) => isoDate(new Date(y, m, i + 1)));
      return [
        <div key={m} class="ym-row">
          <button class={`ym-m ${z === m ? 'on' : ''}`} aria-expanded={z === m} aria-label={mName(y, m)} onClick={() => { setZ(z === m ? null : m); setLive(l => [...new Set([...l, m])]); }}>{mName(y, m, 'short').slice(0, 3)}</button>
          <div class="ym-cells">{days.map(d => cell(d))}</div>
        </div>,
        <div key={'z' + m} class={`ym-fold ${z === m ? 'on' : ''}`} inert={z !== m}
          onTransitionEnd={e => e.target === e.currentTarget && z !== m && setLive(l => l.filter(x => x !== m))}>
          <div>{live.includes(m) && <div class="ym-zoom">
            {SHORT.map(w => <span key={w}>{w}</span>)}
            {Array.from({ length: weekday(days[0]) }, (_, i) => <i key={'e' + i} />)}
            {days.map((d, i) => cell(d, 'zd', i + 1))}
          </div>}</div>
        </div>,
      ];
    })}</div>
  );
}
