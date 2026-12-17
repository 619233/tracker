// Вибір дати (календар) і часу (два «барабани») у стилі трекера — замість системних віконець, які на кожному телефоні інші.
// На телефоні аркуш виїжджає знизу, на ПК — посередині. <dialog> дає фокус, Esc і затемнення.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t, tl, locale } from './i18n.js';
import { Icon } from './icons.jsx';
import { parseIso, isoDate, addDays, weekday, clamp } from './calc.js';

const p2 = n => String(n).padStart(2, '0'), stop = e => e.stopPropagation();
const fmt = (d, o) => parseIso(d).toLocaleDateString(locale(), o), up = s => s[0].toUpperCase() + s.slice(1);

function Sheet({ title, onClose, children }) {
  const ref = useRef(), [on, setOn] = useState(false);   // вміст — лише коли аркуш уже видно: у прихованому барабан не прокрутити до потрібної години
  useLayoutEffect(() => { const d = ref.current; d.showModal(); setOn(true); return () => d.close(); }, []);
  // stop: інакше стрілки й рух пальця в аркуші ще й гортали б дні (App.jsx), а Esc закривав би асистента
  return <dialog ref={ref} class="pkd" aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onKeyDown={stop} onPointerDown={stop} onClick={e => { stop(e); if (e.target === ref.current) onClose(); }}>
    <div class="pk-in">{on && children}</div></dialog>;
}

// кнопка з вибраним значенням; тап відкриває аркуш
function Field({ text, empty, label, icon, short, children }) {
  const [open, setOpen] = useState(false), btn = useRef(), close = () => { setOpen(false); requestAnimationFrame(() => btn.current?.focus({ preventScroll: true })); };
  return <><button type="button" ref={btn} class={`pk ${empty ? 'none' : ''}`} aria-haspopup="dialog" aria-label={`${label}: ${text}`} onClick={() => setOpen(true)}><Icon n={icon} />{!(short && empty) && text}</button>{open && children(close)}</>;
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

const ROW = 40;   // висота рядка барабана, та сама — у styles.css (.wheel)
// «барабан»: гортання, тап по числу, стрілки або цифри з клавіатури
function Wheel({ n, v, set, label }) {
  const el = useRef(), typed = useRef(''), to = (i, smooth) => el.current.scrollTo({ top: i * ROW, behavior: smooth ? 'smooth' : 'instant' });
  useLayoutEffect(() => { if (Math.round(el.current.scrollTop / ROW) !== v) to(v); }, [v]);
  const key = e => {
    const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
    if (d) { e.preventDefault(); typed.current = ''; set((v + d + n) % n); }
    else if (/^\d$/.test(e.key)) { const x = typed.current + e.key; typed.current = +x < n && x.length < 3 ? x : e.key; set(clamp(+typed.current, 0, n - 1)); }
  };
  return <div class="wheel" ref={el} tabIndex={0} role="spinbutton" aria-label={label} aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={v} aria-valuetext={p2(v)} onKeyDown={key}
    onScroll={() => { const i = clamp(Math.round(el.current.scrollTop / ROW), 0, n - 1); if (i !== v) set(i); }}>
    {Array.from({ length: n }, (_, i) => <div key={i} class={i === v ? 'on' : ''} aria-hidden="true" onClick={() => to(i, true)}>{p2(i)}</div>)}</div>;
}

// value — 'HH:MM' або ''; clear — чи можна лишити без часу; short — без часу лише дзвіночок (у вузьких рядках)
export function TimeField({ value, set, clear, short, label }) {
  return <Field text={value || t('pk_none')} empty={!value} label={label} short={short} icon={short ? 'bell' : 'clock'}>{close => <Clock {...{ value, clear, label }} onClose={close} set={x => { set(x); close(); }} />}</Field>;
}
function Clock({ value, set, clear, label, onClose }) {
  const [[h, m], setHm] = useState(() => (value ? value.split(':').map(Number) : [Math.min(23, new Date().getHours() + 1), 0]));   // порожньо — найближча повна година
  const at = `${p2(h)}:${p2(m)}`;
  return <Sheet title={label} onClose={onClose}>
    <div class="pk-w"><Wheel n={24} v={h} label={t('pk_h')} set={x => setHm(a => [x, a[1]])} /><b aria-hidden="true">:</b><Wheel n={60} v={m} label={t('pk_min')} set={x => setHm(a => [a[0], x])} /></div>
    <div class="tags pk-q">{['09:00', '12:00', '15:00', '18:00', '21:00'].map(x => <button type="button" key={x} class={x === at ? 'on' : ''} onClick={() => setHm(x.split(':').map(Number))}>{x}</button>)}</div>
    <button type="button" class="primary" onClick={() => set(at)}>{t('pk_ok', at)}</button>
    {clear && value && <button type="button" class="ghost" onClick={() => set('')}>{t('pk_clear')}</button>}
  </Sheet>;
}
