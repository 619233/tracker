// Картка «Календар» на «Тижні» (у коді — плани): зустрічі, дзвінки, дні народження — з датою, часом і нагадуванням (plans.js).
// Те саме вміє записати асистент. Тап по рядку — змінити.
import { useRef, useState } from 'preact/hooks';
import { t, tl, locale } from './i18n.js';
import { Icon } from './icons.jsx';
import { parseIso, isoDate, addDays } from './calc.js';
import { DAWN, REM, YEARLY_MAX, upcoming, fireAt, fixRem, nextYearly, savePlan, removePlan, findPlan, goalPlan, dropGoalPlan } from './plans.js';
import { newId } from './store.js';
import { bump } from './fx.js';
import { DateField, TimeField, Field, Sheet } from './Picker.jsx';
import { Pick } from './Profile.jsx';

const hm = d => d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
const dm = d => d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
// «🔔 16:00» або «🔔 26 квіт., 17:00», якщо нагадаємо в інший день; порожньо — без нагадування
export const bell = ({ date, at, rem }) => { if (rem == null) return ''; const f = fireAt(date, at, rem); return '🔔 ' + (isoDate(f) === date ? '' : dm(f) + ', ') + hm(f); };

// чому нагадування на цей пристрій не прийде (якщо все гаразд — нічого)
export const NotifyNote = ({ perm, pushed, allow }) => (perm === 'none' ? <p class="note">{t('remind_ios')}</p>
  : perm !== 'granted' ? <p class="note" role="status">{t('pl_off')} <button type="button" class="lnk" onClick={allow}>{t('allow')}</button></p>
  : pushed === false && <p class="note">{t('remind_fail')}</p>);

const EMPTY = { text: '', at: '', rem: 0, yearly: false };
// нагадування вимкнено в «Профілі» — одним дотиком увімкнути
export const QuietNote = ({ loud }) => <p class="note">{t('q_off')} <button type="button" class="lnk" onClick={loud}>{t('q_on')}</button></p>;

// дзвіночок у рядку цілі: коли про неї нагадати (у той день стане задачею «🎯 …»)
export function GoalBell({ s, g, update, rem }) {
  const today = isoDate(new Date()), p = findPlan(s, 'goal-' + g.id), on = p && !p.done && p.date >= today ? p : null;
  const text = on ? [on.date !== today && dm(parseIso(on.date)), on.at || DAWN].filter(Boolean).join(', ') : t('pk_none');
  return <Field short empty={!on} text={text} lock={rem.lock} icon={s.settings.quiet ? 'clock' : 'bell'} label={`${t('pl_rem')}, ${g.text}`}>
    {close => <GoalForm {...{ s, g, update, rem, on, today }} onClose={close} />}</Field>;
}
function GoalForm({ s, g, update, rem, on, today, onClose }) {
  const [f, setF] = useState({ date: on?.date || addDays(today, 1), at: on?.at || DAWN }), late = fireAt(f.date, f.at, 0) <= new Date(), quiet = s.settings.quiet;
  return <Sheet title={t('pl_rem')} onClose={onClose}>
    <b class="pk-t">{g.text}</b>
    <div class="switch"><span>{t('pl_date')}</span><DateField label={t('pl_date')} value={f.date} min={today} set={date => setF({ ...f, date })} /></div>
    <div class="switch"><span>{t('pl_time')}</span><TimeField label={t('pl_time')} value={f.at} set={at => setF({ ...f, at })} /></div>
    {late && <p class="note" role="status">{t('ar_past')}</p>}{quiet && <QuietNote loud={rem.loud} />}
    <button type="button" class="primary" disabled={late} onClick={() => { update(n => goalPlan(n, g, f, today)); if (!quiet) rem.allow(); onClose(); }}>{t('ar_yes')}</button>
    {on && <button type="button" class="ghost" onClick={() => { update(n => dropGoalPlan(n, g.id, today)); onClose(); }}>{t('pl_norem')}</button>}
  </Sheet>;
}

