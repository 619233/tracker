// Асистент дня (етап 6): розповідь голосом чи текстом → одразу записано в день.
// Рядок «✓ Сон: 7 год» — тап, щоб виправити; або просто сказати «насправді сон 8».
// Зміни самого трекера (цілі, звички, регулярні задачі, задачі на інші дні) — лише після «Так».
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t, tl, tIn, tlIn, locale, EMO_KEYS, factText, listOf } from './i18n.js';
import { Icon } from './icons.jsx';
import { understand, applyDay, undoDay, joinSpeech, applyOps, opWhen, setWhen, remindable, setRemind, goalSlot, quickAnswer, rulesCover, isSkip, isCommand, isPlan, aiLeft, takeWins, talk, isFact, hardText, askedThought, noList, isRow, noOldRow, freshThought, keepWater } from './assist.js';
import { noGuess, ownWords } from './gender.js';
import { TALK, talkState, saveTalk, hardDay, dayInfo, recent, openYesterday, pastWins, askNow, milestones, isBye, isYes, fitReply, fitNothing, isNothing, didToday, sameLang, noInvent, speaks, warmUp, gentle, dayNow, dayWins, praised, askLess, wantOf, isLong, FOCUS, fitWant, noFluff, noCount, noOrphan, ownTip, noRetell, noWish, phoneNight, screenPain, hasTip } from './talk.js';
import { parseIso, isoDate, addDays } from './calc.js';
import { upcoming, nextYearly, findPlan, fireAt } from './plans.js';
import { bell } from './Plans.jsx';
import { DateField, TimeField } from './Picker.jsx';
import { newId } from './store.js';
import { speak, hush } from './voice.js';
import { sb } from './sync.js';
import { micTone } from './decor.js';
import { MOOD, WELL, ENERGY, fmt } from './State.jsx';

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
const FIX = ['sleep', 'water', 'stress', 'energy', 'mood', 'well'];   // ці рядки можна виправити тапом
const HOLD = 8000;   // стільки тиші після слів телефон ще слухає далі (щоб подумати й договорити)
const SILENCE = 15000;   // запобіжник: стільки тиші (мс) — і мікрофон вимикається сам; звичайно його натискає людина
const NEED = ['sleep', 'water', 'stress', 'energy', 'mood', 'well', 'thought'];   // що має бути в дні — про пропущене асистент питає одним повідомленням
const WHY = { off: 'as_off', limit: 'as_limit', error: 'as_noai' };

// текст рядка «що записано» поточною мовою
function row(k, r, day, s) {
  const v = r[k];
  switch (k) {
    case 'sleep': return `${t('sleep')}: ${fmt(v)}${t('u_h')}`;
    case 'nap': return `${t('nap')}: ${fmt(v)}${t('u_h')}`;
    case 'water': return `${t('water')}: ${fmt(v)}${t('u_l')}`;
    case 'stress': return `${t('stress')}: ${v} / 10`;
    case 'energy': return `${t('energy')}: ${ENERGY[5 - v]}`;
    case 'mood': return `${t('mood')}: ${MOOD[v]} ${tl('mood')[v]}`;
    case 'well': return `${t('well')}: ${WELL[v]} ${tl('well')[v]}`;
    case 'emo': return v.map(e => tl('emo')[EMO_KEYS.indexOf(e)]).join(', ');
    case 'tasks': return `${t('tasks')}: ${(day.tasks || []).filter(x => v.includes(x.id)).map(x => x.text).join(', ')}`;
    case 'habits': return `${t('habits')}: ${s.settings.habits.filter(x => v.includes(x.id)).map(x => x.e + ' ' + x.n).join(', ')}`;
    case 'wins': return `${t('as_wins')}: ${v.map(x => x.text).join(', ')}`;
    case 'ydone': return `${t('as_ydone')}: ${(s.days[r.yday]?.tasks || []).filter(x => v.includes(x.id)).map(x => x.text).join(', ')}`;
    default: return `${t('thought')}: ${v}`;
  }
}

// порада після сварки має бути про розмову чи людину, а не про звички
const ABOUT_ROW = /скаж|сказ|говор|розмов|напиш|вибач|извин|емоці|эмоци|остин|охол|остын|tell|talk|say|write|calm|parl|dil|di’|scriv|calma/iu;

