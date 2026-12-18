// Вибір дати (календар) і часу (циферблат) у стилі трекера — замість системних віконець, які на кожному телефоні інші.
// На телефоні аркуш виїжджає знизу, на ПК — посередині. <dialog> дає фокус, Esc і затемнення.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { tapStart, tapOk } from './fx.js';
import { t, tl, locale } from './i18n.js';
import { Icon } from './icons.jsx';
import { parseIso, isoDate, addDays, weekday, clamp } from './calc.js';

const p2 = n => String(n).padStart(2, '0'), stop = e => e.stopPropagation();
const fmt = (d, o) => parseIso(d).toLocaleDateString(locale(), o), up = s => s[0].toUpperCase() + s.slice(1);

// Розгорнута на місці панель (каталог іконок, вода в «Нормах»): дотик поза нею закриває її. skip — кнопка, що сама відкриває й закриває. Вікно поверх (dialog) — не «поза»
// pointerup, а не down: гортання сторінки не рахується; пауза — щоб натиснута кнопка встигла спрацювати
export function useOutside(box, skip, close) {
  useEffect(() => {
    let tm; const up = e => { if (!box.current?.contains(e.target) && !e.target.closest?.(skip + ',dialog')) tm = setTimeout(close, 60); };
    document.addEventListener('pointerup', up, true); return () => { clearTimeout(tm); document.removeEventListener('pointerup', up, true); };
  }, []);
}

export function Sheet({ title, onClose, children }) {
  const ref = useRef();
  useLayoutEffect(() => { const d = ref.current; d.showModal(); return () => d.close(); }, []);
  // stop: інакше стрілки й рух пальця в аркуші ще й гортали б дні (App.jsx), а Esc закривав би асистента
  return <dialog ref={ref} class="pkd" aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onKeyDown={stop} onPointerDown={stop} onClick={e => { stop(e); if (e.target === ref.current) onClose(); }}>
    <div class="pk-in">{children}</div></dialog>;
}

// кнопка з вибраним значенням; тап відкриває аркуш (lock — гостю замість аркуша кажемо увійти)
export function Field({ text, empty, label, icon, short, lock, children }) {
  const [open, setOpen] = useState(false), btn = useRef(), close = () => { setOpen(false); requestAnimationFrame(() => btn.current?.focus({ preventScroll: true })); };
  return <><button type="button" ref={btn} class={`pk ${empty ? 'none' : ''}`} aria-haspopup="dialog" aria-label={`${label}: ${text}`} onPointerDown={tapStart} onClick={e => tapOk(e) && (lock ? lock() : setOpen(true))}><Icon n={icon} />{!(short && empty) && text}</button>{open && children(close)}</>;
}

