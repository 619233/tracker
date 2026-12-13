// Картка «Стан»: повзунки сну, води, стресу, енергії + настрій, емоції, самопочуття (перенесено з макета)
import { useEffect, useRef, useState } from 'preact/hooks';
import { level, sleepLevel, stressLevel, sleepMax, clash, addEmo } from './calc.js';
import { t, tl, locale, EMO_KEYS } from './i18n.js';
import { buzz, bump } from './fx.js';

export const ENERGY = ['🚀', '⚡⚡⚡⚡', '⚡⚡⚡', '⚡⚡', '🪫'];   // індекс 0 = найбільше; максимум — ракета
export const MOOD = ['😄', '🙂', '😐', '😕', '😞'];
export const WELL = ['💪', '🙂', '😐', '🤕', '🤒'];

export const fmt = n => String(+n.toFixed(2)).replace('.', locale().startsWith('en') ? '.' : ',');

// Повзунки стану за нормами N (settings.norm).
// def — де стоїть повзунок, поки значення не вказано (у дані не пишеться, щоб не псувати середні)
export const SL = N => ({
  sleep: { lb: t('sleep'), min: 0, max: 12, step: 0.5, def: N.sleep, unit: t('u_h'), hint: v => (v > sleepMax(N) ? t('too_much') : t('norm_x', fmt(N.sleep))), col: v => sleepLevel(v, N) },
  water: { lb: t('water'), min: 0, max: 4, step: 0.25, def: 1, unit: t('u_l'), hint: () => t('norm_x', fmt(N.water)), col: v => level(v / N.water) },
  stress: { lb: t('stress'), min: 1, max: 10, step: 1, def: 3, unit: ' / 10', hint: () => t('limit_x', N.stress), col: v => stressLevel(v, N) },
  energy: { lb: t('energy'), min: 1, max: 5, step: 1, def: 3, unit: '', hint: () => '', col: v => (v >= 4 ? 'var(--high)' : v === 3 ? 'var(--mid)' : 'var(--low)') },
});
const num = (k, v) => (k === 'energy' ? ENERGY[5 - v] : fmt(v));

// «Живі» іконки: емодзі за значенням; x — стан для особливої анімації (ракета злітає, батарейка блимає, стрес тремтить)
export const LIVE = N => ({
  sleep: { ico: v => (v < 5 ? '😫' : v < 7 ? '🥱' : v <= sleepMax(N) ? '😴' : '🦥'), x: v => (v >= 7 && v <= sleepMax(N) ? 'calm' : '') },
  water: { ico: v => (v < 0.75 ? '🌵' : v < 1.5 ? '🥤' : v <= 3 ? '💧' : '🌊'), x: v => (v >= N.water ? 'wave' : '') },
  stress: { ico: v => (v <= 3 ? '😌' : v <= N.stress ? '🙂' : v <= 7 ? '😬' : '🤯'), x: v => (v > 7 ? 'shaky' : '') },
  energy: { ico: v => (v >= 4 ? '⚡' : v === 3 ? '🔋' : v === 2 ? '😮‍💨' : '🪫'), x: v => (v >= 5 ? 'max' : v <= 1 ? 'min' : '') },
});

// Повзунок: показане число «доганяє» справжнє з уповільненням (~0,6 с), кожен крок мʼяко спалахує
function Slider({ k, v, set, N }) {
  const c = SL(N)[k], val = v ?? c.def, live = LIVE(N)[k], x = live.x(val), ico = live.ico(val);
  const [shown, setShown] = useState(val);
  const t = useRef({ cur: val, to: val, raf: 0 }), box = useRef(), lastX = useRef(x);
  useEffect(() => {
    const s = t.current; s.to = val;
    if (s.raf || s.cur === val) return;
    const tick = () => {
      s.cur += (s.to - s.cur) * 0.085; if (Math.abs(s.to - s.cur) < c.step * 0.08) s.cur = s.to;
      setShown(Math.round(s.cur / c.step) * c.step);
      s.raf = s.cur !== s.to ? requestAnimationFrame(tick) : 0;
    };
    s.raf = requestAnimationFrame(tick);
  }, [val]);
  useEffect(() => () => cancelAnimationFrame(t.current.raf), []);
  // коротка «тривожна» анімація лише в момент переходу в новий стан
  useEffect(() => {
    if (lastX.current === x) return; lastX.current = x;
    const el = box.current; el.classList.remove('alert'); void el.offsetWidth; el.classList.add('alert');
  }, [x]);
  return (
    <div class="sl" ref={box} data-x={x}>
      <div class="h">
        <span><span key={ico} class="sic swap" id={'i-' + k} aria-hidden="true" onAnimationEnd={e => e.currentTarget.classList.remove('swap')}>{ico}</span> {c.lb}</span>
        <span>{v == null ? <b class="val none">—</b> : <b class="val"><b key={shown} class="tk" id={'v-' + k}>{num(k, shown)}</b>{c.unit}</b>} <small>{c.hint(val)}</small></span>
      </div>
      <input type="range" min={c.min} max={c.max} step={c.step} value={val} aria-label={c.lb}
        style={{ '--p': ((val - c.min) / (c.max - c.min)) * 100 + '%', '--c': v == null ? 'var(--sub)' : c.col(val) }}
        onInput={e => set(k, +e.currentTarget.value)} />
    </div>
  );
}

export function StateCard({ day, edit, N }) {
  const MOOD_LB = tl('mood'), WELL_LB = tl('well'), EMO = tl('emo');
  const set = (k, v) => edit(d => { d[k] = v; });
  const pick = (k, i) => { edit(d => { d[k] = d[k] === i ? null : i; }); buzz(); bump(`[data-k=${k}][data-v="${i}"]`); };   // повторний тап — зняти
  const emo = day.emo || [];
  const tapEmo = w => {
    let dropped = [];
    edit(d => { const l = d.emo || []; if (l.includes(w)) d.emo = l.filter(x => x !== w); else { dropped = l.filter(x => clash(x, w)); d.emo = addEmo(l, w); } });
    buzz(); bump(`[data-w="${w}"]`); dropped.forEach(x => bump(`[data-w="${x}"]`, 'drop'));
  };
  const chips = (k, E, LB) => (
    <div class="chips">{E.map((e, i) => (
      <button key={i} data-k={k} data-v={i} class={day[k] === i ? 'on' : ''} aria-pressed={day[k] === i}
        aria-label={`${t(k)}: ${LB[i]}`} title={LB[i]} onClick={() => pick(k, i)}>{e}</button>
    ))}</div>
  );
  return (
    <section class="card o4"><h2>{t('state')}</h2>
      {['sleep', 'water', 'stress', 'energy'].map(k => <Slider key={k} k={k} v={day[k]} set={set} N={N} />)}
      <div class="sub-h">{t('mood')} · <b>{day.mood != null ? MOOD_LB[day.mood] : t('not_chosen')}</b></div>
      {chips('mood', MOOD, MOOD_LB)}
      <div class="tags" aria-label={t('emotions')}>
        {EMO_KEYS.map((w, i) => <button key={w} data-w={w} class={emo.includes(w) ? 'on' : ''} aria-pressed={emo.includes(w)} onClick={() => tapEmo(w)}>{EMO[i]}</button>)}
      </div>
      <div class="sub-h">{t('well')} · <b>{day.well != null ? WELL_LB[day.well] : t('not_chosen')}</b></div>
      {chips('well', WELL, WELL_LB)}
    </section>
  );
}
