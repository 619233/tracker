// Картка «Стан»: повзунки сну, води, стресу, енергії + настрій, емоції, самопочуття (перенесено з макета)
import { useEffect, useRef, useState } from 'preact/hooks';
import { level, sleepLevel, stressLevel, sleepMax, sleepSum, sleepCap, clash, addEmo } from './calc.js';
import { t, tl, locale, EMO_KEYS } from './i18n.js';
import { buzz, bump, tapStart, tapOk } from './fx.js';
import { Range } from './Range.jsx';
import { Icon } from './icons.jsx';
import { Cat } from './Cat.jsx';
import { Sheet, TimeField, useOutside } from './Picker.jsx';

export const ENERGY = ['🚀', '⚡⚡⚡⚡', '⚡⚡⚡', '⚡⚡', '🪫'];   // індекс 0 = найбільше; максимум — ракета
export const MOOD = ['😄', '🙂', '😐', '😕', '😞'];
export const WELL = ['💪', '🙂', '😐', '🤕', '🤒'];

export const fmt = n => String(+n.toFixed(2)).replace('.', locale().startsWith('en') ? '.' : ',');

// Повзунки стану за нормами N (settings.norm).
// def — де стоїть повзунок, поки значення не вказано (у дані не пишеться, щоб не псувати середні)
export const SL = N => ({
  sleep: { lb: t('sleep'), min: 0, max: 24, step: 0.5, def: N.sleep, unit: t('u_h'), col: v => sleepLevel(v, N) },
  nap: { lb: t('nap'), min: 0, max: 24, step: 0.5, def: 0, unit: t('u_h'), col: v => sleepLevel(v, N) },
  water: { lb: t('water'), min: 0, max: 4, step: 0.25, def: 1, unit: t('u_l'), col: v => level(v / N.water) },
  stress: { lb: t('stress'), min: 1, max: 10, step: 1, def: 3, unit: ' / 10', col: v => stressLevel(v, N) },
  energy: { lb: t('energy'), min: 1, max: 5, step: 1, def: 3, unit: '', col: v => (v >= 4 ? 'var(--high)' : v === 3 ? 'var(--mid)' : 'var(--low)') },
});
const num = (k, v) => (k === 'energy' ? ENERGY[5 - v] : fmt(v));

// «Живі» іконки: емодзі за значенням; x — стан для особливої анімації (ракета злітає, батарейка блимає, стрес тремтить)
const NAP = ['🌱', '🐈', '🐑', '🐨', '🐼', '🐢', '🦔', '🦉'];   // денний сон: стільки ж, як у нічного, по 3 години на кожну
export const LIVE = N => ({
  sleep: { ico: v => (v < 5 ? '😫' : v < 7 ? '🥱' : v <= sleepMax(N) ? '😴' : v <= 12 ? '🦥' : v <= 14 ? '🐌' : v <= 16 ? '🥴' : v <= 20 ? '😶‍🌫️' : '🫠'), x: v => (v >= 7 && v <= sleepMax(N) ? 'calm' : '') },
  nap: { ico: v => NAP[Math.min(7, Math.floor(v / 3))], x: () => '' },
  water: { ico: v => (v < 0.75 ? '🌵' : v < 1.5 ? '🥤' : v <= 3 ? '💧' : '🌊'), x: v => (v >= N.water ? 'wave' : '') },
  stress: { ico: v => (v <= 3 ? '😌' : v <= N.stress ? '🙂' : v <= 7 ? '😬' : '🤯'), x: v => (v > 7 ? 'shaky' : '') },
  energy: { ico: v => (v >= 4 ? '⚡' : v === 3 ? '🔋' : v === 2 ? '😮‍💨' : '🪫'), x: v => (v >= 5 ? 'max' : v <= 1 ? 'min' : '') },
});

// рух емодзі (клас an-… у styles.css); вода, що досягла норми, ще й погойдується (data-x=wave)
const ANIM = {
  '😫': 'breathe', '🥱': 'breathe', '😴': 'breathe', '🦥': 'hang', '🐌': 'crawl', '🥴': 'tipsy', '😶‍🌫️': 'fog', '🫠': 'melt',   // нічний сон
  '🌱': 'grow', '🐑': 'graze', '🐨': 'cuddle', '🐼': 'roll', '🐢': 'peek', '🦔': 'curl', '🦉': 'owl',   // денний сон; 🐈 рухається сам (Cat.jsx)
  '🌵': 'prick', '🥤': 'tilt', '💧': 'shine', '🌊': 'bob',   // вода
  '😌': 'calm', '🙂': 'nod', '😬': 'oops', '🤯': 'heavy',   // стрес
  '⚡': 'spark', '🔋': 'charge', '😮‍💨': 'sigh', '🪫': 'lean',   // енергія
};

