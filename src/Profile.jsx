// Екран «Профіль»: вигляд (тема, акцент, мова), норми, звички, регулярні задачі, нагадування, установка.
// Також екран вітання при першому запуску.
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ACCENTS } from './theme.js';
import { Icon, EmptyArt } from './icons.jsx';
import { newId, defHabits } from './store.js';
import { t, tl, LANGS, LANG_LB, locale, HABIT_ICONS, ICON_GROUPS, NEWER_ICONS, NEW_HABIT } from './i18n.js';
import { fmt } from './State.jsx';
import { Range } from './Range.jsx';
import { isoDate, seasonOf, isSouth } from './calc.js';
import { TimeField, useOutside } from './Picker.jsx';
import { NotifyNote } from './Plans.jsx';
import { setHabitAt, setReg, setRegAt } from './plans.js';
import { bump } from './fx.js';
import { WaterBell, WaterPanel } from './State.jsx';
import { VOICES, speak, hush } from './voice.js';
import { oldLink, sendLink, verifyCode, signOut, deleteAccount } from './sync.js';
import { captcha } from './captcha.js';
import { notifyTexts, canDraw } from './notify.js';
import { iconFor } from './habitIcon.js';
import { EditText } from './EditText.jsx';
import { newsFresh } from './news.js';

// акаунт і синхронізація (Supabase): email → лист із кодом → вхід.
// Посилання в листі немає навмисно (див. sync.js). Без налаштованого Supabase картки немає.
function Account({ sync }) {
  const [mail, setMail] = useState(''), [sent, setSent] = useState(false), [code, setCode] = useState(''), [msg, setMsg] = useState(() => (oldLink ? t('acc_bad_link') : '')), [wait, setWait] = useState(false), box = useRef();
  const send = async () => sendLink(mail.trim(), await captcha(box.current, locale().slice(0, 2)));
  const act = async (fn, ok) => {
    setWait(true); setMsg('');
    try { const r = await fn(); if (r?.error) throw r.error; ok?.(); } catch (e) { if (e.code === 'otp_expired') setCode(''); setMsg(/captcha/i.test(e.message) ? (/^\d+$/.test(e.code) ? t('acc_captcha_no', e.code) : t('acc_captcha')) : /rate limit|only request this after/i.test(e.message) ? t('acc_limit') : e.code === 'otp_expired' ? t('acc_bad_code') : e.own ? e.message : t('acc_err')); }
    setWait(false);
  };
  // код — 8 цифр (Email OTP Length у Supabase): щойно введено всі — входимо самі
  const enter = v => act(() => verifyCode(mail.trim(), v));
  // курсора не видно, тож він завжди після останньої цифри (виділене не чіпаємо — його можна замінити)
  const toEnd = ({ currentTarget: el }) => el.selectionStart === el.selectionEnd && el.setSelectionRange(8, 8);
  const typed = e => {
    const v = e.currentTarget.value.replace(/\D/g, '').slice(0, 8);
    e.currentTarget.value = v;
    if (v === code) return;
    setCode(v); if (v.length === 8 && !wait) enter(v);
  };
  if (sync.st === 'off') return null;
  if (sync.email) return <>
    <p class="note">{t('acc_in', sync.email)}</p>
    <p class="note" role="status">{t('sync_' + sync.st)}{sync.unsent ? ` · ${t('sync_unsent', sync.unsent)}` : ''}</p>
    <button class="ghost" disabled={wait} onClick={() => act(async () => { if (!(await signOut())) throw Object.assign(new Error(t('acc_unsent')), { own: true }); })}>{t('acc_out')}</button>
    {msg && <p class="note" role="alert">{msg}</p>}
  </>;
  // після надсилання — лише поле коду; «Надіслати ще раз» і «Інший email» — тихі кнопки нижче, щоб не зачепити випадково
  if (sent) return <>
    <p class="note">{t('acc_sent', mail.trim())}</p>
    <form class="add stack" onSubmit={e => { e.preventDefault(); enter(code); }}>
      {/* справжнє поле одне (прозоре, поверх клітинок): тому працюють вставлення, автозаповнення й читач екрана */}
      <div class="code">
        {Array.from({ length: 8 }, (_, i) => <i key={i} aria-hidden="true" class={i === Math.min(code.length, 7) ? 'on' : ''}>{code[i]}</i>)}
        <input name="code" inputMode="numeric" pattern="[0-9]{8}" required value={code} aria-label={t('acc_code')} autocomplete="one-time-code" onInput={typed}
          onClick={toEnd} onKeyUp={toEnd} />
      </div>
      <button class="primary" disabled={wait}>{t('acc_enter')}</button>
    </form>
    <div ref={box} class="captcha" />
    {msg && <p class="note" role="alert">{msg}</p>}
    <div class="quiet">
      <button type="button" disabled={wait} onClick={() => act(send)}>{t('acc_again')}</button>
      <button type="button" disabled={wait} onClick={() => { setSent(false); setCode(''); setMsg(''); }}>{t('acc_other')}</button>
    </div>
  </>;
  return <>
    <p class="note">{t('acc_note')}</p>
    <form class="add stack" onSubmit={e => { e.preventDefault(); act(send, () => setSent(true)); }}>
      <input type="email" required value={mail} placeholder="email@example.com" aria-label="Email" autocomplete="email" onInput={e => setMail(e.currentTarget.value)} />
      <button class="primary" disabled={wait}>{t('acc_send')}</button>
    </form>
    <div ref={box} class="captcha" />
    {msg && <p class="note" role="alert">{msg}</p>}
  </>;
}

