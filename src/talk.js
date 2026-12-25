// Розмова з асистентом: що зі збережених днів дати ШІ для теплої відповіді, віхи, важкий день, прощання.
// Усе рахується на пристрої. Нового в базі немає: думка й задачі лежать у днях, а лічильник реплік — лише тут, на сьогодні.
import { addDays, dayEmpty, weekDates, sleepMax, sleepSum } from './calc.js';

export const TALK = 6;   // реплік розмови на день: решта з 30 запитів до ШІ лишається для записів
const KEY = 'tracker-talk';
// { day, n (реплік сьогодні), asked ('yesterday' / 'joy' уже питали), win (перемогу вже згадували), ms:[показані віхи] }
export const talkState = today => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v?.day === today) return v; } catch {} return { day: today, n: 0, asked: [], ms: [] }; };
export const saveTalk = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };

// важкий день — мʼякий тон: без питань про незаповнене й без жартів
export const hardDay = d => d.mood >= 3 || d.stress >= 8 || d.energy === 1 || d.well === 4 || (d.emo || []).some(e => ['сум', 'самотність'].includes(e));

const cut = (x, n) => String(x).slice(0, n), NUM = ['sleep', 'water', 'stress', 'energy', 'mood', 'well'];
// день коротко: числа, емоції, назви виконаного. Думку дня ШІ не даємо: він згадував стару сварку в кожній відповіді, навіть на іншу розповідь
export function dayInfo(s, date) {
  const d = s.days[date]; if (!d) return null;
  const o = Object.fromEntries(NUM.filter(k => d[k] != null).map(k => [k, d[k]]));
  if (sleepSum(d) != null) o.sleep = sleepSum(d);
  const done = (d.tasks || []).filter(x => x.done).map(x => cut(x.text, 80)).slice(0, 8), habits = s.settings.habits.filter(h => d.habits?.[h.id]).map(h => cut(h.n, 40)).slice(0, 8);
  if (d.emo?.length) o.emo = d.emo; if (done.length) o.done = done; if (habits.length) o.habits = habits;
  return Object.keys(o).length ? o : null;
}
// сьогодні для ШІ: ще й скільки зроблено, що лишилось і норми — щоб порада й підсумок ішли від справжніх даних, а не від загальних слів
export function dayNow(s, date) {
  const d = s.days[date] || {}, H = s.settings.habits, left = (d.tasks || []).filter(x => !x.done).map(x => cut(x.text, 80)).slice(0, 6), open = H.filter(h => !d.habits?.[h.id]).map(h => cut(h.n, 40)).slice(0, 8);
  return { ...dayInfo(s, date), ...(H.length && { habits_done: `${H.length - H.filter(h => !d.habits?.[h.id]).length} / ${H.length}` }), ...(open.length && { habits_left: open }), ...(left.length && { tasks_left: left }), norm: s.settings.norm };
}
// за що хвалити: лише те, чого день справді досяг із цієї розповіді (keys — щойно записані поля). Рахує код, бо ШІ в числах помиляється
export function dayWins(s, d, keys) {
  const H = s.settings.habits, N = s.settings.norm, n = H.filter(h => d.habits?.[h.id]).length, out = [];
  if (keys.includes('habits') && n > 1) out.push({ k: 'habits', n, of: H.length });
  if (keys.includes('water') && d.water >= N.water) out.push({ k: 'water' });
  const sl = sleepSum(d);
  if (keys.includes('sleep') && sl >= N.sleep && sl <= sleepMax(N)) out.push({ k: 'sleep' });
  return out;
}
// останні 4 дні до date — памʼять розмови
export const recent = (s, date) => [4, 3, 2, 1].map(n => addDays(date, -n)).map(d => ({ date: d, ...dayInfo(s, d) })).filter(x => Object.keys(x).length > 1);
// вчорашні незроблені задачі
export const openYesterday = (s, date) => (s.days[addDays(date, -1)]?.tasks || []).filter(x => !x.done).map(x => ({ id: x.id, text: cut(x.text, 200) })).slice(0, 10);
// банка перемог: до 3 випадкових разових виконаних задач за 90 днів (регулярні — рутина, їх не беремо)
export function pastWins(s, date, rnd = Math.random) {
  const from = addDays(date, -90), reg = s.settings.regular || [];
  const l = Object.keys(s.days).filter(d => d >= from && d < date).flatMap(d => (s.days[d].tasks || [])
    .filter(x => x.done && !reg.some(r => x.id.startsWith(r.id) || r.text.toLowerCase() === x.text.toLowerCase())).map(x => ({ date: d, text: cut(x.text, 100) })));
  return l.map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]);
}
// приблизно раз на 4 дні — «що порадувало?»; день вибирає дата, тож на всіх пристроях однаково
export const joyDay = date => (Date.parse(date + 'T00:00Z') / 864e5) % 4 === 1;
// яке одне питання поставити сьогодні: 'joy' | 'yesterday' | null
export const askNow = (s, date, st) => (joyDay(date) && !st.asked.includes('joy') ? 'joy' : openYesterday(s, date).length && !st.asked.includes('yesterday') ? 'yesterday' : null);