// Повзунок: показане число «доганяє» справжнє з уповільненням (~0,6 с), кожен крок мʼяко спалахує
// sum — сон за добу: від нього лише колір обох повзунків сну; емодзі — кожен від свого значення
function Slider({ k, v, set, N, extra, sum }) {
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
        <span><span key={ico} class={`sic swap an-${ANIM[ico] || 'self'}`} id={'i-' + k} aria-hidden="true" onAnimationEnd={e => e.currentTarget.classList.remove('swap')}>{ico === '🐈' ? <Cat /> : ico}</span> {c.lb}</span>
        <span>{v == null ? <b class="val none">—</b> : <b class="val"><b key={shown} class="tk" id={'v-' + k}>{num(k, shown)}</b>{c.unit}</b>}{extra}</span>
      </div>
      <Range min={c.min} max={c.max} step={c.step} value={val} label={c.lb} color={v == null ? 'var(--sub)' : c.col(sum ?? val)} set={x => set(k, x)} />
    </div>
  );
}

// Нагадування пити воду: дзвіночок біля води. Сервер (push.sql) шле «💧 …» кожні every год від from до to, поки не випито норму.
// w = { rem: settings.waterRem (false | true — старе «так» | { every, from, to }), set, lock (гостю — замість аркуша) }
const WDEF = { every: 2, from: '09:00', to: '21:00' };
const wRule = w => ({ ...WDEF, ...(typeof w.rem === 'object' && w.rem) });
// налаштування нагадування: в аркуші біля «Води» і розгорнуте в «Нормах»; close — згорнути / закрити
export function WaterPanel({ w, close, inline }) {
  const box = useRef(); useOutside(box, '.wbell', () => inline && close());   // в аркуші поза панеллю закриває сам аркуш
  const on = !!w.rem, r = wRule(w);
  const put = p => { const x = { ...r, ...p }; if (x.from >= x.to) [x.from, x.to] = [x.to, x.from]; w.set(x); };   // «з» завжди раніше за «до»
  return <div class="wr" ref={box}>
    <h3>💧 {t('water_rem')}</h3>
    <div class="tags pk-q">{[1, 1.5, 2, 3].map(h => <button type="button" key={h} class={on && r.every === h ? 'on' : ''} aria-pressed={on && r.every === h} onClick={() => put({ every: h })}>{t('water_every', fmt(h))}</button>)}</div>
    <div class="row2"><span>{t('w_from')}</span><TimeField label={t('w_from')} value={r.from} set={v => v && put({ from: v })} /></div>
    <div class="row2"><span>{t('w_to')}</span><TimeField label={t('w_to')} value={r.to} set={v => v && put({ to: v })} /></div>
    <p class="note">{t('water_rem_n')}</p>
    {on ? <><button type="button" class="primary" onClick={close}>{t('done_btn')}</button>
      <button type="button" class="ghost" onClick={() => { w.set(false); close(); }}>{t('water_off')}</button></>
      : <button type="button" class="primary" onClick={() => { put({}); close(); }}>{t('water_on')}</button>}
  </div>;
}
// дзвіночок праворуч (як у задач): увімкнено — видно інтервал; tap — аркуш або, в «Нормах», розгорнути панель (toggle)
export function WaterBell({ w, toggle }) {
  const [open, setOpen] = useState(false), on = !!w.rem, r = wRule(w);
  return <>
    <button type="button" class={`wbell ${on ? 'on' : ''}`} aria-haspopup={toggle ? undefined : 'dialog'} aria-expanded={toggle ? w.open : undefined}
      aria-label={t('water_rem') + (on ? ': ' + t('water_every', fmt(r.every)) : '')} onPointerDown={tapStart}
      onClick={e => tapOk(e) && (w.lock ? w.lock() : toggle ? toggle() : setOpen(true))}><Icon n="bell" />{on && fmt(r.every) + t('u_h')}</button>
    {open && <Sheet title={t('water_rem')} onClose={() => setOpen(false)}><WaterPanel w={w} close={() => setOpen(false)} /></Sheet>}
  </>;
}

export function StateCard({ day, edit, N, water, nap }) {
  const MOOD_LB = tl('mood'), WELL_LB = tl('well'), EMO = tl('emo');
  const set = (k, v) => edit(d => { d[k] = k === 'sleep' ? sleepCap(v, d.nap) : k === 'nap' ? sleepCap(v, d.sleep) : v; });
  const sum = sleepSum(day), naps = nap || day.nap != null;   // записаний денний сон видно, навіть коли галочку вже знято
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
      <Slider k="sleep" v={day.sleep} set={set} N={N} sum={sum} />
      {naps && <Slider k="nap" v={day.nap} set={set} N={N} sum={sum} extra={sum != null && <small> · {t('sleep_total', fmt(sum))}</small>} />}
      {['water', 'stress', 'energy'].map(k => <Slider key={k} k={k} v={day[k]} set={set} N={N} extra={k === 'water' && water && <WaterBell w={water} />} />)}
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