export function Plans({ s, today, update, onDeleted, perm, pushed, allow, loud }) {
  const quiet = s.settings.quiet;
  const l = upcoming(s, today), [all, setAll] = useState(false), [f, setF] = useState({ ...EMPTY, date: today }), inp = useRef();   // f.id — змінюємо наявний
  const set = p => setF(x => ({ ...x, ...p })), reset = () => setF({ ...EMPTY, date: today });
  const year = today.slice(0, 4), day = d => parseIso(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== year && { year: 'numeric' }) });
  const save = e => {
    e.preventDefault();
    const text = f.text.trim(), id = f.id || newId(); if (!text || !f.date) return inp.current.focus();
    if (f.yearly && !f.id && s.settings.yearly.length >= YEARLY_MAX) return;
    update(n => savePlan(n, { ...f, id, text, at: f.at || null, rem: f.yearly ? f.rem : fixRem(f.date, f.at, f.rem, new Date()) }, today));
    bump(`.plan[data-id="${id}"]`, 'in'); reset(); if (f.rem != null && !quiet) allow();
  };
  const del = x => {
    const was = structuredClone(x); update(n => removePlan(n, x.id, today)); if (f.id === x.id) reset();
    onDeleted(t('deleted_x', x.text), () => update(n => savePlan(n, was, today)));
  };
  const edit = x => { setF({ id: x.id, text: x.text, date: x.date, at: x.at || '', rem: x.rem ?? null, yearly: !!x.yearly }); inp.current.focus(); };
  const open = f.id || f.text, rems = [...REM.filter(m => f.at || !m || m >= 1440), ...(f.rem == null || REM.includes(f.rem) ? [] : [f.rem]), null];   // «за годину» — лише коли є час
  return <>
    <h2>{t('pl_h')} {l.length > 0 && <span class="n">{l.length}</span>}</h2>
    <p class="note lead">{t('pl_empty')}</p>
    {l.length ? (all ? l : l.slice(0, 5)).map(x => (
      <div key={x.id} class={`row plan ${f.id === x.id ? 'on' : ''}`} data-id={x.id}>
        <button class="pl" aria-label={t('pl_edit', x.text)} onClick={() => edit(x)}>
          <span>{x.yearly && '🎉 '}{x.text}</span><small>{day(x.date)}{x.at && `, ${x.at}`}{x.yearly && ` · ${t('pl_yearly').toLocaleLowerCase(locale())}`}{x.rem != null && !quiet && ' · ' + bell(x)}</small></button>
        <button class="del" onClick={e => e.detail < 2 && del(x)} aria-label={t('del', x.text)}><Icon n="x" /></button>
      </div>
    )) : null}
    {l.length > 5 && <div class="quiet pl-all"><button onClick={() => setAll(!all)}>{all ? t('pl_less') : t('pl_all', l.length)}</button></div>}
    {!quiet && l.some(x => x.rem != null) && <NotifyNote {...{ perm, pushed, allow }} />}
    <form onSubmit={save}>
      <div class="add"><input ref={inp} value={f.text} placeholder={t('pl_new')} maxLength={200} aria-label={t('pl_new')} autocomplete="off" onInput={e => set({ text: e.currentTarget.value })} />
        {!open && <button aria-label={t('add')}><Icon n="plus" /></button>}</div>
      {open && <div class="pl-f">
        <div class="switch"><span>{t('pl_date')}</span><DateField label={t('pl_date')} value={f.date} min={f.yearly ? '' : today} yearly={f.yearly} set={date => set({ date })} /></div>
        <div class="switch"><span>{t('pl_time')}</span><TimeField label={t('pl_time')} value={f.at} clear set={at => set({ at, ...(!at && f.rem > 0 && f.rem < 1440 && { rem: 0 }) })} /></div>
        <label class="switch"><span>{t('pl_yearly')}</span><input type="checkbox" role="switch" checked={f.yearly} onChange={e => { const yearly = e.currentTarget.checked; set({ yearly, ...(!yearly && f.date < today && { date: nextYearly(f.date.slice(5), today) }) }); }} /></label>
        <div class="sub-h">{t('pl_rem')}</div>
        {quiet ? <QuietNote loud={loud} /> : <Pick label={t('pl_rem')} items={rems.map(m => (m == null ? t('pl_norem') : !REM.includes(m) ? bell(f) : !m && !f.at ? t('pl_at9') : tl('pl_rems')[REM.indexOf(m)]))} on={rems.indexOf(f.rem)} set={i => set({ rem: rems[i] })} />}
        <button class="primary">{t(f.id ? 'pl_save' : 'add')}</button>
        <button type="button" class="ghost" onClick={reset}>{t('pl_cancel')}</button>
      </div>}
    </form>
  </>;
}