// Віхи, до яких довів саме цей день: 7 з 7 за тиждень або кругле число разів за весь час. Пропуск нічого не обнуляє.
const TIMES = [10, 30, 50, 100, 200, 365], FULL = [7, 30, 100, 200, 365];
export function milestones(s, date) {
  const cur = s.days[date]; if (!cur) return [];
  const week = weekDates(date), all = Object.keys(s.days), norm = s.settings.norm.water, out = [];
  const track = (id, name, is) => {
    if (!is(cur)) return;
    if (week.every(d => s.days[d] && is(s.days[d]))) out.push({ id: `w-${id}`, k: 'as_ms_week', name });
    const n = all.filter(d => is(s.days[d])).length; if (TIMES.includes(n)) out.push({ id: `t-${id}-${n}`, k: 'as_ms_times', name, n });
  };
  s.settings.habits.forEach(h => track(h.id, h.n, d => !!d.habits?.[h.id]));
  if (!s.settings.habits.some(h => /вод|water|acqua/i.test(h.n))) track('water', null, d => d.water >= norm);   // name: null — «Вода» мовою інтерфейсу
  const n = all.filter(d => !dayEmpty(s.days[d])).length; if (!dayEmpty(cur) && FULL.includes(n)) out.push({ id: `d-${n}`, k: 'as_ms_days', n });
  return out;
}