// value — 'YYYY-MM-DD'; min — раніші дні недоступні; yearly — рік не показуємо (день народження)
export function DateField({ value, set, min = '', yearly, label }) {
  const today = isoDate(new Date()), text = value === today && !yearly ? t('tab_today')
    : fmt(value, { ...(!yearly && { weekday: 'short' }), day: 'numeric', month: yearly ? 'long' : 'short', ...(!yearly && value.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
  return <Field text={text} label={label} icon="week">{close => <Calendar {...{ value, min, yearly, today, label }} onClose={close} set={d => { set(d); close(); }} />}</Field>;
}

function Calendar({ value, set, min, yearly, today, label, onClose }) {
  const [ym, setYm] = useState(value.slice(0, 7)), [months, setMonths] = useState(false), [y, m] = ym.split('-').map(Number);
  const go = n => { const d = new Date(y, m - 1 + (months ? n * 12 : n), 1); if (d.getFullYear() >= 1900 && d.getFullYear() <= 2100) setYm(isoDate(d).slice(0, 7)); };
  const first = ym + '-01', lead = weekday(first), days = new Date(y, m, 0).getDate(), low = ym <= min.slice(0, 7);
  const quick = yearly ? [] : [[t('tab_today'), today], [t('pk_tom'), addDays(today, 1)], [t('pk_week'), addDays(today, 7)]].filter(([, d]) => d >= min);
  return <Sheet title={label} onClose={onClose}>
    <div class="pk-h"><button type="button" class="pk-ar" aria-label={t('pk_prev')} disabled={months ? `${y}` <= min.slice(0, 4) : low} onClick={() => go(-1)}><Icon n="prev" /></button>
      <button type="button" class="pk-m" aria-expanded={months} onClick={() => setMonths(!months)} aria-live="polite">{months ? y : up(fmt(first, { month: 'long' })) + (yearly ? '' : ` ${y}`)}</button>
      <button type="button" class="pk-ar" aria-label={t('pk_next')} onClick={() => go(1)}><Icon n="next" /></button></div>
    {months ? <div class="pk-ms">{Array.from({ length: 12 }, (_, i) => { const k = `${y}-${p2(i + 1)}`;
        return <button type="button" key={k} class={k === value.slice(0, 7) ? 'on' : ''} disabled={k < min.slice(0, 7)} onClick={() => { setYm(k); setMonths(false); }}>{up(fmt(k + '-01', { month: 'short' }))}</button>; })}</div>
      : <div class="pk-g" key={ym}>{tl('short').map(d => <small key={d} aria-hidden="true">{d}</small>)}
        {Array.from({ length: days }, (_, i) => { const d = `${ym}-${p2(i + 1)}`;
          return <button type="button" key={d} data-d={d} class={`${d === value ? 'on' : ''} ${d === today ? 'now' : ''}`} style={i ? undefined : { gridColumnStart: lead + 1 }} disabled={d < min}
            aria-pressed={d === value} aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => set(d)}>{i + 1}</button>; })}</div>}
    {quick.length > 0 && <div class="tags pk-q">{quick.map(([lb, d]) => <button type="button" key={lb} class={d === value ? 'on' : ''} onClick={() => set(d)}>{lb}</button>)}</div>}
  </Sheet>;
}

// Циферблат: зовнішнє коло 1–12, внутрішнє 13–00; хвилини — дотиком по 5, а якщо вести пальцем — по одній.
// Лише для пальця й миші: з клавіатури й читачем екрана час міняють у цифрах над ним (Digits)
const C = 120, OUT = 96, IN = 60, inner = h => !h || h > 12;
const at = (turn, r) => { const a = turn * 2 * Math.PI; return [C + r * Math.sin(a), C - r * Math.cos(a)]; };
function Dial({ min, v, set, done }) {
  const from = useRef(null);
  const pick = (e, fine) => {
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 2 * C - C, y = ((e.clientY - b.top) / b.height) * 2 * C - C;
    const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1, h = Math.round(turn * 12) % 12;
    set(min ? (fine ? Math.round(turn * 60) : Math.round(turn * 12) * 5) % 60 : Math.hypot(x, y) < (OUT + IN) / 2 ? (h ? h + 12 : 0) : h || 12);
  };
  const on = {
    onPointerDown: e => { from.current = { x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} pick(e); },
    onPointerMove: e => { const f = from.current; if (!f || (!f.on && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 6)) return; f.on = true; pick(e, true); },
    onPointerUp: () => { if (from.current) { from.current = null; done(); } }, onPointerCancel: () => { from.current = null; },
  };
  const r = !min && inner(v) ? IN : OUT, [x, y] = at(min ? v / 60 : v / 12, r);
  return <svg class="dial" viewBox={`0 0 ${2 * C} ${2 * C}`} aria-hidden="true" {...on}>
    <circle cx={C} cy={C} r={C} class="d-bg" /><line x1={C} y1={C} x2={x} y2={y} /><circle cx={C} cy={C} r="4" /><circle cx={x} cy={y} r="18" />
    <g key={min}>{Array.from({ length: min ? 12 : 24 }, (_, i) => { const n = min ? i * 5 : i, [tx, ty] = at(i / 12, !min && inner(n) ? IN : OUT);
      return <text key={n} x={tx} y={ty} class={`${n === v ? 'on' : ''} ${!min && inner(n) ? 'in' : ''}`}>{min || !n ? p2(n) : n}</text>; })}</g>
    {min && v % 5 > 0 && <circle cx={x} cy={y} r="2.5" class="d-dot" />}
  </svg>;
}
// великі цифри над циферблатом: тап — що міняємо (години чи хвилини); стрілки або цифри з клавіатури
function Digits({ n, v, set, label, on, pick }) {
  const typed = useRef('');
  const key = e => {
    const d = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (d) { e.preventDefault(); typed.current = ''; set((v + d + n) % n); }
    else if (/^\d$/.test(e.key)) { const x = typed.current + e.key; typed.current = +x < n && x.length < 3 ? x : e.key; set(clamp(+typed.current, 0, n - 1)); }
  };
  return <div class={`dg ${on ? 'on' : ''}`} tabIndex={0} role="spinbutton" aria-label={label} aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={v} aria-valuetext={p2(v)} onKeyDown={key} onClick={pick} onFocus={pick}>{p2(v)}</div>;
}

// value — 'HH:MM' або ''; clear — чи можна лишити без часу; short — без часу лише дзвіночок (у вузьких рядках)
export function TimeField({ value, set, clear, short, label, lock, icon = short ? 'bell' : 'clock' }) {
  return <Field text={value || t('pk_none')} empty={!value} label={label} short={short} lock={lock} icon={icon}>{close => <Clock {...{ value, clear, label }} onClose={close} set={x => { set(x); close(); }} />}</Field>;
}
function Clock({ value, set, clear, label, onClose }) {
  const [[h, m], setHm] = useState(() => (value ? value.split(':').map(Number) : [Math.min(23, new Date().getHours() + 1), 0]));   // порожньо — найближча повна година
  const [min, setMin] = useState(false), now = `${p2(h)}:${p2(m)}`;   // спершу години, після вибору — хвилини
  return <Sheet title={label} onClose={onClose}>
    <div class="pk-w"><Digits n={24} v={h} label={t('pk_h')} on={!min} pick={() => setMin(false)} set={x => setHm([x, m])} /><b aria-hidden="true">:</b><Digits n={60} v={m} label={t('pk_min')} on={min} pick={() => setMin(true)} set={x => setHm([h, x])} /></div>
    <Dial min={min} v={min ? m : h} set={x => setHm(min ? [h, x] : [x, m])} done={() => setMin(true)} />
    <div class="tags pk-q">{['09:00', '12:00', '15:00', '18:00', '21:00'].map(x => <button type="button" key={x} class={x === now ? 'on' : ''} onClick={() => setHm(x.split(':').map(Number))}>{x}</button>)}</div>
    <button type="button" class="primary" onClick={() => set(now)}>{t('pk_ok', now)}</button>
    {clear && value && <button type="button" class="ghost" onClick={() => set('')}>{t('pk_clear')}</button>}
  </Sheet>;
}
