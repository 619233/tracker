// Асистент дня (етап 6): розповідь голосом чи текстом → одразу записано в день.
// Рядок «✓ Сон: 7 год» — тап, щоб виправити; або просто сказати «насправді сон 8».
// Зміни самого трекера (цілі, звички, регулярні задачі, задачі на інші дні) — лише після «Так».
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t, tl, locale, EMO_KEYS } from './i18n.js';
import { Icon } from './icons.jsx';
import { understand, applyDay, undoDay, joinSpeech, applyOps, goalSlot, quickAnswer, rulesCover, isSkip, isCommand, isPlan, aiLeft } from './assist.js';
import { parseIso, isoDate } from './calc.js';
import { upcoming, nextYearly, findPlan } from './plans.js';
import { bell } from './Plans.jsx';
import { newId } from './store.js';
import { speak, hush } from './voice.js';
import { sb } from './sync.js';
import { MOOD, WELL, ENERGY, fmt } from './State.jsx';

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
const FIX = ['sleep', 'water', 'stress', 'energy', 'mood', 'well'];   // ці рядки можна виправити тапом
const SILENCE = 15000;   // запобіжник: стільки тиші (мс) — і мікрофон вимикається сам; звичайно його натискає людина
const NEED = ['sleep', 'water', 'stress', 'energy', 'mood', 'well', 'thought'];   // що має бути в дні — про пропущене асистент питає одним повідомленням
const WHY = { off: 'as_off', limit: 'as_limit', error: 'as_noai' };

// текст рядка «що записано» поточною мовою
function row(k, r, day, s) {
  const v = r[k];
  switch (k) {
    case 'sleep': return `${t('sleep')}: ${fmt(v)}${t('u_h')}`;
    case 'water': return `${t('water')}: ${fmt(v)}${t('u_l')}`;
    case 'stress': return `${t('stress')}: ${v} / 10`;
    case 'energy': return `${t('energy')}: ${ENERGY[5 - v]}`;
    case 'mood': return `${t('mood')}: ${MOOD[v]} ${tl('mood')[v]}`;
    case 'well': return `${t('well')}: ${WELL[v]} ${tl('well')[v]}`;
    case 'emo': return v.map(e => tl('emo')[EMO_KEYS.indexOf(e)]).join(', ');
    case 'tasks': return `${t('tasks')}: ${(day.tasks || []).filter(x => v.includes(x.id)).map(x => x.text).join(', ')}`;
    case 'habits': return `${t('habits')}: ${s.settings.habits.filter(x => v.includes(x.id)).map(x => x.e + ' ' + x.n).join(', ')}`;
    default: return `${t('thought')}: ${v}`;
  }
}