// «Видалити акаунт» — у два кроки, бо назавжди
function DeleteAccount({ email }) {
  const [ask, setAsk] = useState(false), [wait, setWait] = useState(false), [err, setErr] = useState(false);
  const del = async () => { setWait(true); setErr(false); try { await deleteAccount(); } catch (e) { console.warn('delete', e); setErr(true); setWait(false); } };
  return ask ? <div class="danger" role="alert">
      <p class="note"><b>{t('del_q', email)}</b> {t('del_note')}</p>
      <button class="ghost" disabled={wait} onClick={() => setAsk(false)}>{t('del_no')}</button>
      <button class="ghost bad" disabled={wait} onClick={del}>{t('del_yes')}</button>
      {err && <p class="note">{t('acc_err')}</p>}
    </div> : <div class="quiet"><button onClick={() => setAsk(true)}>{t('del_acc')}</button></div>;
}

// закрите для гостя: вміст видно розмитим, натиснути не можна (inert), дотик відкриває віконце «увійди»
export const Lock = ({ on, ask, children }) => (on ? <div class="lock">
  <div class="lock-in" inert>{children}</div>
  <div class="lock-over"><button onClick={ask}><span><Icon n="lock" />{t('lock_open')}</span></button></div>
</div> : children);

// нагадування: дозволити / заборонити (саме на цьому пристрої видно те, що є насправді), час, стан і приклад
function Remind({ st, update, email, perm, pushed, setRemind }) {
  const on = !!st.remind && perm === 'granted', list = notifyTexts(st.lang);
  const [n] = useState(Math.random), [title, body] = list[Math.floor(n * list.length)].split('|');
  return <>
    <label class="switch"><span>{t('rm_eve')}</span><input type="checkbox" role="switch" checked={on} onChange={e => setRemind(e.currentTarget.checked)} /></label>
    {on && <div class="switch"><span>{t('remind_at')}</span><TimeField label={t('remind_at')} value={st.remindAt} set={v => update(n => { n.settings.remindAt = v; })} /></div>}
    <p class="note">{t(perm === 'denied' ? 'remind_off' : perm === 'none' ? 'remind_ios' : !on ? 'remind_why' : email && pushed === false ? 'remind_fail' : 'remind_note')}</p>
    {on && <div class="note-ex"><small>{t('remind_ex')}</small><b>{title}</b><span>{body}</span></div>}
  </>;
}

