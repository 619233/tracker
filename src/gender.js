// Рід людини ШІ любить вгадувати («з мамою чай пили» → «ти провела»). Дозволяємо лише той, який видно з її власних слів,
// решту речень прибираємо або перефразовуємо. Українська, російська, італійська; в англійській роду немає.
// shortcut: правила за закінченнями, а не справжня граматика; у сумніві речення прибираємо — якщо губитиме забагато, просити ШІ переписати
import { parts } from './talk.js';

const L = x => new RegExp(`^(?:${x})$`, 'u');
const PAST_F = /\p{L}(ла|лася|лась)$/u, NOT_F = L('школа|сила|мила|тепла|світла|цела|ціла|мала|весела|бела|біла|смела|зала|кола|скала|шкала|дела|діла|тела|тіла|сначала|стола|футбола');
const PAST_M = /(\p{L}[аиуяюії]в(ся|сь)?|(й|і|и|а)шов|\p{L}[аиеяёы]л(ся)?|нул(ся)?)$/u;
// «-ів» і «-ал» — часто іменники («кроків», «журнал»): з «-ів» беремо лише дієслова
const VERB_IV = /(хот|розум|сид|пров|прив|дов|перев|ум|хвор|лет|терп|леж|посп)ів(ся)?$/u;
const NOT_M = L('справ|вправ|прав|рукав|мотив|позитив|негатив|актив|трав|страв|глав|заяв|зал|журнал|финал|фінал|канал|мел|отдел|відділ|сериал|серіал|материал|матеріал|скандал|бокал|вокзал|подвал|бал|мал|київ|вплив|перерив|перелив|чай');
// минулий час без «-в / -л»: «приніс», «отнёс», «заліг»
const SHORT_M = L('зміг|міг|допоміг|переміг|встиг|їв|зʼїв|поїв|мог|смог|помог|(?:пере|про|при|роз|раз|від|от|під|под|ви|вы|на|за|до|по|об|з|с|в|у|ис)?(?:ніс|нёс|ліг|лёг|лег|пік|пёк|тік)|(?:пере|про|при|роз|раз|від|от|під|под|ви|вы|за|до|по|в|у)(?:віз|вёз)');
// буває й про день, вечір, прогулянку: без «ти» поруч — не про людину
const AUX = /^(був|була|был|была|став|стала|стал|минув|минула|(про|ви|вы|за)й?ш(ов|ла|ёл|ел)|(по)?лучил(ся|ась)|(в|у)да(вся|лася|лась|лся)|(с|по)?(подоба|нрави)\p{L}+|(нача|поча|закінчи|закончи|виявив|оказа)\p{L}+(ся|сь))$/u;
const ADJ = '(?:[вс]томлен|зайнят|щаслив|задоволен|готов|хвор|впевнен|уставш|счастлив|довольн|занят|уверен|голодн|здоров|рад|сильн|сонн|змучен|виснажен|розумн|одет|одягнен|вдягнен|зібран|собран)';
const ADJ_F = L(`${ADJ}(?:а|ая)|сама|одна|така|такая|зобовʼязана|обязана|повинна|должна`), ADJ_M = L(`${ADJ}(?:ий|ый)|готов|рад|занят|здоров|голоден|уверен|доволен|счастлив|спокоен|сам|зобовʼязаний|обязан|повинен|должен`);
// слова на «-а / -я», які не можуть бути підметом
const PLAIN = L('а|я|та|да|на|за|для|після|біля|сегодня|вчора|вчера|завтра|вдома|дома|себя|меня|тебя|время|друзья|всегда|іноді|иногда|\\p{L}+(?:ння|ття)');
const PERSON = L('інструктор|инструктор|викладач|вчитель|учитель|лікар|врач|директор|керівник|руководитель|водій|водитель|сусід|сосед|тренер|шеф|бос|босс|брат|тато|папа|друг|чоловік|муж|син|сын|дід|дед|дядько|хлопець|парень|начальник|він|он|хтось|кто-то|хто|кіт|кот|пес|мати|мать|дочь|ніч|ночь|день|вечір|вечер|дощ|дождь');