// опис зміни трекера для картки «Зробити?»
const SCOPES = ['week', 'month', 'year'];
const day_ = d => parseIso(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' });
// «пн, 27 квітня, 17:00» і « · 🔔 16:00»
const when = o => day_(o.date) + (o.at ? ', ' + o.at : ''), rings = o => (o.rem == null || o.rem === false ? '' : ' · ' + bell(o));
function opText(o, s, date) {
  const find = (l, id) => l.find(x => x.id === id) || {};
  switch (o.op) {
    case 'del_task': return t('op_task_del', find(s.days[date]?.tasks || [], o.id).text);
    case 'move_task': return t('op_move', find(s.days[date]?.tasks || [], o.id).text, day_(o.date));
    case 'habit_done': { const h = find(s.settings.habits, o.id); return t('op_habit_day', h.e + ' ' + h.n, day_(o.date)); }
    case 'set_norm': return t('op_norm', t(o.key), o.key === 'sleep' ? fmt(o.value) + t('u_h') : o.key === 'water' ? fmt(o.value) + t('u_l') : o.value + ' / 10');
    case 'add_task': return (o.done ? '✓ ' : '') + t('op_task', when(o), o.text) + rings(o);
    case 'add_yearly': { const d = nextYearly(o.md, date); return t('op_yearly', parseIso(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) + (o.at ? ', ' + o.at : ''), o.text) + rings({ ...o, date: d }); }
    case 'edit_plan': { const p = findPlan(s, o.id) || {}, x = { ...p, date: p.date || nextYearly(p.md || '01-01', date), ...o }; return t('op_plan', x.text, when(x)) + rings(x); }
    case 'del_plan': return t('op_plan_del', findPlan(s, o.id)?.text);
    case 'add_goal': return t('op_goal', tl('as_scope')[SCOPES.indexOf(o.scope)], o.text);
    case 'done_goal': { const [k, f] = goalSlot(o.scope, date); return t('op_goal_done', find(s.weeks[k]?.[f] || [], o.id).text); }
    case 'add_habit': return t('op_habit_add', o.emoji + ' ' + o.name);
    case 'del_habit': { const h = find(s.settings.habits, o.id); return t('op_habit_del', h.e + ' ' + h.n); }
    case 'add_regular': return t('op_reg_add', tl('days')[o.wd], o.text);
    default: return t('op_reg_del', find(s.settings.regular, o.id).text);
  }
}

export function Assist({ s, date, day, editDay, update, canReport, allow, onClose }) {
  const [msgs, setMsgs] = useState(() => [{ bot: t('as_hello') }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState(false);
  const inp = useRef(), chat = useRef(), sr = useRef(), told = useRef(false), saved = useRef(0), done = useRef(true);
  const asking = useRef([]), skipped = useRef(false);   // чого бракує в дні (про це щойно спитали); «пропусти» — більше не питаємо
  const [left, setLeft] = useState(() => aiLeft(isoDate(new Date())));
  const say = m => setMsgs(l => [...l, m]);

  const voice = s.settings.voice, mute = voice.off;   // голос і швидкість вибирають у «Профілі»
  const bot = (txt, ...clips) => { say({ bot: txt }); speak(clips, voice); };   // clips — озвучені фрази з voice.js

  useEffect(() => { speak(['hello'], voice); if (matchMedia('(pointer: fine)').matches) inp.current?.focus(); return () => { done.current = true; hush(); sr.current?.abort(); }; }, []);
  useEffect(() => { chat.current.scrollTop = chat.current.scrollHeight; }, [msgs, busy]);
  // поле росте разом із текстом: сказане голосом видно все, щоб перевірити перед надсиланням
  useLayoutEffect(() => { const el = inp.current; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; if (rec) el.scrollTop = el.scrollHeight; }, [text, rec]);
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  // наступне питання про те, чого бракує в дні (або null — усе є)
  // чого ще бракує в дні — список полів (порожній — усе є або людина сказала «пропусти»)
  const missing = d => (skipped.current ? [] : NEED.filter(k => d[k] == null || d[k] === ''));
  // одне питання про все пропущене + приклад відповіді одним повідомленням (одна відповідь — один запит до ШІ)
  const askAll = l => t('as_missing', l.map(k => t(k).toLocaleLowerCase(locale())).join(', '), l.map(k => tl('as_ex')[NEED.indexOf(k)]).join(', '));
  const last = useRef({ txt: '', at: 0 });
  const send = async raw => {
    const txt = raw.trim(); if (!txt || busy) return;
    cut.current();
    // той самий текст удруге за 20 с — це повтор (голос на Android, подвійний тап), не нове прохання
    if (txt === last.current.txt && Date.now() - last.current.at < 20000) return setText('');
    last.current = { txt, at: Date.now() };
    setText(''); say({ me: txt });
    // «пропусти» — не питаємо більше про це поле, переходимо до наступного
    if (asking.current.length && isSkip(txt)) { skipped.current = true; asking.current = []; return bot(t('as_skip'), 'skip'); }
    setBusy(true);
    const goals = Object.fromEntries(SCOPES.map(sc => { const [k, f] = goalSlot(sc, date); return [sc, (s.weeks[k]?.[f] || []).map(g => ({ id: g.id, text: g.text }))]; }));
    const ctx = { date, tasks: (day.tasks || []).map(x => ({ id: x.id, text: x.text })), habits: s.settings.habits.map(x => ({ id: x.id, n: x.n })),
      goals, regular: s.settings.regular.map(x => ({ id: x.id, wd: x.wd, text: x.text })),
      now: `${isoDate(new Date())}T${new Date().toTimeString().slice(0, 5)}`, plans: upcoming(s, isoDate(new Date())).slice(0, 50).map(({ rem, ...x }) => x) };
    // інакше ШІ (для одного поля й короткої відповіді — з назвою поля: «Енергія: так собі»)
    // бракує одного поля і відповідь коротка («сім», «так собі») — розбираємо самі, без ШІ
    const q = asking.current.length === 1 ? asking.current[0] : null;
    const quick = q ? quickAnswer(q, txt, ctx) : asking.current.length ? rulesCover(asking.current, txt, ctx) : null;
    const { r, why } = quick ? { r: quick, why: null }
      : await understand(q && q !== 'thought' && !isCommand(txt) && txt.split(/\s+/).length <= 6 ? `${t(q)}: ${txt}` : txt, s.settings.lang, ctx);
    setBusy(false); setLeft(aiLeft(isoDate(new Date())));
    if (why && !told.current) { told.current = true; say({ bot: t(WHY[why]) }); }   // чому без ШІ — один раз
    if (why && isPlan(txt)) return bot(t('as_byhand'));
    // запамʼятовуємо, як було, — для кнопки «Скасувати»
    let got = [], prev = {}, ask = [];
    editDay(date, d => {
      for (const k of [...NEED, 'emo', 'tasks', 'habits']) prev[k] = structuredClone(d[k]);
      got = applyDay(d, r); ask = missing(d);
    });
    // далі питаємо про те, чого ще бракує, — по одному полю
    const had = asking.current.length; if (r.ops.length && !got.length && !had) ask = [];   // лише план чи зміна трекера — не час розпитувати про день
    asking.current = ask;
    const more = ask.length ? ' ' + askAll(ask) : had ? ' ' + t('as_all') : '', then = ask.length ? ['missing', ...ask, 'tell'] : had ? ['all'] : [];
    const rows = got.map(k => ({ k, t: row(k, r, day, s) })), lines = r.ops.map(o => opText(o, s, date));
    // «Не так зрозуміла» під відповіддю; без входу в акаунт надіслати нікому
    const report = () => canReport && say({ fb: 'idle', said: txt, got: [...rows.map(x => x.t), ...lines].join('; ') || '—' });
    if (!got.length && !r.ops.length) { bot(t('as_none') + more, 'none', ...then); return report(); }
    if (got.length) say({ rows, r, prev, keys: got, st: 'on' });
    if (r.ops.length) { say({ ops: r.ops, lines, st: 'ask' });   // тексти — одразу: після «Так» прибраної звички в трекері вже нема
       bot(t('as_confirm') + more, ...then, 'confirm'); }
    else { const k = saved.current++ ? 'ok' : 'saved'; bot(t('as_' + k) + more, k, ...then); }   // довга підказка про виправлення — лише вперше
    report();
  };
  // «Скасувати»: повертаємо поля дня, як були до цієї відповіді
  const revert = i => {
    const m = msgs[i]; if (m.st !== 'on') return;
    editDay(date, d => undoDay(d, m.r, m.prev, m.keys));
    setMsgs(l => l.map((x, j) => (j === i ? { ...x, st: 'off' } : x)));
    asking.current = []; bot(t('as_undone'), 'undone');
  };
  // «Не так зрозуміла»: показуємо, що саме піде, і надсилаємо лише після згоди
  const setFb = (i, fb) => setMsgs(l => l.map((x, j) => (j === i ? { ...x, fb } : x)));
  const sendFb = async i => {
    const m = msgs[i]; setFb(i, 'wait');
    const { error } = await sb.rpc('feedback_add', { p_said: m.said, p_got: m.got, p_lang: s.settings.lang });
    if (error) console.warn('feedback', error);
    setFb(i, error ? 'err' : 'sent');
  };
  const lastFb = msgs.findLastIndex(m => m.fb);   // кнопка — лише під останньою відповіддю
  // «Так» / «Ні» на картці змін: картка лишається в чаті з позначкою, кнопки зникають
  const decide = (i, yes) => {
    const m = msgs[i]; if (m.st !== 'ask') return;
    setMsgs(l => l.map((x, j) => (j === i ? { ...x, st: yes ? 'yes' : 'no' } : x)));
    if (yes) { update(n => applyOps(n, m.ops, date, newId)); if (m.ops.some(o => Number.isInteger(o.rem))) allow(); }
    bot(t(yes ? 'as_ops_done' : 'as_ops_no'), yes ? 'done' : 'no');
  };

  // Голос мовою інтерфейсу: слухаємо, доки людина сама не натисне мікрофон ще раз (текст видно в полі).
  // Chrome (особливо на Android) сам вимикає мікрофон на паузі — тоді одразу вмикаємо знову й дописуємо далі.
  // Сказане лишається в полі: людина перевіряє, виправляє й надсилає стрілкою.
  // Запобіжник: SILENCE мс тиші — вважаємо, що договорив. Після тапу на рядок текст дописується до «Сон: ».
  const cut = useRef(() => {});   // надіслали або почали правити, не вимкнувши мікрофон, — далі не слухаємо
  const listen = () => {
    if (rec) { done.current = true; return sr.current?.stop(); }
    hush();
    done.current = false;
    let pre = text ? text + ' ' : '', heard = '', any = false, quiet, over = false;   // over — запис закінчено: пізні шматки ігноруємо
    const wait = () => { clearTimeout(quiet); quiet = setTimeout(() => { done.current = true; sr.current?.stop(); }, SILENCE); };
    cut.current = () => { if (over) return; over = done.current = true; clearTimeout(quiet); setRec(false); sr.current?.abort(); };
    const start = () => {
      const r = sr.current = new SR(); r.lang = locale(); r.continuous = true; r.interimResults = true;
      r.onresult = e => { if (over || r.ended) return; heard = joinSpeech(e.results); any = true; setText(pre + heard); wait(); };   // Android шле шматки й після зупинки
      r.onerror = e => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;   // пауза — не помилка, слухаємо далі
        done.current = true; if (e.error === 'not-allowed' || e.error === 'service-not-allowed') say({ bot: t('as_mic_denied') });
      };
      r.onend = () => {
        if (over || r.ended) return; r.ended = true;   // одна сесія — один кінець (захист від подвійного надсилання)
        if (heard) { pre += heard + ' '; heard = ''; }
        if (!done.current) return start();
        clearTimeout(quiet); setRec(false); over = true;
        if (any) setText(pre.trim()); else say({ bot: t('as_nospeech') });
      };
      r.start();
    };
    setRec(true); start(); wait();
  };
  const fix = k => { setText(t(k) + ': '); inp.current.focus(); };

  return (
    <div class="sheet-bg" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={t('mic')}>
        <header><Icon n="mic" /> {t('mic')}<span class="sp" />
          {left != null && <small class="left" title={t('as_left_t')}>{t('as_left', left)}</small>}
          <button class={mute ? 'off' : ''} aria-pressed={mute} aria-label={t(mute ? 'as_unmute' : 'as_mute')} title={t(mute ? 'as_unmute' : 'as_mute')}
            onClick={() => { update(n => { n.settings.voice.off = !mute; }); hush(); }}><Icon n={mute ? 'mute' : 'vol'} /></button>
          <button aria-label={t('as_close')} title={t('as_close')} onClick={onClose}><Icon n="x" /></button>
        </header>
        <div class="chat" ref={chat} aria-live="polite">
          {msgs.map((m, i) => m.rows ? <div key={i} class={`rows ${m.st}`}>{m.rows.map(x => FIX.includes(x.k) && m.st === 'on'
            ? <button key={x.k} class="msg saved" aria-label={t('as_fix', x.t)} title={t('as_fix', x.t)} onClick={() => fix(x.k)}>✓ {x.t} <Icon n="pen" /></button>
            : <div key={x.k} class="msg saved">✓ {x.t}</div>)}
            {m.st === 'on' && <button class="undo" onClick={() => revert(i)}><Icon n="undo" /> {t('as_undo')}</button>}</div>
            : m.ops ? <div key={i} class={`msg ops ${m.st}`}>
                <ul>{m.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
                {m.st === 'ask' ? <div class="acts"><button class="yes" onClick={() => decide(i, true)}>{t('as_yes')}</button>
                  <button onClick={() => decide(i, false)}>{t('as_no')}</button></div>
                  : <small>{t(m.st === 'yes' ? 'as_ops_done' : 'as_ops_no')}</small>}</div>
            : m.fb === 'idle' ? i === lastFb && <button key={i} class="fbk" onClick={() => setFb(i, 'ask')}>{t('fb')}</button>
            : m.fb ? <div key={i} class="msg ops fb">
                {m.fb === 'sent' ? <small>{t('fb_sent')}</small> : <>
                  <p>{t('fb_q')}</p>
                  <ul><li>{t('fb_said', m.said)}</li><li>{t('fb_got', m.got)}</li></ul>
                  {m.fb === 'err' && <p role="alert">{t('fb_err')}</p>}
                  <div class="acts"><button class="yes" disabled={m.fb === 'wait'} onClick={() => sendFb(i)}>{t('fb_send')}</button>
                    <button disabled={m.fb === 'wait'} onClick={() => setFb(i, 'idle')}>{t('fb_no')}</button></div></>}</div>
            : <div key={i} class={`msg ${m.bot ? 'bot' : 'me'}`}>{m.bot || m.me}</div>)}
          {busy && <div class="msg bot dots" aria-label={t('as_thinking')}><i /><i /><i /></div>}
        </div>
        <form class="say" onSubmit={e => { e.preventDefault(); send(text); }}>
          <button type="button" class={`micb ${rec ? 'rec' : ''}`} disabled={!SR} aria-pressed={rec}
            aria-label={SR ? t('as_voice') : t('as_novoice')} title={SR ? t('as_voice') : t('as_novoice')} onClick={listen}><Icon n="mic" /></button>
          <textarea ref={inp} rows="1" enterkeyhint="send" value={text} onInput={e => { cut.current(); setText(e.currentTarget.value); }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(text); } }} placeholder={rec ? t('as_listen') : t('as_ph')} autocomplete="off" aria-label={t('as_ph')} />
          <button class="send" aria-label={t('as_send')} title={t('as_send')} disabled={busy}><Icon n="send" /></button>
        </form>
        <small class="priv">🔒 {t('as_priv')}</small>
      </div>
    </div>
  );
}