// перший символ (з урахуванням складених емодзі на кшталт 🧘‍♀️)
// перше малювання сотні емодзі довге: готуємо їх заздалегідь, щоб список іконок відкривався без затримки
function warmIcons(own) {
  canDraw('🦷');
  const c = document.createElement('canvas').getContext('2d'); if (!c) return;
  c.font = '22px ' + getComputedStyle(document.body).fontFamily; c.fillText([...own, ...HABIT_ICONS].join(''), 0, 22);
}
// вибір іконки звички: тап по готовій — і панель закрилась; нижче можна вставити свій емодзі
// «Видалити зайві» — окремий режим, щоб не стерти випадково; іконки, що стоять у звичок, видалити не можна
function IconPick({ value, own, used, set, del, close }) {
  // перевірка малюнка повільна (десятки штук підвішували телефон), тож лише одна: є 🦷 — є й решта новіших
  const box = useRef(), fresh = canDraw('🦷'); useOutside(box, '.emo', close); useEffect(() => {
    const g = box.current.firstElementChild, on = g.querySelector('.on');   // каталог одразу показує вибрану іконку
    if (on) g.scrollTop += on.getBoundingClientRect().top - g.getBoundingClientRect().top - (g.clientHeight - on.offsetHeight) / 2;
    box.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  const [edit, setEdit] = useState(false), spare = own.some(e => !used.includes(e));
  if (edit && spare) return <div class="icons edit" ref={box} role="group" aria-label={t('own_edit')}>
    <div>{own.map(e => <button type="button" key={e} disabled={used.includes(e)} aria-label={t('del', e)} onClick={() => del(e)}>{e}{!used.includes(e) && <Icon n="x" />}</button>)}</div>
    <div class="own"><span>{t(own.some(e => used.includes(e)) ? 'own_tap_used' : 'own_tap')}<b>{t('own_n', own.length, OWN_MAX)}</b></span><button type="button" class="lnk" onClick={() => setEdit(false)}>{t('done_btn')}</button></div>
  </div>;
  return <div class="icons" ref={box} role="group" aria-label={t('habit_emoji')}>
    <div>{[['ig_own', own], ...ICON_GROUPS].map(([k, l]) => l.length > 0 && <Fragment key={k}><small>{t(k)}</small>
      {l.filter(e => fresh || !NEWER_ICONS.includes(e)).map(e => <button type="button" key={e} class={e === value ? 'on' : ''} aria-pressed={e === value} onClick={() => set(e)}>{e}</button>)}</Fragment>)}</div>
    <div class="own"><span><label for="own-e">{t('habit_own')}</label><b>{t('own_n', own.length, OWN_MAX)}{spare && <button type="button" class="lnk" onClick={() => setEdit(true)}>{t('own_edit')}</button>}</b></span><input id="own-e" onInput={e => { const v = first(e.currentTarget.value); if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(v)) set(v); else e.currentTarget.value = ''; }} /></div>
  </div>;
}
// свої емодзі (settings.icons) стоять на початку каталогу: щойно вставлені й ті, що вже є у звичок (їх міг додати асистент)
const OWN_MAX = 200;   // більше — найстаріші випадають: рядок налаштувань у хмарі не має розпухати
const ownIcons = st => [...new Set([...(st.icons || []), ...st.habits.map(h => h.e)])].filter(e => e !== '✅' && !HABIT_ICONS.includes(e)).slice(0, OWN_MAX);
const first = v => [...new Intl.Segmenter().segment(v.trim())][0]?.segment || '';

// вибір одного з кількох варіантів (мова, тема) — той самий вигляд, що й емоції
export const Pick = ({ items, on, set, label }) => (
  <div class="tags" role="group" aria-label={label}>
    {items.map((x, i) => <button type="button" key={i} class={i === on ? 'on' : ''} aria-pressed={i === on} onClick={() => set(i)}>{x}</button>)}
  </div>
);

function Look({ st, update }) {
  return <>
    <div class="sub-h">{t('s_lang')}</div>
    <Pick label={t('s_lang')} items={LANG_LB} on={LANGS.indexOf(st.lang)} set={i => update(n => { n.settings.lang = LANGS[i]; })} />
    <div class="sub-h">{t('s_theme')}</div>
    <Pick label={t('s_theme')} items={[t('light'), t('dark'), t('auto')]} on={st.auto ? 2 : +st.dark} set={i => update(n => { n.settings.auto = i === 2; if (i < 2) n.settings.dark = !!i; })} />
    {/* яку тему зараз повідомляє браузер / телефон — щоб було видно, чому «Авто» світла чи темна */}
    {st.auto && <p class="note">{t('auto_now', t(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))}</p>}
  </>;
}

// голос асистента: тап — одразу чути приклад
function Voice({ v, update }) {
  useEffect(() => hush, []);
  const set = p => { const n = { ...v, ...p }; update(x => { x.settings.voice = n; }); speak(['try'], n); };
  return <>
    <Pick label={t('s_voice')} items={[...Array.from({ length: VOICES }, (_, i) => t('v_n', i + 1)), t('v_off')]} on={v.off ? VOICES : v.v}
      set={i => set(i === VOICES ? { off: true } : { off: false, v: i })} />
    {!v.off && <>
      <div class="sub-h">{t('v_rate')}</div>
      <Pick label={t('v_rate')} items={tl('v_rates')} on={v.rate} set={rate => set({ rate })} />
    </>}
    <p class="note">{t('v_note')}</p>
  </>;
}

export function Welcome({ s, sync, update }) {
  const st = s.settings;
  // увійшли й звірились із хмарою — одразу в трекер, без «Почати»
  useEffect(() => { if (sync.email && !sync.first) update(n => { n.settings.welcomed = true; }); }, [sync.email, sync.first]);
  // мова змінює й назви звичок за замовчуванням (лише тут, до першого запуску)
  const upd = fn => update(n => { const l = n.settings.lang; fn(n); if (n.settings.lang !== l) n.settings.habits = defHabits(n.settings.lang); });
  return (
    <div class="welcome"><section class="card">
      <EmptyArt title={t('hello')} sub={t('hello_sub')} />
      <Look st={st} update={upd} />
      {sync.st !== 'off' && <><div class="sub-h">{t('acc_have')}</div><Account sync={sync} /></>}
      <button class={sync.st === 'off' || sync.email ? 'primary' : 'ghost'} onClick={() => update(n => { n.settings.welcomed = true; })}>{t(sync.st === 'off' || sync.email ? 'start' : 'start_no')}</button>
    </section></div>
  );
}

function Norm({ k, lb, v, min, max, step, unit, set, extra, children }) {
  return (
    <div class="sl">
      <div class="h"><span>{lb}</span><span><b class="val">{fmt(v)}{unit}</b>{extra}</span></div>
      <Range min={min} max={max} step={step} value={v} label={lb} color="var(--acc)" set={x => set(k, x)} />
      {children}
    </div>
  );
}

// сезонне оформлення: вкл/вимк, звуки, день народження 'MM-DD' (неповну дату теж зберігаємо — вона просто ні з чим не збігається)
function Season({ st, update }) {
  const set = (k, v) => update(n => { n.settings[k] = v; });
  const [mm = '', dd = ''] = st.birthday.split('-'), pad = i => String(i).padStart(2, '0');
  const bd = (m, d) => set('birthday', m || d ? `${m}-${d}` : '');
  return <>
    <label class="switch"><span>{t('s_season')}</span>
      <input type="checkbox" role="switch" checked={st.season} onChange={e => set('season', e.currentTarget.checked)} /></label>
    {st.season && <>
      <label class="switch"><span>{t('s_sound')}</span>
        <input type="checkbox" role="switch" checked={st.sound} onChange={e => set('sound', e.currentTarget.checked)} /></label>
      <label class="switch"><span>{t('s_country')}</span>
        <select aria-label={t('s_country')} value={st.country} onChange={e => set('country', e.currentTarget.value)}>
          {['ua', 'pl', 'de', 'us', 'ca', 'gb', 'none'].map(c => <option key={c} value={c}>{t('c_' + c)}</option>)}</select></label>
      {st.country === 'none' && <label class="switch"><span>{t('s_easter')}</span>
        <select aria-label={t('s_easter')} value={st.easter || 'west'} onChange={e => set('easter', e.currentTarget.value)}>
          {['west', 'orth'].map(c => <option key={c} value={c}>{t('e_' + c)}</option>)}</select></label>}
      {st.country === 'none' && <label class="switch"><span>{t('s_south')}</span>
        <select style={{ maxWidth: 'none' }} aria-label={t('s_south')} value={st.south ? 'south' : 'north'} onChange={e => set('south', e.currentTarget.value === 'south')}>
          {['north', 'south'].map(c => <option key={c} value={c}>{t('h_' + c)}</option>)}</select></label>}
      <div class="switch"><span>{t('s_bday')}</span><span class="bd">
        <select aria-label={`${t('s_bday')}: ${t('bd_day')}`} value={dd} onChange={e => bd(mm, e.currentTarget.value)}>
          <option value="">—</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={pad(i + 1)}>{i + 1}</option>)}</select>
        <select aria-label={`${t('s_bday')}: ${t('bd_month')}`} value={mm} onChange={e => bd(e.currentTarget.value, dd)}>
          <option value="">—</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={pad(i + 1)}>{new Date(2000, i, 1).toLocaleDateString(locale(), { month: 'long' })}</option>)}</select>
      </span></div>
      <p class="note">{t('season_note')}</p>
    </>}
  </>;
}