const isF = w => PAST_F.test(w) && !NOT_F.test(w);
const isM = w => !NOT_M.test(w) && (SHORT_M.test(w) || (PAST_M.test(w) && (!/ів(ся|сь)?$/u.test(w) || VERB_IV.test(w))));
const subject = w => !!w && (PERSON.test(w) || (/[ая]$/u.test(w) && !PLAIN.test(w) && !ADJ_F.test(w) && !isF(w)));
const HER = L('мати|мать|дочь|ніч|ночь');
// чий підмет: 'm' — «шеф», тож «шеф сказав, пішла додому» — «пішла» вже про людину; 'any' — «мама», «Микола»
const whose = w => (!subject(w) ? null : HER.test(w) ? 'f' : PERSON.test(w) ? 'm' : 'any');
const words = s => s.toLowerCase().replace(/[’'`]/g, 'ʼ').match(/[\p{L}ʼ-]+/gu) || [];
const clauses = s => s.replace(/,\s*(мабуть|напевно|звісно|наверное|конечно|може|может)\s*,/giu, ' ').split(/[.,!?;:…\n()—–]+|\s-\s/u).map(words);

// які роди ('f' / 'm') названо про саму людину; me — «я» (її слова) або «ти» (відповідь асистента)
function found(text, me, answer) {
  const out = []; let last = '', rel = null;   // last — останнє слово попереднього шматка, rel — чий він: «кіт, що вкрав, додав»
  for (const c of clauses(text)) {
    const p = c.findIndex(w => me.test(w)); let other = p < 0 && /^(що|что|який|яка|который|которая)$/.test(c[0]) ? whose(last) : null; rel = other || (p < 0 && (isF(c[0] || '') || isM(c[0] || '')) ? rel : null); other = rel; let seen = !!other; last = c.at(-1) || '';   // other — чиє попереднє дієслово, якщо не людини
    c.forEach((w, i) => {
      const g = isF(w) ? 'f' : isM(w) ? 'm' : null, mine = p >= 0;
      if (g) {
        const back = c.slice(mine && p < i ? p + 1 : 0, i), from = back.findLastIndex(x => isF(x) || isM(x));
        other = back.slice(Math.max(from + 1, back.length - 3)).map(whose).filter(Boolean).at(-1) || (from >= 0 || seen ? other : null); seen = false; if (other === 'any' || other === g) return; other = null;
        if (!mine && (AUX.test(w) || subject(c[i + 1]))) return;
        // чоловіче дієслово без «ти» у відповіді частіше про річ («чай охолов») — лише на початку або після «що»
        if (answer && g === 'm' && !mine && i > 0 && !/^(що|что)$/.test(c[i - 1])) return;
        out.push(g);
      } else if (mine && ADJ_F.test(w) && !subject(c[i + 1])) out.push('f');
      else if (mine && ADJ_M.test(w) && (!c[i + 1] || /^(зобовʼязаний|обязан|повинен|должен)$/.test(w) || /^(після|від|до|к|после|от|з|с|що|что|і|и)$/.test(c[i + 1]))) out.push('m');
    });
  }
  const it = answer ? 'sei|eri' : 'sono|ero';
  for (const m of words(text).join(' ').matchAll(new RegExp(`(?<!\\p{L})(?:${it})(?: \\p{L}+){0,2}? (?!giornat|serat|passeggiat|partita|vita|nottat|mattinat)(?:\\p{L}+(?:at|it|ut)|stanc|content|pront|sol|brav|rimast|tranquill|soddisfatt)([ao])(?!\\p{L})`, 'gu'))) out.push(m[1] === 'a' ? 'f' : 'm');
  if (answer) for (const w of words(text)) if (/^brav[ao]$/.test(w)) out.push(w.endsWith('a') ? 'f' : 'm');
  return out;
}
// рід, який людина показала сама («прибрала», «я втомлений»); null — не видно або суперечливо
export function genderOf(said) {
  const l = found(said || '', /^я$/, false), f = l.filter(x => x === 'f').length, m = l.length - f;
  return f > m ? 'f' : m > f ? 'm' : null;
}

const cap = (old, s) => (old && /^\p{Lu}/u.test(old) ? s[0].toUpperCase() + s.slice(1) : s);
// відповідь без вгаданого роду; said — усе, що людина сказала в цій розмові. null — нічого не лишилось
export function noGuess(reply, said) {
  if (!reply) return null;
  const g = genderOf(said), wrong = s => found(s, /^(ти|ты)$/, true).some(x => x !== g);
  if (!wrong(reply)) return reply;
  const out = parts(reply).map(s => (!wrong(s) ? s
    : s.replace(/(?<!\p{L})(ти|ты)\s+не\s+(?:(зобов[’'`ʼ]язан(?:а|ий))|обязана?)(?!\p{L})/giu, (m, a, uk) => cap(a, uk ? 'не обовʼязково' : 'не обязательно'))
      .replace(/(?<!\p{L})(?:(ти)\s+|(?<=що\s+))(?:зміг|змогла|встиг|встигла|зумів|зуміла)\s+(?=\p{L}+ти(?:ся|сь)?(?!\p{L}))/giu, (m, a) => cap(a, 'вдалося '))
      .replace(/(?<!\p{L})(?:(ты)\s+|(?<=что\s+))(?:смог|смогла|успел|успела|сумел|сумела)\s+(?=\p{L}+(?:ть|ти|чь)(?:ся)?(?!\p{L}))/giu, (m, a) => cap(a, 'получилось '))))
    .filter(s => !wrong(s)).join('').trim();
  return /\p{L}/u.test(out) ? out : null;
}

// ШІ називає зроблене іменником («Прибирання в кімнаті», «Куртка в химчистке»), хоч людина сама сказала «прибрав у кімнаті», «отнёс куртку» —
// тоді беремо її слова: шматок розповіді з її дієсловом, де є всі слова назви, а перше або теж є, або одного кореня з дієсловом (коли збіглися два предмети, досить їх).
// shortcut: корінь — перші приголосні без закінчення й префікса; у сумніві лишаємо назву від ШІ
const PRE = ['пере', 'про', 'при', 'роз', 'раз', 'від', 'от', 'під', 'под', 'ви', 'вы', 'на', 'за', 'до', 'по', 'об', 'з', 'с', 'у'], END = /(?:ання|яння|ення|іння|ння|ття|ание|ение|тие|ок|ка|та|вся|вшись|лася|лась|лся|ла|в|л)$/u;
const roots = w => { const x = w.replace(END, ''); return [x, ...PRE.filter(p => x.startsWith(p)).map(p => x.slice(p.length))].map(y => y.replace(/[аеєиіїоуюяьыэё'ʼ]/g, '').slice(0, 2)).filter(Boolean); };
const same = (a, b) => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return n >= 3 && n >= Math.min(a.length, b.length) - 2; };
export function ownWords(task, text) {
  const [head, ...rest] = words(task), obj = rest.filter(x => x.length > 2);
  if (!head || !/^[а-яіїєґё]/.test(head) || isF(head) || isM(head)) return null;
  for (const bit of (text || '').split(/[.,!?;:…\n]+|(?<!\p{L})(?:і|й|та|а|але|и|но|потім|потом)(?!\p{L})/u)) {
    const l = words(bit), i = l.findIndex(x => isF(x) || isM(x)), after = l.slice(i + 1), has = x => after.some(y => same(x, y));
    if (i < 0 || after.length > 5 || l.slice(0, i).some(x => x === 'не' || x === 'ні') || !genderOf(bit) || !obj.every(has)) continue;
    if (!has(head) && obj.length < 2 && !(obj.length && roots(head).some(x => roots(l[i]).includes(x)))) continue;
    const said = bit.slice(bit.toLowerCase().indexOf(l[i])).trim(); return said[0].toUpperCase() + said.slice(1);
  }
  return null;
}