export const norm = s => s.toLowerCase().replace(/[’'`ʼ]/g, 'ʼ').replace(/[^\p{L}ʼ\s]/gu, ' ').replace(/\s+/g, ' ').trim();
// «дякую», «на добраніч» — лише коли це вся репліка: «дякую, а ще я читала» — розповідь
const BYE = ['(щиро |дуже )?дякую( тобі| дуже)?', 'спасибі( тобі)?', '(на )?добраніч', 'солодких снів', '(до завтра|бувай|па па|пока)', '(большое )?спасибо( тебе| большое)?', 'спокойной ночи', 'доброй ночи', 'thank you( so much| very much)?', 'thanks( a lot)?', 'good ?night', 'bye( bye)?', 'see you( tomorrow)?', 'grazie( mille| tante)?', 'buona ?notte', 'ciao ciao', 'a domani'].join('|');
const BYES = new RegExp(`^(ну |ok |ок |окей )?(${BYE})( (і |и |and |e )?(${BYE}))*$`);
export const isBye = text => BYES.test(norm(text));
export const isYes = text => /^(так|ага|угу|да|yes|yeah|yep|sì|si|certo)( (так|да|yes|sì|звісно|конечно|вийшло|получилось|it did|i did|все|всё))*$/.test(norm(text)) || /^(вийшло|зробила|зробив|зроблено|получилось|сделала|сделал|сделано|done|fatto)$/.test(norm(text));

// Пряме прохання: одна порада або підсумок дня. «Подруга порадила книгу» — розповідь
const WANT = { advice: ['(?<!\\p{L})(порадь|посоветуй|порадиш|посоветуешь|порекомендуй)', '(дай|дайте|хочу|потрібна|нужен|можна|можно)( (мені|мне|якусь|какой нибудь|будь ласка|пожалуйста|хоч|хоть|одну|один|ще|ещё))* (порад|совет)', '^(ще |ещё )?(одну|один|якусь|яку|какой) (порад|совет)', '(що мені робити|что мне делать)',
  '(give|need|want|got|have)( me| you| some| any| one| a| piece of)* (advice|tip)', '^(any|one|some) (advice|tip)', 'what should i do', '(dammi|vorrei|voglio|hai|serve)( un| qualche)? consigli', '(mi consigli|consigliami|cosa (devo|dovrei) fare)'],
  summary: ['(?<!\\p{L})(підсумуй|підбий підсум|подытожь|summari[sz]e|sum up|sum it up|riassumi|ricapitola)', '(зроби|дай|підведи|покажи|який|хочу|сделай|подведи|какой|покажи)( \\p{L}+){0,2} (підсум|итог)', 'підсумок (дня|сьогодні)', 'итог дня', '(give|show|want|make)( \\p{L}+){0,3} summary', '(fammi|dammi|voglio|vorrei)( \\p{L}+){0,2} (riassunto|riepilogo)'] };
export const wantOf = text => Object.keys(WANT).find(k => WANT[k].some(x => new RegExp(x, 'u').test(norm(text)))) || null;
// довга розповідь: слухаємо, записуємо й відповідаємо на головне, без власних питань і нагадувань про незаповнене
export const isLong = text => text.trim().length >= 250;

// речення без знаку питання: після прощання й останньої репліки нових питань немає, навіть якщо ШІ забув
export const noAsk = text => parts(text).filter(x => !x.includes('?')).join('').trim();
// Про себе асистент — без роду: «Рада, що…» → «Приємно, що…»; «Мама рада, що…» не чіпаємо
const GLAD = /(^|[.!?…,]\s*)(?:я\s+)?(?:(?:дуже|так|очень)\s+)?(?:рада|радий|рад)(,?\s+)(що|чути|бачити|что|слышать|видеть)(?!\p{L})/giu;
const noGender = s => s.replace(GLAD, (m, a, b, c) => { const w = /^(что|слышать|видеть)$/i.test(c) ? 'приятно' : 'приємно'; return a + (/,\s*$/.test(a) ? w : w[0].toUpperCase() + w.slice(1)) + b + c; });
export const parts = s => s.match(/[^.!?…]+[.!?…]*/gu) || [];
// «ви з мамою», «вы вдвоём» — двоє людей, а не ввічливе звертання
const WITH = 'мам|матус|тат|пап|батьк|родител|брат|сестр|подру|друз|друг|бабус|бабуш|дідус|дедуш|дочк|донь|дочер|сином|сыном|чолові|мужем|дружин|женой|хлопц|парн|дівч|девуш|колег|коллег|сусід|сосед|дітьми|детьми|ним(?!\\p{L})|нею(?!\\p{L})|ней(?!\\p{L})|ними(?!\\p{L})';
const TWO = new RegExp(`(?<!\\p{L})[Вв][иы]\\s+(?:(?:зі|із|з|со|с)\\s+(?:(?:сво|тво)\\p{L}+\\s+)?(?:${WITH}|\\p{Lu})|обоє|обидв|оба(?!\\p{L})|обе(?!\\p{L})|[ву]?двох(?!\\p{L})|вдво[её]м)`, 'u');
// речення на «ви / вы» прибираємо; не лишилось нічого — null, і застосунок скаже своє
const noFormal = s => parts(s).filter(x => TWO.test(x) || !/(?<!\p{L})(ви|вы|вас|вам|вами|ваш\p{L}*)(?!\p{L})/iu.test(x)).join('').trim();
// «Ти ще злюсь» — ШІ переписав слово людини, не змінивши особи: злість виправляємо (MAD), речення з іншим таким дієсловом (ME) прибираємо
const ME = /(?<!\p{L})(ти|ты)((?:\s+(?:ще|досі|так|зараз|все|всё|ещё|еще|й|дуже|сейчас|до сих пор|очень))*\s+)(?!(?:чому|кому|чию|яку|якому)сь)(\p{L}+[юу]с[ья])(?!\p{L})/giu;
// асистент сам не злиться, тож «злюсь» у його відповіді — завжди про людину, і без «ти» теж; слова в лапках не чіпаємо
const MAD = /(?<!\p{L})(злю|серджу|сержу)с[ья](?!\p{L})(?![^«]*»)/giu;
const noMe = s => { const end = langOf(s) === 'ru' ? 'ься' : 'ся', t = s.replace(MAD, (m, v) => (/^зл/i.test(v) ? 'злиш' : 'сердиш') + end);
  return parts(t).filter(x => x.search(ME) < 0).join('').trim(); };
// «Який сьогодні був довгий день.» — обривок питання без знака; короткий вигук («Яка краса.») лишаємо
const STUB = /^\s*(Який|Яка|Яке|Які|Какой|Какая|Какое|Какие|Qual|Quale|Quali)(\s+\S+){3,}\.$/u;
const noStub = s => (parts(s).some(x => STUB.test(x)) ? parts(s).filter(x => !STUB.test(x)).join('').trim() : s);
// Мова речення — за службовими словами; у сумніві — null, тоді дивимось лише на абетку
const FN = Object.entries({ uk: 'і й з зі та що це як ти чи після сьогодні вже який яка яке які тобі твій дуже зараз але якщо теж навіть потім коли де мене було були був вона вони воно він його її треба вчора ввечері увечері вранці зранку або щоб бо лише тільки тепер добре погано мені мій свій можна є немає', ru: 'и с со из что это как ты ли после сегодня уже какой какая какое какие твой очень сейчас но если ещё еще всё даже потом вместе меня мне тебя себя только когда где есть нет он она они его её к ко вчера вечером утром днём хорошо плохо ничего надо нужно можно тоже или затем теперь здесь кто почему потому зачем мой мои моё свой',
  en: 'the is are was you your how what did do it of to and that this today my', it: 'il la lo le di che è e ti tu hai ho un una per sei con non del qual quale stato oggi mi sono' }).map(([l, w]) => [l, new Set(w.split(' '))]);
// фраза без таких слів і без особливих літер: мову видно з минулого часу — «сходил» чи «сходив»; іменники, спільні для обох мов, не рахуємо
const NOUN = /^(зал|журнал|финал|канал|материал|сериал|вокзал|скандал|бокал|генерал|оригинал|персонал|потенциал|метал|сигнал|капитал|провал|квартал|подвал|футбол|волейбол|баскетбол|актив|мотив|рукав|архив|позитив|негатив)$/;
const past = w => { const n = x => w.filter(y => x.test(y) && !NOUN.test(y)).length, r = n(/\p{L}{2}[аеиоуя]л(ся)?$/u), u = n(/\p{L}{2}[аиуя]в(ся)?$/u); return r > u ? 'ru' : u > r ? 'uk' : null; };
const CYR = ['uk', 'ru'], LAT = ['en', 'it'];
const script = s => ((s.match(/\p{Script=Cyrillic}/gu) || []).length >= (s.match(/\p{Script=Latin}/gu) || []).length ? CYR : LAT);
function langOf(s) {
  const w = s.toLowerCase().match(/\p{L}+/gu) || [], n = FN.map(([l, set]) => [w.filter(x => set.has(x)).length, l]).sort((a, b) => b[0] - a[0]);
  return n[0][0] > n[1][0] ? n[0][1] : /[іїєґ]/i.test(s) ? 'uk' : /[ыэъё]/i.test(s) ? 'ru' : past(w);
}
// якою мовою говорить людина: за службовими словами, далі за літерами; незрозуміло — мова застосунку
export function speaks(said, lang) {
  const l = langOf(said); if (l) return l;
  if (!/\p{L}/u.test(said)) return lang;
  const s = script(said); return s.includes(lang) ? lang : s[0];
}
// лишаємо речення мовою розповіді; мова застосунку — лише коли мову розповіді не видно: на «did nothing today» ШІ якось відповів українською. Назви в лапках не рахуємо.
export function sameLang(reply, said, lang) {
  if (!reply) return null;
  const mine = langOf(said), ok = new Set(mine ? [mine] : [lang, ...(/\p{L}/u.test(said) ? script(said) : [])]);
  const fits = x => { const s = x.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ''); if (!/\p{L}/u.test(s)) return true; const l = langOf(s); return l ? ok.has(l) : script(s).some(y => ok.has(y)); };
  const l = parts(reply); if (l.every(fits)) return reply;
  const out = l.filter(fits).join('').trim(); return /\p{L}/u.test(out) ? out : null;
}
// ШІ додумує («зарядка» → «зарядка зранку»). Речення з часом доби, людиною чи втомою, про які не сказано й не записано, прибираємо.
// shortcut: лише ці теми, за коренями слів; інші вигадки стримує тільки інструкція ШІ
const w = (x, s) => new RegExp(`(?<!\\p{L})(?:${x})`, 'u').test(s);
const EVE = 'веч[іо]р|ввечер|вечер(?!я|ю|і|и|ин)|вечером|evening|tonight|stasera|serat|sera(?!\\p{L})', MORN = 'зранку|вранці|ран(?:ок|ку|ков)|утр(?:о|а|у|ом)(?!\\p{L})|утренн|morning|mattin|stamattin';
// [що у відповіді, що мало бути відомо, чи можна про це питати]
const MADE_UP = [[MORN, MORN, true], ['почат(?:ок|ком) дня|начал[оа] дня|start (?:to|of) (?:the|your) day|inizio (?:di|della) giornata', MORN + '|прокин|просн|сніда|завтрак|woke|wake|breakfast|svegli|colazion|спа[влт]|сон|сну|сна|sle[ep]|dormi|sonno', true], ['вночі|ночью|last night|di notte|stanotte', 'н[іо]ч|night|nott|stanott', true], ['вдень|удень|після обіду|afternoon|pomerigg', 'вдень|удень|днем|днём|обід|afternoon|pomerigg', true], [EVE, EVE + '|вечеря|вечері|ніч|ноч|night|nott', true],
  ['втомлен|втомил|стомлен|без сил|немає сил|нет сил|устал|уставш|tired|exhausted|stanc[aohi]', 'втом|стом|виснаж|сил|(?:не )?виспа|выспа|устал|tired|exhaust|stanc', true],
  ['мам(?!он)|матус|mom(?!en)|mum(?!\\p{L})|mother|mamma', 'мам|мат[иеуь]|mom(?!en)|mum|mother|mamma|madre'], ['тат(?:о|а|у|ом)(?!\\p{L})|пап(?:а|ы|е|у|ой)(?!\\p{L})|dad|father|papà', 'тат|пап|бат|dad|father|padre'], ['брат|brother|fratell', 'брат|brother|fratell'], ['сестр|sister|sorell', 'сестр|sister|sorell'],
  ['зл[іо]ст|злишся|злишься|сердишся|сердишься|гнів|angry|anger|arrabbiat|rabbia', 'зл[іоаиюя]|сержусь|серди|гнів|розлю|роззл|разозл|драту|раздраж|біси|беси|angry|anger|mad(?!\\p{L})|furious|arrabbiat|rabbia', true],
  ['подруг|подруж|друз|другом|friend(?!ly)|amic', 'подру|друг|друз|friend|amic']];
// час доби одним словом («ввечері», «this morning») вирізаємо, а речення лишаємо; у «теплим вечором» чи «і вранці, і ввечері» — ні
const JOIN = '(?:і|й|та|и|или|або|чи|and|or|e|o)';
const WHEN = new RegExp(`(?<![\\p{L}ʼ’'])(?<!(?:[иі]м|ым|(?<!\\p{L})(?:с|з|із|перед|под|над|${JOIN}))\\s)(?:(?:рано|пізно|поздно|early|late)\\s+)?(?:зранку|вранці|ввечері|увечері|вночі|вдень|удень|утром|вечером|ночью|this (?:morning|evening|afternoon)|in the (?:morning|evening|afternoon)|tonight|last night|stamattina|stasera|stanotte|questa (?:mattina|sera))(?!\\p{L})(?!,?\\s${JOIN}\\s),?\\s*`, 'giu');
const noWhen = x => { const s = x.replace(WHEN, '').replace(/\s+([,.!?…])/gu, '$1').replace(/^(\s*)[,–—-]\s*/u, '$1'), tail = x.match(/\s*$/u)[0]; return (s.trim().split(/\s+/).length > 2 ? s.trimEnd() + tail : x).replace(/^(\s*)(\p{L})/u, (m, a, c) => a + c.toUpperCase()); };
const WISH = /(ого|его) веч[ое]ра|have a |good evening|buona ser/u;
// known — слова людини й те, що застосунок передав ШІ про її дні
export function noInvent(reply, known) {
  if (!reply) return null;
  const k = known.toLowerCase(), l = parts(reply), made = x => { const s = x.toLowerCase(); return MADE_UP.some(([say, know, ask]) => w(say, s) && !w(know, k) && !(ask && s.includes('?')) && !(say === EVE && WISH.test(s))); };
  if (!l.some(made)) return reply;
  const left = l.map(x => (made(x) ? noWhen(x) : x)).filter(x => !made(x));
  let out = left.join('').trim();
  if (made(l[0])) out = out.replace(/^(проте|але|однак|но|однако|but|however|ma|però)[\s,]+(\p{L})/iu, (m, a, c) => c.toUpperCase());   // «Проте…» без попереднього речення висить у повітрі
  return /\p{L}/u.test(out) ? out : null;
}
// перевірки прибрали все, крім питання, — додаємо одне тепле речення (warm), щоб відповідь не була допитом. before — відповідь до перевірок
const told = x => parts(x || '').some(y => /\p{L}/u.test(y) && !y.includes('?'));
export const warmUp = (out, before, warm) => (out && !told(out) && told(before) ? `${warm} ${out}` : out);
// Важкий момент (sad): без усмішок і без порад, про які не просили («помирись», «чи спробувала розслабитися?»). Порада була єдиним питанням — ставимо open, щоб розмова не обірвалась.
// Відповідь, що лише повторює слова людини («Зрозуміло, що голова важка»), у будь-який день лишаємо самим питанням — тепле речення додасть warmUp.
// shortcut: поради — за коренями слів; іншу стримує тільки інструкція ШІ
const SMILE = /\s*[\u{1F600}-\u{1F60F}\u{1F642}\u{1F917}\u{1F970}\u{1F973}]\uFE0F?/gu;
const PUSH = [['помир|примир|мирит|make up with|reconcil|fare pace|riconcili', 'мир|помир|примир|make up|made up|reconcil|pace|riconcil'], ['спробу|попроб|пробова|try(?:ing)? |have you tried|did you try|prova(?:re)? a |hai provato', 'спробу|попроб|пробова|try|tried|prova'],
  ['вирішит|вирішува|вирішиш|розвʼязати|розвʼязув|решить|решишь|решать|resolve|solve|work it out|risolv', 'виріш|реши|реша|resolv|solve|risol'], ['плануєш|планируешь|you plan|intenzione', 'план|plan|pian']];
const ECHO = new Set('зрозуміло розумію бачу чую понятно понимаю вижу слышу ясно understand see hear got that you your are capisco vedo sento che hai sei тебе тобі тебя зараз сейчас now ora'.split(' '));
export function gentle(reply, text, sad, open, need) {
  if (!reply) return null;
  const said = norm(text), l = parts(reply), heads = said.split(' ').map(x => x.slice(0, 5));
  const push = x => PUSH.some(([say, know]) => w(say, norm(x)) && !w(know, said));
  const echo = x => { const c = norm(x).split(' ').filter(y => y.length > 2 && !ECHO.has(y)); return c.length > 1 && c.every(y => heads.includes(y.slice(0, 5))); };
  let out = sad && need !== 'advice' ? l.filter(x => !push(x)) : l; const ask = x => x.includes('?');
  const lost = l.some(ask) && !out.some(ask), told = out.filter(x => !ask(x) && /\p{L}/u.test(x));
  if (told.length && told.every(echo) && (lost || out.some(ask))) out = out.filter(x => !told.includes(x));
  const s = (out.join('') + (lost ? ' ' + open : '')).replace(sad ? SMILE : /$^/, '').replace(/ {2,}/g, ' ').trim();
  return /\p{L}/u.test(s) ? s : null;
}
// похвалу з даних ставимо перед останнім питанням; якщо ШІ вже назвав числа чи норму — не повторюємо
export function praised(reply, line) {
  if (!line || /\d+\s*(?:\p{L}+\s+)?(?:з|із|из|of|su|\/)\s*\d+|(?<!\p{L})норм(?:а|у|ою|ой)(?!\p{L})/iu.test(reply)) return reply;
  const l = parts(reply), q = l.at(-1)?.includes('?') ? l.pop() : ''; return [l.join('').trim(), line, q.trim()].filter(Boolean).join(' ');
}
// у попередній відповіді вже було питання — у цій обходимось без нього: розмова, а не допит
export const askLess = (reply, asked) => (asked && told(reply) ? noAsk(reply) : reply);
// на пораду чи підсумок відповідаємо по суті, без зустрічного питання
// порада — одна: якщо перше речення вже повна порада, довесок ШІ («невеликий рух творить дива») відкидаємо
const INTRO = /(ось|вот|here(’|')?s?( is)?|ecco)(?!\p{L}).*(порад|совет|advice|tip|consigli)\p{L}*\s*[.!:…]*$/iu;   // «Звичайно, ось моя порада.» — а самої поради немає
export const fitWant = reply => { const x = reply && parts(noAsk(reply)).filter(y => !INTRO.test(y)).join('').trim(), a = x ? parts(x)[0].trim() : ''; return (a.length >= 50 ? a : x) || null; };
// порожня похвала, серії, непрохані поради й обіцянки того, чого застосунок не вміє («поділюся рецептом»); поклик по допомогу лишаємо
const FLUFF = /streak|keep (it |this |that )?up|great job|good job|так тримати|так держать|continua così|(?<!\p{L})(ти )?молодець|(?<!\p{L})молодец|(добре|чудово|гарно) (попрацюва|подба)|(хорошо|отлично) (поработал|позаботил)|(?<!\p{L})(можу|могу) (поділитися|допомогти|порадити|підняти|поделиться|помочь|посоветовать|поднять)|i can (share|help|suggest|give|cheer)|posso (condividere|aiutar|consigliar|dar|tirar)/iu;
// «Як плануєш розпочати?» — повертає людині її ж проблему; у важкий момент таке питання замінює gentle
const BOUNCE = /(як|коли) (ти )?(ще )?плануєш|(как|когда) (ты )?планируешь|how (do|are|will) you plan|come (pensi|hai intenzione) di/iu;
const TIP = /^\s*(спробуй|попробуй|постарайся|try |prova )/iu;
// після поради чи похвали «Як ти ставишся до такої ідеї?», «Як ти себе почуваєш після цього?» — анкета, а не розмова
const POLL = /(як|что|как) (ти |ты |тобі |тебе )?(ставишся|относишься|така ідея|такая идея)|(як|как) (ти |ты )?(себе |себя )?(почуваєш|почуваєшся|чувствуешь)|how do you feel|what do you think|come ti senti|che ne pensi/iu;
const HELP = /зателеф|телефонув|телефонуй|подзвон|позвон|зверн|обрат|близьк|близк|(?<!\p{L})call|contact|emergency|trust|chiama|contatt|fidi/iu;
// need — що потрібно людині (зрозумів ШІ): порада лишається, лише коли потрібна саме вона
export const noFluff = (reply, need, sad) => { if (!reply) return null; const out = parts(reply).filter(x => !(x.includes('?') && POLL.test(x) && need && need !== 'support') && !(BOUNCE.test(x) && (need === 'advice' || !sad)) && ((!FLUFF.test(x) && (need === 'advice' || !TIP.test(x))) || HELP.test(x))).join('').trim(); return /\p{L}/u.test(out) ? out : null; };
// «Соромно, що так вийшло» звучить докором; «плачати» — помилка
const KIND = [[/(?<!\p{L})(С|с)оромно(?=,? що)/gu, (m, a) => (a === 'С' ? 'Прикро' : 'прикро')], [/(?<!\p{L})(С|с)тыдно(?=,? что)/gu, (m, a) => (a === 'С' ? 'Обидно' : 'обидно')], [/(?<!\p{L})(П|п)лачати/gu, '$1лакати']];
const OFFER = /,?\s*(?:якщо (?:ти )?(?:за)?хочеш (?:поділитися|поговорити|виговоритися)|если (?:ты )?(?:за)?хочешь (?:поделиться|поговорить|выговориться)|if you (?:want|need|feel like) (?:to )?(?:talk|share|talking)|se (?:vuoi|ti va di) parlarne)(?= *[.!?…]|$)/giu;
export const kindly = x => KIND.reduce((y, [a, b]) => y.replace(a, b), x.replace(OFFER, ''));
// «Ти спала шість годин, випила літр води…» — людина це щойно сказала сама: речення, де більшість слів її, прибираємо
export function noRetell(reply, said) {
  if (!reply) return null;
  const st = x => (norm(x).match(/[\p{L}ʼ]{4,}/gu) || []).map(w => w.slice(0, 4)), own = new Set(st(said));
  const out = parts(reply).filter(x => { const l = st(x); return !(/^\s*(ти|ты|you|hai|sei)(?!\p{L})/iu.test(x) && l.length >= 4 && l.filter(w => own.has(w)).length / l.length >= .5); }).join('').trim();
  return /\p{L}/u.test(out) ? out : null;
}
// телефон до ночі: людині потрібна порада, навіть якщо вона просто розповідає
const PHONE = /рілс|рилс|тікток|тикток|тіктоц|відео|видео|гортал|гортаю|листал|листаю|соцмереж|соцсет|(?<!\p{L})(в|у) телефон[іе]|reels|tiktok|scroll|on my phone|sul telefono/u;
const LATE = /(?<!\p{L})(ноч|ніч|уноч|вноч|night|nott|(до|о|till|until|fino all[ea]) (перш|друг|трет|четверт|двух|тр[ёе]х|четыр[ёе]х|one|two|three|four|due|tre))|\d ?(am|ночі|ночи)/u;
export const phoneNight = text => { const s = text.toLowerCase(); return PHONE.test(s) && LATE.test(s); };
// голова чи очі болять від екрана — теж практична біда
export const screenPain = text => /(болить|болять|болит|болят|біль|боль|ache|hurt|pain|mal di|fanno male|male agli)/iu.test(text) && /екран|экран|монітор|монитор|за комп|за ноут|screen|monitor|laptop|schermo|computer/iu.test(text);
// зробила те, чого боялась чи довго відкладала: місце дієслова в тексті або -1
const BRAVE = /(?<!(?:не|не змогла|not|non) )(?<!\p{L})(здала|здав|зробила|зробив|подзвонила|подзвонив|зателефонувала|зателефонував|сходила|сходив|виступила|виступив|вирвала|вирвав|сдала|сдал|сделала|сделал|позвонила|позвонил|выступила|выступил|called|did|finished|submitted|passed|went|ho (?:fatto|finito|chiamato|consegnato))(?!\p{L})(?=.{0,80}?(?<!\p{L})(?:боял|страшно було|відкладал|тягнул|тікал|уникал|избегал|убегал|откладыва|тянул|scared|afraid|putting off|put off|avoid|avevo paura|rimandav|evitav))/iu;
export const braveAt = text => text.search(BRAVE);
// побажання й оцінки «за шаблоном»: друг так не пише
const HOPE = /^\s*(сподіваюс|сподіваюся|надеюсь|бажаю|желаю|i hope|hope(fully)? |spero|ti auguro|(виглядає|выглядит|звучить|звучит),? (що|ніби|наче|як|что|будто|как)(?!\p{L}))|заслугову|заслужива|you deserve|ti meriti|насичен\p{L}* (був )?день|день[^.!?]{0,20}насичен|насыщенн\p{L}* день|день[^.!?]{0,20}насыщен|(busy|full|eventful|packed) day|giornata (intensa|piena|ricca)/iu;
// підказка ШІ до довгої розповіді: без неї він пише загальне «день був насичений»
export const FOCUS = 'This story is long. In "reply" take the one or two moments that meant most to them and react to exactly those, naming who or what it was in the words of the story: what is funny, unfair, warm or brave about it. Prefer people and turns of events; skip sleep, water, stress, chores and habits. Each sentence must fit only this story and nobody else\'s. No summary of the day, no wishes.';
export const noWish = reply => { const out = reply ? parts(reply).filter(x => !HOPE.test(x)).join('').trim() : ''; return /\p{L}/u.test(out) ? out : null; };
export const hasTip = reply => /(?<!\p{L})(може|спробуй|хай|залиш|постав|поклади|попробуй|оставь|пусть|поставь|положи|может|maybe|try|leave|put|set|prova|forse|lascia|metti)(?!\p{L})/iu.test(reply || '');
// порада з вигаданим рахунком («щоб завершити 3 звички з 7», а їх 4): лічбу з поради прибираємо
export const noCount = x => x && (x.replace(/,?\s*(?:щоб|аби|чтобы|(?:in order )?to|per)\s[^,.!?]*\d+\s*(?:з |из |of |su )?\s*(?:\p{L}+\s)?(?:звич|привыч|habit|abitud)[^.!?]*/giu, '').trim() || null);
// відповідь ШІ до 700 знаків, обрізана на кінці речення
export function cleanReply(x) {
  if (typeof x !== 'string' || !x.trim()) return null;
  const t = noStub(noMe(noFormal(noGender(kindly(x.trim()))))); if (!t) return null; if (t.length <= 700) return t;
  const c = t.slice(0, 700), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('! '), c.lastIndexOf('? ')); return i > 200 ? c.slice(0, i + 1) : c + '…';
}
// Те, що модель може забути, вирішує код: лише план («завтра о 17 ресторан») — без балачки; у важкий день — без питання про вчорашні плани
export const fitReply = (r, { got, hard }, ask) => (!r.reply || (r.ops.length && !got.length && !['support', 'advice'].includes(r.need)) ? null : hard && ask ? noAsk(r.reply) || null : r.reply);
// «Нічого не зробила»: називаємо, що сьогодні все ж було, навіть якщо ШІ забув, і не питаємо про завтра
const NOTHING = [/(нічого|нічо|ничего|ничо)( \p{L}+){0,3} не (зроб|роби|встиг|сдел|дела|успе)/u, /не (зроб|роби|встиг|сдел|дела|успе)\p{L}*( \p{L}+){0,2} (нічого|ничего)/u, /(did|done|got) nothing|nothing done|didnʼ?t (do|get) anything/, /non ho (fatto|combinato|concluso)( \p{L}+)? (niente|nulla)/u];
export const isNothing = text => NOTHING.some(x => x.test(norm(text)));
// уся репліка — лише «нічого не зробила», без інших слів: записувати з неї нема чого
const FILL = new Set('та ну я сьогодні сегодня взагалі вообще знову опять да i today really at all oggi io proprio'.split(' '));
const ONLY = /^((нічого|нічо|ничего|ничо) не (зроб|роби|встиг|сдел|дела|успе)\p{L}*|не (зроб|роби|встиг|сдел|дела|успе)\p{L}* (нічого|ничего)|(did|done|got) nothing( done)?|nothing done|didnʼ?t (do|get) anything( done)?|non ho (fatto|combinato|concluso) (niente|nulla))$/u;
export const onlyNothing = text => ONLY.test(norm(text).split(' ').filter(w => !FILL.has(w)).join(' '));
export const didToday = info => [...(info?.done || []), ...(info?.habits || [])].slice(0, 4);
export function fitNothing(reply, text, did, tell) {
  if (!isNothing(text)) return reply;
  const l = parts(reply || '').filter(x => !(x.includes('?') && /завтра|tomorrow|domani|план/i.test(x))), low = l.join('').toLowerCase();
  const named = did.some(x => norm(x).split(' ').some(w => w.length > 3 && low.includes(w.slice(0, 5))));
  if (!low.trim()) return tell(did.join(', '), true);   // від відповіді ШІ нічого не лишилось (напр. чужа мова) — ціла тепла заміна
  return [l.filter(x => !x.includes('?')), did.length && !named ? [tell(did.join(', '), false)] : [], l.filter(x => x.includes('?')).slice(-1)].map(x => x.join('').trim()).filter(Boolean).join(' ') || null;
}
// Розмову закінчує людина: «bye» від ШІ приймаємо, лише якщо в репліці справді є прощання
const LEAVE = /добран|ніч|ноч|спат|сплю|піду|пішл|пойду|пошл|бувай|пока|до завтра|дяку|спасиб|night|bye|bed|sleep|thank|got ?ta go|notte|dormire|letto|grazi|ciao|domani/;
// відповідь режиму розмови: { reply, thought, ydone:[id], log (є що записати — розбираємо звичайним способом), bye }
export function cleanTalk(r, open, last, text = '') {
  const o = r && typeof r === 'object' ? r : {}, bye = o.bye === true && LEAVE.test(norm(text)), reply = cleanReply(o.reply);
  return { reply: reply && (bye || last) ? noAsk(reply) || null : reply, thought: typeof o.thought === 'string' && o.thought.trim() ? o.thought.trim().slice(0, 500) : null,
    ...(typeof o.need === 'string' && { need: o.need }), ydone: Array.isArray(o.yesterday_done) ? open.map(x => x.id).filter(id => o.yesterday_done.includes(id)) : [], log: o.log === true, bye };
}
// «Як плануєш це зробити?» — а речення, на яке вказує «це», фільтр прибрав: таке питання без початку теж прибираємо
export function noOrphan(out, before) {
  const l = out ? parts(out) : [], q = l.at(-1), b = parts(before || ''), i = q ? b.findIndex(x => x.trim() === q.trim()) : -1;
  return i > 0 && l.length < b.length && q.includes('?') && w('(?:це|цього|цьому|цим|это|этого|этому|этим|it|that|this|lo|questo)(?!\\p{L})', q.toLowerCase()) && !out.includes(b[i - 1].trim()) ? l.slice(0, -1).join('').trim() || null : out;
}
// порада з даних дня, коли ШІ своєї не дав: вода, сон, звичка — перше, чого бракує до норми
export function ownTip(s, d, row) {
  if (row) return ['as_tip_row'];   // після сварки — про сварку, а не про звички
  const N = s.settings.norm, h = s.settings.habits.find(x => !d.habits?.[x.id]);
  return d.water < N.water ? ['as_tip_water', d.water, N.water] : sleepSum(d) < N.sleep ? ['as_tip_sleep', sleepSum(d), N.sleep] : h ? ['as_tip_habit', h.n] : ['as_tip_rest'];
}