// опис зміни трекера для картки «Зробити?»
const SCOPES = ['week', 'month', 'year'];
const day_ = d => parseIso(d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' });
// «пн, 27 квітня, 17:00» і « · 🔔 16:00»
const when = o => day_(o.date) + (o.at ? ', ' + o.at : ''), rings = (o, off) => (off || o.rem == null || o.rem === false ? '' : ' · ' + bell(o));
function opText(o, s, date) {
  const find = (l, id) => l.find(x => x.id === id) || {};
  switch (o.op) {
    case 'del_task': return t('op_task_del', find(s.days[date]?.tasks || [], o.id).text);
    case 'move_task': return t('op_move', find(s.days[date]?.tasks || [], o.id).text, day_(o.date));
    case 'habit_done': { const h = find(s.settings.habits, o.id); return t('op_habit_day', h.e + ' ' + h.n, day_(o.date)); }
    case 'set_norm': return t('op_norm', t(o.key), o.key === 'sleep' ? fmt(o.value) + t('u_h') : o.key === 'water' ? fmt(o.value) + t('u_l') : o.value + ' / 10');
    case 'add_task': return (o.done ? '✓ ' : '') + t('op_task', when(o), o.text) + rings(o, s.settings.quiet);
    case 'add_yearly': { const d = nextYearly(o.md, date); return t('op_yearly', parseIso(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) + (o.at ? ', ' + o.at : ''), o.text) + rings({ ...o, date: d }, s.settings.quiet); }
    case 'edit_plan': { const p = findPlan(s, o.id) || {}, x = { ...p, date: p.date || nextYearly(p.md || '01-01', date), ...o }; return t('op_plan', x.text, when(x)) + rings(x, s.settings.quiet); }
    case 'del_plan': return t('op_plan_del', findPlan(s, o.id)?.text);
    case 'add_goal': return t('op_goal', tl('as_scope')[SCOPES.indexOf(o.scope)], o.text) + (o.date ? ` · ${when(o)}` + rings(o) : '');
    case 'remind_goal': { const [k, f] = goalSlot(o.scope, date); return t('op_goal_rem', find(s.weeks[k]?.[f] || [], o.id).text, when(o)) + rings(o); }
    case 'done_goal': { const [k, f] = goalSlot(o.scope, date); return t('op_goal_done', find(s.weeks[k]?.[f] || [], o.id).text); }
    case 'add_habit': return t('op_habit_add', o.emoji + ' ' + o.name) + (o.at ? ' · 🔔 ' + o.at : '');
    case 'habit_time': { const h = find(s.settings.habits, o.id); return t(o.at ? 'op_habit_at' : 'op_habit_off', h.e + ' ' + h.n, o.at); }
    case 'del_habit': { const h = find(s.settings.habits, o.id); return t('op_habit_del', h.e + ' ' + h.n); }
    case 'add_regular': return t('op_reg_add', tl('days')[o.wd], o.text) + (o.at ? ' · 🔔 ' + o.at : '');
    case 'regular_time': { const r = find(s.settings.regular, o.id), x = `${tl('days')[r.wd]}, ${r.text}`; return o.at ? t('op_reg_at', x, o.at) : t('op_habit_off', x); }
    case 'reminders': return t(o.on ? 'op_rem_on' : 'op_rem_off');
    case 'evening': return o.on ? t('op_eve_on') + ' · 🔔 ' + (o.at || s.settings.remindAt) : t('op_eve_off');
    case 'rename_habit': { const h = find(s.settings.habits, o.id); return t('op_habit_ren', h.n, o.name); }
    case 'del_goal': { const [k, f] = goalSlot(o.scope, date); return t('op_goal_del', find(s.weeks[k]?.[f] || [], o.id).text); }
    default: return t('op_reg_del', find(s.settings.regular, o.id).text);
  }
}

// картка «Зробити?»: у кожній зміні з датою чи часом вони — кнопки, тож помилку видно й можна виправити до «Так»
const opName = (o, s, date) => (o.op === 'add_task' ? o.text : o.op === 'add_yearly' ? `🎉 ${o.text} · ${t('pl_yearly').toLocaleLowerCase(locale())}`
  : o.op === 'edit_plan' ? `${t('pl_edit', o.text || findPlan(s, o.id)?.text)}` : o.op === 'evening' ? t('op_eve_on') : o.op === 'add_regular' ? `🔁 ${o.text} · ${t('weekly')}` : o.op === 'add_goal' ? t('op_goal', tl('as_scope')[SCOPES.indexOf(o.scope)], o.text)
  : o.op === 'remind_goal' ? '🎯 ' + (s.weeks[goalSlot(o.scope, date)[0]]?.[goalSlot(o.scope, date)[1]]?.find(x => x.id === o.id)?.text || '')
  : o.op === 'move_task' ? s.days[date]?.tasks?.find(x => x.id === o.id)?.text || '' : o.op === 'habit_time' ? (h => `${h?.e} ${h?.n}`)(s.settings.habits.find(x => x.id === o.id))
  : o.op === 'regular_time' ? (r => `${tl('days')[r?.wd]}, ${r?.text}`)(s.settings.regular.find(x => x.id === o.id)) : opText({ ...o, at: null }, s, date));
function OpRow({ o, s, date, set }) {
  const w = opWhen(o, s, date), today = isoDate(new Date()); if (!w) return <div class="ar-r"><span>{opText(o, s, date)}</span></div>;
  const name = opName(o, s, date), rem = o.rem ?? (o.op === 'edit_plan' ? findPlan(s, o.id)?.rem : null), early = rem > 0 && !s.settings.quiet;   // early — нагадаємо раніше, ніж сама подія
  return <div class="ar-r"><span>{name}{early && <small> · {bell({ ...w, rem })}</small>}</span><span class="ar-t">
    {w.date && <DateField value={w.date} min={w.yearly || w.date < today ? '' : today} yearly={w.yearly} label={`${t('pl_date')}, ${name}`} set={d => set({ date: d })} />}
    {w.wd != null && <select class="pk" value={w.wd} aria-label={`${t('s_reg_day')}, ${name}`} onChange={e => set({ wd: +e.currentTarget.value })}>{tl('days').map((d, i) => <option key={i} value={i}>{d}</option>)}</select>}
    {w.at != null && <TimeField value={w.at} clear={w.clear} label={`${t('pl_time')}, ${name}`} set={at => set({ at })} />}</span></div>;
}

// «Про що нагадати й коли?» — рядок на кожну щойно записану задачу чи ціль; порожній час — без нагадування
function AskRemind({ m, onDone }) {
  const [l, setL] = useState(m.remind), [err, setErr] = useState(''), today = isoDate(new Date());
  const set = (i, p) => { setErr(''); setL(x => x.map((y, j) => (j === i ? { ...y, ...p } : y))); };
  if (m.st !== 'ask') return <div class={`msg ops ${m.st}`}><ul>{m.lines.map((x, i) => <li key={i}>{x}</li>)}</ul>{m.st !== 'off' && <small>{t(m.st === 'yes' ? 'ar_done' : 'ar_kept')}</small>}</div>;
  const save = () => {
    const ch = l.filter((x, i) => x.at !== m.remind[i].at || (x.goal && x.at && x.date !== m.remind[i].date));
    if (!ch.length) return l.some(x => x.at) ? onDone('yes', [], l) : setErr('ar_empty');
    if (ch.some(x => x.at && x.date && (!x.date || fireAt(x.date, x.at, 0) <= new Date()))) return setErr('ar_past');
    onDone('yes', ch, l);
  };
  return <div class="msg ops ar">
    {l.map((x, i) => <div key={x.id} class="ar-r"><span>{x.goal && '🎯 '}{x.text}{x.date && !x.goal && x.date !== today && <small> · {day_(x.date)}</small>}</span>
      <span class="ar-t">{x.goal && <DateField value={x.date} min={today} label={`${t('pl_date')}, ${x.text}`} set={date => set(i, { date })} />}
        <TimeField value={x.at} clear label={`${t('pl_rem')}, ${x.text}`} set={at => set(i, { at })} /></span></div>)}
    {err && <p role="alert">{t(err)}</p>}
    <div class="acts"><button class="yes" onClick={save}>{t('ar_yes')}</button><button onClick={() => onDone('no', [], l)}>{t('ar_no')}</button></div>
    <button class="fbk ar-off" onClick={() => onDone('off', [], l)}>{t('ar_off')}</button>
  </div>;
}

export function Assist({ s, date, day, editDay, update, canReport, allow, onClose }) {
  const [msgs, setMsgs] = useState(() => [{ bot: t('as_hello') }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [go, setGo] = useState(false);   // надіслати сказане голосом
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
  // спершу стан (сон, стрес, самопочуття…), воду — окремим питанням уже після: у розповіді про день вона заважає
  const missing = d => { if (skipped.current) return []; const l = NEED.filter(k => d[k] == null || d[k] === ''), st = l.filter(k => k !== 'water'); return st.length ? st : l; };
  // одне питання про все пропущене + приклад відповіді одним повідомленням (одна відповідь — один запит до ШІ)
  const askAll = l => t('as_missing', l.map(k => t(k).toLocaleLowerCase(locale())).join(', '), l.map(k => tl('as_ex')[NEED.indexOf(k)]).join(', '));
  // плани попереду й невиконані задачі цього дня: «про звіт нагадай о 15» — це зміна наявного, а не нова задача
  const openPlans = () => { const l = upcoming(s, isoDate(new Date())).map(({ rem, ...x }) => x);
    return [...(day.tasks || []).filter(x => !x.done && !l.some(y => y.id === x.id)).map(x => ({ id: x.id, date, text: x.text })), ...l].slice(0, 50); };
  const yday = addDays(date, -1);
  // розмова: on — асистент відповів по-людськи, тож наступна репліка — це відповідь йому; ask — яке питання він поставив; asked — чи було питання в його останній відповіді; hist — репліки
  const chatting = useRef({ on: false, ask: null, asked: false, hist: [] });
  const heard = x => { chatting.current.hist = [...chatting.current.hist, x].slice(-8); };
  // що дати ШІ для відповіді, крім самої розповіді
  const about = ask => { const x = { noask: chatting.current.asked && !ask, today: dayNow(s, date), yesterday: openYesterday(s, date), wins: talkState(date).win ? [] : pastWins(s, date), ask, hard: hardDay(day) }; chatting.current.know = JSON.stringify([x, recent(s, date)]); return x; };   // know — що з цього ШІ міг узяти, не вигадавши
  // асистент відповів: запамʼятовуємо поставлене питання (раз на день), щоб зрозуміти «так» і не питати знову
  const replied = (reply, ask, hard) => {
    const st = talkState(date), asked = ask && !hard && reply.includes('?') ? ask : null;
    if (asked) st.asked.push(asked); if (hard) st.win = true;
    saveTalk(st); heard({ you: reply }); Object.assign(chatting.current, { on: true, ask: asked, asked: reply.includes('?') });
  };
  // репліка розмови. true — усе; false — у ній є що записати, тож розбираємо звичайним способом
  // want — «порада» чи «підсумок»: по суті, без питань; ліміт реплік їх не обриває
  const chat_ = async (txt, want) => {
    if (want === 'summary') {   // підсумок складаємо самі з даних дня: ШІ плутав рід, додавав поради й перелічував незроблене
      const l = lang_(txt), num = v => v.toLocaleString(l, { maximumFractionDigits: 2 }), low1 = x => x[0].toLowerCase() + x.slice(1), th = msgs.findLast(m => m.th && m.st === 'ask')?.th || day.thought;
      const got = [...['sleep', 'water'].filter(k => day[k]).map(k => her(txt, 'as_sm_' + k, num(day[k]))), ...(s.settings.habits.some(h => day.habits?.[h.id]) ? [didHabits(txt)] : [])], did = (day.tasks || []).filter(x => x.done).map(x => low1(x.text));
      const end = day.mood >= 3 || hardDay(day) && !(day.stress >= 7) ? 'as_sm_bad' : day.stress >= 7 ? 'as_sm_stress' : day.mood <= 1 ? 'as_sm_good' : day.mood === 2 ? 'as_sm_ok' : null;
      const parts_ = [got.length && her(txt, 'as_sm_got', listOf(l, got)), did.length && her(txt, 'as_sum_done', listOf(l, did)), th && (isRow(th) ? her(txt, 'as_sm_row') : her(txt, 'as_sm_th', th.replace(/\n/g, '. ').replace(/\.$/, ''))), end && her(txt, end)].filter(Boolean);
      const reply = parts_.join(' ') || her(txt, 'as_sum_no');
      say({ bot: reply }); heard({ me: txt }); heard({ you: reply }); Object.assign(chatting.current, { on: true, ask: null, asked: false }); return true;
    }
    const c = chatting.current, st = talkState(date), end = !want && st.n + 1 >= TALK, open = openYesterday(s, date), was = c.ask;
    const { r, why } = await talk({ text: txt, lang: s.settings.lang, date, history: c.hist, recent: recent(s, date), last: end, ...about(want ? null : was), want }, open);
    setLeft(aiLeft(isoDate(new Date())));
    if (why) { say({ bot: t('as_talk_err') }); return true; }
    if (!want) saveTalk({ ...talkState(date), n: st.n + 1 });
    if (want) {
      const row_ = isRow(mine(txt)), a = noCount(fitWant(noList(noGuess(sameLang(r?.reply, txt, spoke(txt)), mine(txt)))));
      const reply = a && (!row_ || ABOUT_ROW.test(a)) ? a : her(txt, ...ownTip(s, day, row_));
      say({ bot: reply });
      heard({ me: txt }); heard({ you: reply }); Object.assign(c, { on: true, ask: null, asked: false }); return true;
    }
    if (r.log) return false;
    c.ask = null; heard({ me: txt });
    if (was === 'yesterday' && isYes(txt) && !r.ydone.length && open[0]) r.ydone = [open[0].id];   // «так» — про ту задачу, про яку спитали
    if (was === 'joy' && !r.thought && !r.bye && txt.includes(' ')) r.thought = txt.slice(0, 500);
    const text = ((kind(r.reply, txt, r.need === 'support' || hardDay(day) || hardText(txt), r.need, c.hist.filter(x => x.me).at(-2)?.me) || (r.bye ? pickBye(txt) : end ? '' : her(txt, 'as_tell'))) + (end && !r.bye ? ' ' + her(txt, 'as_tmrw') : '')).trim();
    const keep = was === 'joy' || askedThought(txt);   // «що порадувало?» ми питали самі, тож відповідь — одразу в думку дня
    record({ emo: [], tasks: [], habits: [], ops: [], ...(keep && r.thought && { thought: r.thought }), ...(r.ydone.length && { ydone: r.ydone }) }, text);
    if (!keep) offer(r.thought);
    heard({ you: text }); c.asked = text.includes('?'); if (end || r.bye) c.on = false;
    return true;
  };
  // «нічого не зробила» — нагадати, що сьогодні все ж було
  // рід — лише той, який видно з її слів у цій розмові
  const mine = txt => [...chatting.current.hist.map(x => x.me).filter(Boolean), txt].join('. ');
  // мова — нинішньої репліки; уся розмова вирішує лише тоді, коли з репліки її не видно («так»): інакше після англійської репліки на російську відповідали англійською
  const spoke = txt => speaks(txt, speaks(mine(txt), s.settings.lang));
  const her = (txt, k, ...a) => tIn(spoke(txt), k, ...a);   // запасні тексти — її мовою, навіть якщо застосунок іншою
  const any = (txt, k) => { const l = tlIn(spoke(txt), k); return l[Math.floor(Math.random() * l.length)]; };
  // sad — важкий день або названа важка емоція: тоді тепле речення співчутливе
  const kind = (reply, txt, sad, need, prev) => askLess(warmUp(noOrphan(gentle(noList(noFluff(fitNothing(noWish(noRetell(noGuess(noInvent(noOldRow(sameLang(reply, txt, spoke(txt)), txt, prev), mine(txt) + JSON.stringify(chatting.current.hist) + chatting.current.know), mine(txt)), txt)), txt, didToday(dayInfo(s, date)), (l, alone) => (alone ? (l ? `${her(txt, 'as_did', l)} ${her(txt, 'as_feel')}` : her(txt, 'as_quiet')) : her(txt, 'as_did', l))), need, sad)), txt, sad, her(txt, 'as_open'), need), reply), reply, any(txt, sad ? 'as_heavy' : 'as_warm')), chatting.current.asked);
  const lang_ = spoke, didHabits = txt => factText(lang_(txt), { k: 'habits', n: s.settings.habits.filter(h => day.habits?.[h.id]).length, of: s.settings.habits.length });
  const praise = (txt, l, sad) => (l.length ? her(txt, sad ? 'as_praise_sad' : 'as_praise', listOf(lang_(txt), l.map(x => factText(lang_(txt), x)))) : '');
  const pickBye = txt => any(txt, 'as_bye');
  // думка дня — особисте: спершу пропонуємо. Без відповіді на попередню пропозицію — додаємо до неї, щоб картка була одна
  // уже записане в день чи вже запропоноване вдруге не додаємо
  const offer = th => th && setMsgs(l => { const old = l.find(m => m.th && m.st === 'ask'), x = freshThought([old?.th, th].filter(Boolean).join('\n'), day.thought), rest = l.filter(m => m !== old); return x ? [...rest, { th: x, st: 'ask' }] : rest; });
  const keepTh = (i, yes) => {
    const m = msgs[i]; if (m?.st !== 'ask') return;
    if (!yes) return setMsgs(l => l.map(x => (x === m ? { ...x, st: 'no' } : x)));
    setMsgs(l => l.filter(x => x !== m)); record({ emo: [], tasks: [], habits: [], ops: [], thought: m.th }, null);
  };
  // записує розібране в день і показує однією карткою з відповіддю; повертає, що вийшло
  const record = (r, answer) => {
    let got = [], prev = {}, miss = [], hard = false, ms = [], wins = []; const st = talkState(date);
    takeWins(r, date, newId);
    editDay(date, d => {
      for (const k of [...NEED, 'nap', 'emo', 'tasks', 'habits']) prev[k] = structuredClone(d[k]);
      got = applyDay(d, r); miss = missing(d); hard = hardDay(d); wins = dayWins(s, d, got);
      ms = milestones({ ...s, days: { ...s.days, [date]: d } }, date).filter(x => !st.ms.includes(x.id));
    });
    if (r.ydone) { r.yday = yday; got.push('ydone'); update(n => { n.days[yday]?.tasks?.forEach(x => { if (r.ydone.includes(x.id)) x.done = true; }); }); }
    const rows = got.map(k => ({ k, t: row(k, r, day, s) })), reply = typeof answer === 'function' ? answer({ got, hard, wins }) : answer;
    if (!got.length) ms = [];
    if (ms.length) saveTalk({ ...st, ms: [...st.ms, ...ms.map(x => x.id)] });
    if (rows.length) say({ rows, r, prev, keys: got, st: 'on', reply, ms: ms.map(x => t(x.k, x.name ?? t('water'), x.n)) });
    else if (reply) say({ bot: reply });
    return { got, rows, miss, hard, reply };
  };
  const last = useRef({ txt: '', at: 0 });
  const send = async raw => {
    const txt = raw.trim(); if (!txt || busy) return;
    cut.current();
    // той самий текст удруге за 20 с — це повтор (голос на Android, подвійний тап), не нове прохання
    if (txt === last.current.txt && Date.now() - last.current.at < 20000) return setText('');
    last.current = { txt, at: Date.now() };
    setText(''); say({ me: txt });
    // «дякую», «на добраніч» — розмову закінчує людина: одне тепле речення без питань і без ШІ
    if (isBye(txt)) { Object.assign(chatting.current, { on: false, ask: null }); asking.current = []; return say({ bot: pickBye(txt) }); }
    // «пропусти» — не питаємо більше про це поле, переходимо до наступного
    if (asking.current.length && isSkip(txt)) return skipAll();
    // «не треба» у відповідь на «про що нагадати?»
    const ri = msgs.findLastIndex(m => m.remind && m.st === 'ask');
    if (ri >= 0 && isSkip(txt)) return reminded(ri, 'no', [], msgs[ri].remind);
    // «так» / «ні» на пропозицію думки дня, якщо асистент щойно нічого не питав
    const ti = msgs.findLastIndex(m => m.th && m.st === 'ask');
    if (ti >= 0 && !chatting.current.asked && (isYes(txt) || isSkip(txt))) return keepTh(ti, isYes(txt));
    const want = wantOf(txt), long = isLong(txt);
    setBusy(true);
    const goals = Object.fromEntries(SCOPES.map(sc => { const [k, f] = goalSlot(sc, date); return [sc, (s.weeks[k]?.[f] || []).map(g => ({ id: g.id, text: g.text }))]; }));
    const ctx = { date, tasks: (day.tasks || []).map(x => ({ id: x.id, text: x.text })), habits: s.settings.habits.map(x => ({ id: x.id, n: x.n, at: x.at })), reminders: !s.settings.quiet,
      goals, regular: s.settings.regular.map(x => ({ id: x.id, wd: x.wd, text: x.text, at: x.at })),
      now: `${isoDate(new Date())}T${new Date().toTimeString().slice(0, 5)}`, plans: openPlans(), yesterday: openYesterday(s, date) };
    // відповідь на репліку асистента — розмова; числа, прохання й відповіді на картки — звичайний розбір
    const c = chatting.current;
    if (want && !long && !isFact(txt, ctx)) { await chat_(txt, want); return setBusy(false); }
    if (c.on && !long && !want && !asking.current.length && ri < 0 && talkState(date).n < TALK && !isFact(txt, ctx) && await chat_(txt)) return setBusy(false);
    const ask = isNothing(txt) || long || want || c.asked ? null : askNow(s, date, talkState(date)), said = c.hist.at(-1)?.you;
    // інакше ШІ (для одного поля й короткої відповіді — з назвою поля: «Енергія: так собі»)
    // бракує одного поля і відповідь коротка («сім», «так собі») — розбираємо самі, без ШІ
    const q = asking.current.length === 1 ? asking.current[0] : null;
    const quick = q ? (q === 'thought' ? null : quickAnswer(q, txt, ctx)) : asking.current.length ? rulesCover(asking.current, txt, ctx) : null;
    const ab = about(ask); let { r, why } = quick ? { r: quick, why: null }
      : await understand(q && q !== 'thought' && !isCommand(txt) && txt.split(/\s+/).length <= 6 ? `${t(q)}: ${txt}` : txt, s.settings.lang, { ...ctx, ...ab, ...(long && { today: { ...ab.today, focus: FOCUS } }), said, want });
    // питали лише про думку, а ШІ нічого не знайшов або не відповів — уся відповідь і є думкою
    if (q === 'thought' && (why || !Object.values(r).some(v => (Array.isArray(v) ? v.length : v != null)))) r = quickAnswer(q, txt, ctx) || r;
    setBusy(false); setLeft(aiLeft(isoDate(new Date())));
    take(txt, r, why, ask, want);
  };
  const skipAll = () => { skipped.current = true; asking.current = []; bot(t('as_skip'), 'skip'); };
  // розібрану відповідь записуємо в день і питаємо про те, чого ще бракує
  const take = (txt, r, why, ask, want) => {
    if (why && !told.current) { told.current = true; say({ bot: t(WHY[why]) }); }   // чому без ШІ — один раз
    if (why && isPlan(txt)) return bot(t('as_byhand'));
    const had = asking.current.length, keep = why || asking.current.includes('thought') || askedThought(txt), th = keep ? null : r.thought; asking.current = [];   // th — думка, яку спершу пропонуємо
    if (th) delete r.thought;
    // похвала з даних: важкий день — без неї, просто втома — без оплесків
    heard({ me: txt });
    if (typeof r.nap === 'number' && !s.settings.nap) r.nap = true;   // «Денний сон» вимкнений — не записуємо
    if (speaks(txt, s.settings.lang) === s.settings.lang) r.ops.forEach(o => { if (o.op === 'add_task' && o.done) o.text = ownWords(o.text, txt) || o.text; });
    const kept = keepWater(r, txt, day.water);   // мала порція з розповіді не стирає записане
    const { got, rows, miss, hard, reply } = record(r, x => { const f = fitReply(r, th ? { ...x, got: [...x.got, 'thought'] } : x, ask); if (want) return f && (fitWant(noGuess(sameLang(f, txt, spoke(txt)), mine(txt))) || her(txt, 'as_tell')); const sad = r.need === 'support' || x.hard || hardText(txt) || r.emo.some(e => ['втома', 'тривога', 'стрес', 'сум', 'злість', 'самотність'].includes(e)); const k = f && kind(f, txt, sad, r.need), tip = r.brave ? (/боя|боїш|страш|смілив|смел|brave|scar|afraid|coragg|paura/i.test(k || '') ? '' : her(txt, 'as_brave')) : r.need !== 'advice' || hasTip(k) ? '' : phoneNight(txt) ? her(txt, 'as_tip_phone') : screenPain(txt) ? her(txt, 'as_tip_screen') : '';   // ШІ не дав поради — м’яко радимо самі
      return f && praised([k || (sad || (tip && !r.brave) ? any(txt, 'as_heavy') : tip ? '' : her(txt, 'as_tell')), tip].filter(Boolean).join(' '), x.hard || r.need === 'support' ? '' : praise(txt, x.wins, sad)); }), lines = r.ops.map(o => opText(o, s, date));
    if (reply) replied(reply, ask, hard);
    // «Не так зрозуміла» під відповіддю; без входу в акаунт надіслати нікому
    const report = () => canReport && say({ fb: 'idle', said: txt, got: [...rows.map(x => x.t), ...(th ? [th] : []), ...lines].join('; ') || '—' });
    offer(th);
    // мовчки не відкидаємо: кажемо, що лишили й як замінити
    if (kept) say({ bot: her(txt, 'as_water', day.water.toLocaleString(lang_(txt))) });
    if (!got.length && !r.ops.length) { if (!reply && !th && !kept) r.nap ? say({ bot: her(txt, 'as_nap') }) : chatting.current.hist.length > 1 && talkState(date).n >= TALK ? say({ bot: her(txt, 'as_tmrw') }) : bot(t('as_none'), 'none'); return report(); }
    if (r.ops.length) { say({ ops: r.ops, lines, st: 'ask' });   // тексти — одразу: після «Так» прибраної звички в трекері вже нема
      bot(t('as_confirm'), 'confirm'); }
    else if (had && !miss.length) bot(t('as_all'), 'all');
    else if (reply) speak(['ok'], voice);
    else { const k = saved.current++ ? 'ok' : 'saved'; bot(t('as_' + k), k); }   // довга підказка про виправлення — лише вперше
    // про незаповнене не розпитуємо: одна спокійна кнопка, а у важкий день — нічого
    if (got.length && miss.length && !hard && !isLong(txt)) say({ more: true });
    report();
  };
  // «Заповнити ще?» — людина сама попросила: показуємо, чого бракує, і приклад
  const fillMore = () => { const l = missing(day); if (!l.length) return bot(t('as_all'), 'all'); asking.current = l; bot(askAll(l), 'missing', ...l, 'tell'); };
  // «Скасувати»: повертаємо поля дня, як були до цієї відповіді
  const revert = i => {
    const m = msgs[i]; if (m.st !== 'on') return;
    editDay(date, d => undoDay(d, m.r, m.prev, m.keys.filter(k => k !== 'ydone')));
    if (m.r.ydone) update(n => { n.days[m.r.yday]?.tasks?.forEach(x => { if (m.r.ydone.includes(x.id)) x.done = false; }); });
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
  const lastMore = msgs.findLastIndex(m => m.more);
  const lastFb = msgs.findLastIndex(m => m.fb);   // кнопка — лише під останньою відповіддю
  // дату чи час у картці змінено дотиком
  const setOp = (i, j, p) => setMsgs(l => l.map((m, k) => { if (k !== i) return m;
    const ops = m.ops.map((o, n) => (n === j ? setWhen(o, p, s, date, new Date()) : o)); return { ...m, ops, lines: ops.map(o => opText(o, s, date)) }; }));
  // «Так» / «Ні» на картці змін: картка лишається в чаті з позначкою, кнопки зникають
  const decide = (i, yes) => {
    const m = msgs[i]; if (m.st !== 'ask') return;
    setMsgs(l => l.map((x, j) => (j === i ? { ...x, st: yes ? 'yes' : 'no' } : x)));
    // дозвіл сповіщень просимо, лише якщо нагадування ввімкнені; забороненим у браузері не докучаємо запитанням
    let rem = [], quiet; const sw = m.ops.some(o => o.op === 'reminders'), bells = m.ops.some(o => Number.isInteger(o.rem) || (o.at && /habit|regular/.test(o.op)) || (o.op === 'reminders' && o.on)), eve = m.ops.some(o => o.op === 'evening' && o.on);
    if (yes) { update(n => { applyOps(n, m.ops, date, newId); rem = remindable(n, m.ops, date, isoDate(new Date())); quiet = n.settings.quiet; }); if ((bells && !quiet) || eve) allow(); }
    bot(t(yes ? 'as_ops_done' : 'as_ops_no'), yes ? 'done' : 'no');
    if (yes && quiet && !sw && /нагада|напомн|напомин|remind|ricord/i.test(last.current.txt)) say({ bot: t('ar_isoff') });
    if (rem.length && window.Notification?.permission !== 'denied') { say({ bot: t('ar_q', rem[0].text) }); say({ remind: rem, st: 'ask' }); }
  };
  // відповідь на «про що нагадати?»: ch — змінені рядки, l — усі (для підсумку в чаті)
  const reminded = (i, st, ch, l) => {
    const lines = (st === 'yes' ? l.filter(x => x.at) : l).map(x => (x.goal ? '🎯 ' : '') + x.text + (x.at ? ` · ${x.date ? day_(x.date) + ', ' : ''}🔔 ${x.at}` : ''));
    setMsgs(a => a.map((x, j) => (j === i ? { ...x, st, lines } : x)));
    if (ch.length) update(n => ch.forEach(x => setRemind(n, x, isoDate(new Date()))));
    if (st === 'yes') allow();
    if (st === 'off') { update(n => { n.settings.quiet = true; }); say({ bot: t('ar_quiet') }); }
  };

  // Голос мовою інтерфейсу: слухаємо, доки людина сама не натисне мікрофон ще раз (текст видно в полі).
  // Chrome (особливо на Android) сам вимикає мікрофон на паузі — вмикаємо знову, поки від останніх слів минуло менше HOLD:
  // є час подумати й договорити; довше мовчить — вимикаємо зі звуком і поясненням, а не клацаємо туди-сюди без кінця.
  // Сказане лишається в полі: людина перевіряє, виправляє й надсилає стрілкою.
  // Запобіжник: SILENCE мс тиші — вважаємо, що договорив. Після тапу на рядок текст дописується до «Сон: ».
  const cut = useRef(() => {});   // надіслали або почали правити, не вимкнувши мікрофон, — далі не слухаємо
  const tap = useRef(0), paused = useRef(false);   // paused — уже пояснили, що мікрофон вимкнувся сам
  const listen = () => {
    if (Date.now() - tap.current < 600) return; tap.current = Date.now();   // випадковий подвійний дотик не вмикає й не вимикає
    if (rec) { done.current = true; return sr.current?.stop(); }
    hush();
    done.current = false;
    let pre = text ? text + ' ' : '', heard = '', any = false, quiet, over = false, self = false, spoke = Date.now();   // spoke — коли востаннє чули слова   // self — вимкнувся сам, не людина   // over — запис закінчено: пізні шматки ігноруємо
    const wait = () => { clearTimeout(quiet); quiet = setTimeout(() => { self = done.current = true; sr.current?.stop(); }, SILENCE); };
    cut.current = () => { if (over) return; over = done.current = true; clearTimeout(quiet); setRec(false); micTone(false); sr.current?.abort(); };
    const start = () => {
      const r = sr.current = new SR(); r.lang = locale(); r.continuous = true; r.interimResults = true;
      r.onresult = e => { if (over || r.ended) return; heard = joinSpeech(e.results); any = true; spoke = Date.now(); setText(pre + heard); wait(); };   // Android шле шматки й після зупинки
      r.onerror = e => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;   // пауза — не помилка, слухаємо далі
        done.current = true; if (e.error === 'not-allowed' || e.error === 'service-not-allowed') say({ bot: t('as_mic_denied') });
      };
      r.onend = () => {
        if (over || r.ended) return; r.ended = true;   // одна сесія — один кінець (захист від подвійного надсилання)
        if (heard) { pre += heard + ' '; heard = ''; }
        if (!done.current && Date.now() - spoke < HOLD) return start();
        if (!done.current) self = true;
        clearTimeout(quiet); setRec(false); over = true; micTone(false);
        // сказане не губиться: лежить у полі; людям було незрозуміло, що далі, — і вони казали все заново
        // людина сама натиснула мікрофон — одразу надсилаємо (одне натискання замість двох); вимкнувся сам — чекаємо
        if (any) { setText(pre.trim()); if (!self) setGo(true); else if (!paused.current) { paused.current = true; say({ bot: t('as_paused') }); } }
        else say({ bot: t('as_nospeech') });
      };
      r.start();
    };
    setRec(true); micTone(true); start(); wait();
  };
  useEffect(() => { if (go) { setGo(false); send(text); } }, [go]);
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
          {msgs.map((m, i) => m.rows ? <div key={i} class={`rows ${m.st} ${m.reply ? 'talk' : ''}`}>{m.reply && <p>{m.reply}</p>}{m.ms.map(x => <div key={x} class="mst">🌟 {x}</div>)}{m.rows.map(x => FIX.includes(x.k) && m.st === 'on'
            ? <button key={x.k} class="msg saved" aria-label={t('as_fix', x.t)} title={t('as_fix', x.t)} onClick={() => fix(x.k)}>✓ {x.t} <Icon n="pen" /></button>
            : <div key={x.k} class="msg saved">✓ {x.t}</div>)}
            {m.st === 'on' && <button class="undo" onClick={() => revert(i)}><Icon n="undo" /> {t('as_undo')}</button>}</div>
            : m.more ? i === lastMore && !hardDay(day) && !asking.current.length && missing(day).length > 0 && <button key={i} class="more" onClick={fillMore}>{t('as_more')}</button>
            : m.th ? <div key={i} class={`msg ops th ${m.st}`}>{m.st === 'ask' ? <><small>{t('as_th_q')}</small><p>«{m.th}»</p>
                <div class="acts"><button class="yes" onClick={() => keepTh(i, true)}>{t('as_th_y')}</button><button onClick={() => keepTh(i, false)}>{t('as_no')}</button></div></> : <small>{t('as_th_n')}</small>}</div>
            : m.remind ? <AskRemind key={i} m={m} onDone={(st, ch, l) => reminded(i, st, ch, l)} />
            : m.ops ? <div key={i} class={`msg ops ${m.st} ${m.st === 'ask' ? 'ar' : ''}`}>
                {m.st === 'ask' ? m.ops.map((o, j) => <OpRow key={j} {...{ o, s, date }} set={p => setOp(i, j, p)} />) : <ul>{m.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>}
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