// меню «Профілю»: [група, розділи]; sec — відкритий розділ (живе в App: туди ведуть кнопки з інших вкладок)
const MENU = [[null, ['account']], ['pm_day', ['habits', 'regular', 'norms']], ['pm_app', ['remind', 'look', 'season', 'voice']], ['pm_more', ['app', 'privacy']]];
const TITLE = { account: 'acc', habits: 'habits_list', regular: 's_regular', norms: 'norms', remind: 'rm_h', look: 's_look', season: 's_season', voice: 's_voice', app: 'app', privacy: 'privacy' };
const ICON = { account: 'set', habits: 'habit', regular: 'repeat', norms: 'norm', remind: 'bell', look: 'look', voice: 'vol', app: 'phone', privacy: 'lock' };
const SEASON_IC = { winter: 'flake', spring: 'flower', summer: 'sun', autumn: 'leaf' };   // «Сезонне оформлення» — за порою року
const WIDE = '(min-width:900px)';   // ПК: меню й розділ поруч
function useWide() {
  const [w, setW] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const m = matchMedia(WIDE), f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
}

export function Profile({ s, sync, update, onDeleted, install, notifyPerm, pushed, setRemind, allow, loud, locked, onLock, replayTour, replayNews, sec, setSec }) {
  const st = s.settings, dark = st.dark, SHORT = tl('short');
  // нагадування про воду — те саме, що дзвіночок біля «Води»; у «Нормах» розгортається під повзунком
  const [wOpen, setWOpen] = useState(false), water = { rem: st.waterRem, open: wOpen, lock: locked && onLock, set: r => { update(n => { n.settings.waterRem = r; }); if (r) loud(); } };
  // повтор знайомства й новин — лише 14 днів, далі вони не потрібні; назва розділу складається лише з того, що в ньому зараз є
  const againT = Date.now() - Date.parse(st.touredAt) < 14 * 864e5, againN = newsFresh();
  const [icon, setIcon] = useState(null);   // id звички, для якої відкрито вибір іконки
  const hIn = useRef(), rIn = useRef(), rDay = useRef();
  const setNorm = (k, v) => update(n => { n.settings.norm[k] = v; });
  const editHabit = (id, fn) => update(n => { const h = n.settings.habits.find(h => h.id === id); if (h) fn(h); });   // могли щойно видалити на іншому пристрої

  // новий свій — першим; попередня іконка теж лишається в каталозі
  const setHabitIcon = (id, e) => update(n => { const s = n.settings, own = ownIcons(s), h = s.habits.find(h => h.id === id); if (!h) return; h.e = e;
    s.icons = (own.includes(e) || HABIT_ICONS.includes(e) ? own : [e, ...own]).slice(0, OWN_MAX); });

  const addHabit = e => {
    e.preventDefault();
    const n0 = hIn.current.value.trim(); if (!n0) return;
    const id = newId(), g = iconFor(n0), ic = NEWER_ICONS.includes(g) && !canDraw('🦷') ? NEW_HABIT : g;
    update(n => { n.settings.habits.push({ id, e: ic, n: n0 }); });
    hIn.current.value = ''; bump(`.row[data-id="${id}"]`, 'in'); hIn.current.blur(); setIcon(ic === NEW_HABIT ? id : null);   // не вгадали за назвою — одразу пропонуємо каталог; клавіатура не має його затуляти
  };
  // detail < 2 (нижче) — подвійний тап не має видалити ще й наступний рядок, що став на це місце
  // видалення — з «Повернути» 5 с (відмітки звички в днях лишаються, тож повернення нічого не губить)
  const delHabit = id => {
    let u; update(n => { const l = n.settings.habits, i = l.findIndex(h => h.id === id); if (i >= 0) u = [i, l.splice(i, 1)[0]]; });
    if (!u) return;
    onDeleted(t('deleted_x', u[1].n), () => update(n => { n.settings.habits.splice(u[0], 0, u[1]); }));
  };
  const addReg = e => {
    e.preventDefault();
    const text = rIn.current.value.trim(); if (!text) return;
    update(n => { n.settings.regular.push({ id: newId(), wd: +rDay.current.value, text }); });
    rIn.current.value = ''; rIn.current.focus();
  };
  const delReg = id => {
    let u; update(n => { const l = n.settings.regular, i = l.findIndex(r => r.id === id); if (i >= 0) u = [i, l.splice(i, 1)[0]]; });
    if (!u) return;
    onDeleted(t('deleted_x', u[1].text), () => update(n => { n.settings.regular.splice(u[0], 0, u[1]); }));
  };

  // розділи: вміст кожного — одна картка; на телефоні меню → розділ, на ПК — поруч
  const VIEW = {
    account: () => <><Account sync={sync} />{sync.email && <DeleteAccount email={sync.email} />}</>,
    habits: () => <><Lock on={locked} ask={onLock}>
          {st.habits.length ? st.habits.map(h => (<Fragment key={h.id}>
            <div class="row" data-id={h.id} data-sort="habits">
              <button type="button" class="emo" aria-label={`${t('habit_emoji')}, ${h.n}: ${h.e}`} aria-expanded={icon === h.id} onClick={() => setIcon(icon === h.id ? null : h.id)}>{h.e}</button>
              <input value={h.n} maxLength={40} aria-label={t('habit_name')} onChange={e => { const v = e.currentTarget.value.trim(); if (v) editHabit(h.id, x => { x.n = v; }); else e.currentTarget.value = h.n; }} />
              {!st.quiet && <TimeField short clear value={h.at || ''} label={`${t('pl_rem')}, ${h.n}`} set={at => { update(n => setHabitAt(n, h.id, at)); if (at) allow(); }} />}
              <button class="del" onClick={e => e.detail < 2 && delHabit(h.id)} aria-label={t('del', h.n)}><Icon n="x" /></button>
            </div>
            {icon === h.id && <IconPick value={h.e} close={() => setIcon(null)} own={ownIcons(st)} used={st.habits.map(x => x.e)} del={e => update(n => { n.settings.icons = (n.settings.icons || []).filter(x => x !== e); })} set={e => { setHabitIcon(h.id, e); setIcon(null); bump(`.row[data-id="${h.id}"] .emo`); }} />}</Fragment>
          )) : <EmptyArt title={t('no_habits')} sub={t('no_habits_sub')} />}
          {st.habits.length > 0 && !st.quiet && <p class="note">{t('hb_hint')}</p>}
          {st.habits.length > 1 && <p class="note">{t('sort_hint')}</p>}
          {!st.quiet && st.habits.some(h => h.at) && <NotifyNote perm={notifyPerm} pushed={pushed} allow={allow} />}
          <form class="add" onSubmit={addHabit}>
            <input ref={hIn} placeholder={t('new_habit')} maxLength={40} aria-label={t('new_habit')} autocomplete="off" />
            <button aria-label={t('add_habit')}><Icon n="plus" /></button>
          </form></Lock>
        </>,
    regular: () => <><Lock on={locked} ask={onLock}>
          <p class="note">{t('reg_hint')}</p>
          {st.regular.map(r => (
            <div key={r.id} class="row" data-id={r.id} data-sort="regular">
              <select class="wd" value={r.wd} aria-label={`${t('s_reg_day')}, ${r.text}`} onChange={e => { const wd = +e.currentTarget.value; update(n => setReg(n, r.id, { wd }, isoDate(new Date()))); }}>{SHORT.map((d, i) => <option key={i} value={i}>{d}</option>)}</select>
              <EditText text={r.text} set={text => update(n => setReg(n, r.id, { text }, isoDate(new Date())))} />
              {!st.quiet && <TimeField short clear value={r.at || ''} label={`${t('pl_rem')}, ${r.text}`} set={at => { update(n => setRegAt(n, r.id, at, isoDate(new Date()))); if (at) allow(); }} />}
              <button class="del" onClick={e => e.detail < 2 && delReg(r.id)} aria-label={t('del', r.text)}><Icon n="x" /></button></div>
          ))}
          {st.regular.length > 1 && <p class="note">{t('sort_hint')}</p>}
          <form class="add" onSubmit={addReg}>
            <select ref={rDay} aria-label={t('s_reg_day')}>{SHORT.map((d, i) => <option key={i} value={i}>{d}</option>)}</select>
            <input ref={rIn} placeholder={t('new_reg')} maxLength={120} aria-label={t('new_reg')} autocomplete="off" />
            <button aria-label={t('add')}><Icon n="plus" /></button>
          </form></Lock>
        </>,
    norms: () => <><Lock on={locked} ask={onLock}>
          <Norm k="sleep" lb={t('n_sleep')} v={st.norm.sleep} min={5} max={10} step={0.5} unit={t('u_h')} set={setNorm}>
            <label class="switch"><span>{t('nap')}</span>
              <input type="checkbox" role="switch" checked={!!st.nap} onChange={e => { const v = e.currentTarget.checked; update(n => { n.settings.nap = v; }); }} /></label></Norm>
          <Norm k="water" lb={t('n_water')} v={st.norm.water} min={0.5} max={4} step={0.25} unit={t('u_l')} set={setNorm} extra={<WaterBell w={water} toggle={() => setWOpen(o => !o)} />}>
            {wOpen && <WaterPanel inline w={water} close={() => setWOpen(false)} />}</Norm>
          <Norm k="stress" lb={t('n_stress')} v={st.norm.stress} min={1} max={10} step={1} unit=" / 10" set={setNorm} /></Lock>
        </>,
    remind: () => <><Lock on={locked} ask={onLock}>
          <Remind st={st} update={update} email={sync.email} perm={notifyPerm} pushed={pushed} setRemind={setRemind} />
          <label class="switch sep"><span>{t('q_sw')}</span>
            <input type="checkbox" role="switch" checked={!st.quiet} onChange={e => (e.currentTarget.checked ? loud() : update(n => { n.settings.quiet = true; }))} /></label>
          <p class="note">{t('q_note')}</p>
          {!st.quiet && <NotifyNote perm={notifyPerm} pushed={pushed} allow={allow} />}
          <label class="switch sep"><span>{t('plan_on')}</span>
            <input type="checkbox" role="switch" checked={st.planRemind} onChange={e => { const v = e.currentTarget.checked; update(n => { n.settings.planRemind = v; }); }} /></label></Lock></>,
    look: () => <>
          <Look st={st} update={update} />
          <Lock on={locked} ask={onLock}>
          <div class="sub-h">{t('s_accent')} · <b>{tl('accents')[st.acc]}</b></div>
          <div class="swatches" role="group" aria-label={t('s_accent')}>
            {ACCENTS.map((a, i) => <button key={i} class={i === st.acc ? 'on' : ''} title={tl('accents')[i]} aria-label={tl('accents')[i]} aria-pressed={i === st.acc}
              style={{ background: a[dark ? 2 : 1] }} onClick={() => update(n => { n.settings.acc = i; })} />)}
          </div></Lock>
        </>,
    season: () => <Lock on={locked} ask={onLock}><Season st={st} update={update} /></Lock>,
    voice: () => <><Lock on={locked} ask={onLock}><Voice v={st.voice} update={update} /></Lock></>,
    app: () => <>
          {install.installed ? <p class="note">{t('installed')}</p>
            : install.prompt ? <button class="primary" onClick={install.run}>{t('install')}</button>
            : <p class="note">{t('install_hint')}</p>}
          <p class="note">{t('offline')}</p>
          {againT && <button class="ghost" onClick={replayTour}>{t('tour_again')}</button>}
          {againN && <button class="ghost" onClick={replayNews}>{t('news_again')}</button>}
        </>,
    privacy: () => <div class="priv"><p>{t('priv_short')}</p>{[1, 2, 5, 3, 4].map(i => <p key={i}><b>{t('pq' + i)}</b>{t('pa' + i)}</p>)}</div>,
  };
  const oo = v => t(v ? 'on_s' : 'off_s');
  // що зараз вибрано — праворуч у рядку меню
  const now = { habits: st.habits.length, regular: st.regular.length || '', season: oo(st.season), voice: st.voice.off ? oo(false) : t('v_n', st.voice.v + 1),
    remind: oo(notifyPerm === 'granted' && (st.remind || !st.quiet)), look: LANG_LB[LANGS.indexOf(st.lang)] };
  const wide = useWide(), cur = sec || (wide ? 'habits' : null), title = k => k === 'app' ? [t('app'), againT && t('app_tour'), againN && t('app_news')].filter(Boolean).join(', ') : t(TITLE[k]);
  useEffect(() => { if (cur !== 'habits') return; const tm = setTimeout(() => warmIcons(ownIcons(st)), 400); return () => clearTimeout(tm); }, [cur]);
  const h1 = useRef(); useEffect(() => { if (sec && !wide) h1.current?.focus({ preventScroll: true }); }, [sec]);
  const menu = <div class="menu">{MENU.map(([g, keys]) => <section key={g}>{g && <h3 class="grp">{t(g)}</h3>}<div class="card">
    {keys.filter(k => k !== 'account' || sync.st !== 'off').map(k => (
      <button key={k} data-k={k} class={`mi ${k === cur ? 'on' : ''}`} aria-current={k === cur} onClick={() => setSec(k)}><i><Icon n={k === 'season' ? SEASON_IC[seasonOf(isoDate(new Date()), isSouth(st))] : ICON[k]} /></i>
        <span>{title(k)}<small>{k === 'account' ? sync.email || t('acc_have') : t('pd_' + k)}</small></span><em>{now[k]}</em><Icon n="next" /></button>))}</div></section>)}</div>;
  const view = cur && <section class="card" data-sec={cur} key={cur}>{wide && <h2>{title(cur)}</h2>}{VIEW[cur]()}</section>;
  return (
    <div class="prof">
      <header class="top">{sec && !wide && <button class="icon-btn" onClick={() => setSec(null)} aria-label={t('pk_prev')}><Icon n="prev" /></button>}
        <div class="t"><h1 ref={h1} tabIndex={-1}>{sec && !wide ? title(sec) : t('tab_set')}</h1></div></header>
      {wide ? <div class="pgrid">{menu}{view}</div> : view || menu}
    </div>
  );
}
