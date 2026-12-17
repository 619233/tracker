// Картка «Плани» на «Тижні»: зустрічі, дзвінки, дні народження — з датою, часом і нагадуванням (plans.js).
// Те саме вміє записати асистент. Тап по рядку — змінити.
import { useRef, useState } from 'preact/hooks';
import { t, tl, locale } from './i18n.js';
import { Icon } from './icons.jsx';
import { parseIso, isoDate } from './calc.js';
import { REM, YEARLY_MAX, upcoming, fireAt, fixRem, savePlan, removePlan } from './plans.js';
import { newId } from './store.js';
import { bump } from './fx.js';

const hm = d => d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
const dm = d => d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
// «🔔 16:00» або «🔔 26 квіт., 17:00», якщо нагадаємо в інший день; порожньо — без нагадування
export const bell = ({ date, at, rem }) => { if (rem == null) return ''; const f = fireAt(date, at, rem); return '🔔 ' + (isoDate(f) === date ? '' : dm(f) + ', ') + hm(f); };

const EMPTY = { text: '', at: '', rem: 0, yearly: false };
export function Plans({ s, today, update, onDeleted, perm, pushed, allow }) {
  const l = upcoming(s, today), [all, setAll] = useState(false), [f, setF] = useState({ ...EMPTY, date: today }), inp = useRef();   // f.id — змінюємо наявний
  const set = p => setF(x => ({ ...x, ...p })), reset = () => setF({ ...EMPTY, date: today });
  const year = today.slice(0, 4), day = d => parseIso(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== year && { year: 'numeric' }) });
  const save = e => {
    e.preventDefault();
    const text = f.text.trim(), id = f.id || newId(); if (!text || !f.date) return inp.current.focus();
    if (f.yearly && !f.id && s.settings.yearly.length >= YEARLY_MAX) return;
    update(n => savePlan(n, { ...f, id, text, at: f.at || null, rem: f.yearly ? f.rem : fixRem(f.date, f.at, f.rem, new Date()) }, today));
    bump(`.plan[data-id="${id}"]`, 'in'); reset(); if (f.rem != null) allow();
  };
  const del = x => {
    const was = structuredClone(x); update(n => removePlan(n, x.id, today)); if (f.id === x.id) reset();
    onDeleted(t('deleted_x', x.text), () => update(n => savePlan(n, was, today)));
  };
  const edit = x => { setF({ id: x.id, text: x.text, date: x.date, at: x.at || '', rem: x.rem ?? null, yearly: !!x.yearly }); inp.current.focus(); };
  const open = f.id || f.text, rems = REM.filter(m => f.at || !m || m >= 1440);   // «за годину» — лише коли є час
  return <>
    <h2>{t('pl_h')} {l.length > 0 && <span class="n">{l.length}</span>}</h2>
    {l.length ? (all ? l : l.slice(0, 5)).map(x => (
      <div key={x.id} class={`row plan ${f.id === x.id ? 'on' : ''}`} data-id={x.id}>
        <button class="pl" aria-label={t('pl_edit', x.text)} onClick={() => edit(x)}>
          <span>{x.yearly && '🎉 '}{x.text}</span><small>{day(x.date)}{x.at && `, ${x.at}`}{x.yearly && ` · ${t('pl_yearly').toLocaleLowerCase(locale())}`}{x.rem != null && ' · ' + bell(x)}</small></button>
        <button class="del" onClick={e => e.detail < 2 && del(x)} aria-label={t('del', x.text)}><Icon n="x" /></button>
      </div>
    )) : <p class="note">{t('pl_empty')}</p>}
    {l.length > 5 && <div class="quiet pl-all"><button onClick={() => setAll(!all)}>{all ? t('pl_less') : t('pl_all', l.length)}</button></div>}
    {l.some(x => x.rem != null) && (perm === 'none' ? <p class="note">{t('remind_ios')}</p>
      : perm !== 'granted' ? <p class="note" role="status">{t('pl_off')} <button class="lnk" onClick={allow}>{t('allow')}</button></p>
      : pushed === false && <p class="note">{t('remind_fail')}</p>)}
    <form onSubmit={save}>
      <div class="add"><input ref={inp} value={f.text} placeholder={t('pl_new')} maxLength={200} aria-label={t('pl_new')} autocomplete="off" onInput={e => set({ text: e.currentTarget.value })} />
        {!open && <button aria-label={t('add')}><Icon n="plus" /></button>}</div>
      {open && <div class="pl-f">
        <label class="switch"><span>{t('pl_date')}</span><input type="date" required value={f.date} min={f.yearly ? '1900-01-01' : today} max="2100-12-31" onChange={e => set({ date: e.currentTarget.value })} /></label>
        <label class="switch"><span>{t('pl_time')}</span><input type="time" value={f.at} onChange={e => { const at = e.currentTarget.value; set({ at, ...(!at && f.rem > 0 && f.rem < 1440 && { rem: 0 }) }); }} /></label>
        <label class="switch"><span>{t('pl_rem')}</span><select aria-label={t('pl_rem')} value={f.rem ?? ''} onChange={e => { const v = e.currentTarget.value; set({ rem: v === '' ? null : +v }); }}>
          {rems.map(m => <option key={m} value={m}>{!m && !f.at ? t('pl_at9') : tl('pl_rems')[REM.indexOf(m)]}</option>)}
          {f.rem != null && !rems.includes(f.rem) && <option value={f.rem}>{bell(f)}</option>}
          <option value="">{t('pl_norem')}</option></select></label>
        <label class="switch"><span>{t('pl_yearly')}</span><input type="checkbox" role="switch" checked={f.yearly} onChange={e => set({ yearly: e.currentTarget.checked })} /></label>
        <button class="primary">{t(f.id ? 'pl_save' : 'add')}</button>
        <button type="button" class="ghost" onClick={reset}>{t('pl_cancel')}</button>
      </div>}
    </form>
  </>;
}
