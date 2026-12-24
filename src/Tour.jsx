// Знайомство для новачка: напівпрозорий екран підсвічує частини «Сьогодні» по черзі, з короткою підказкою.
// Пропустити не можна, тап повз картку нічого не робить; «Далі» оживає через WAIT мс, щоб не протикати навмання.
// Повторити — у «Профілі».
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from './i18n.js';

// steps — кроки знайомства або «Що нового» (news.js): те саме, але коротко й можна пропустити
// [вкладка, що підсвітити (перше знайдене), ключ тексту]; [] — картка посередині, без підсвітки
// Лише головне: довгий показ зачитують і закривають, не почавши. Решту підкажуть підказки на вкладках (TIPS у App.jsx)
const STEPS = [['today', ['.card.hero'], 'tour_1'], ['week', ['.card.wrap', 'header.top'], 'tour_w'], ['set', ['.menu', 'header.top'], 'tour_p'], ['today', ['nav.tabs .mic'], 'tour_6']];
const GUEST = STEPS.with(-1, ['today', ['nav.tabs .mic'], 'tour_6g']);   // без входу мікрофон відкриває вікно входу — так і кажемо
const PAD = 10, EDGE = 4, GAP = 12, W = 320, WAIT = 900, FADE = 260, OUT = 900, VEIL = 650;

export function Tour({ tab, setTab, onDone, news, guest, steps = news || (guest ? GUEST : STEPS) }) {
  // i — куди йдемо, cur — що зараз показано. Перехід: картка тихо зникає → підсвітка перепливає → картка зʼявляється
  const [i, setI] = useState(0), [cur, setCur] = useState(0), [shown, setShown] = useState(false);
  const [r, setR] = useState(null), [ready, setReady] = useState(false), [out, setOut] = useState(false), [veil, setVeil] = useState(false), btn = useRef(), card = useRef();
  // кінець: усе плавно розчиняється, і лише тоді знайомство закривається — на початку «Сьогодні»
  const finish = () => { document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }); setShown(false); setOut(true); setTimeout(onDone, OUT); };
  const [need, sels, key] = steps[cur], last = cur === steps.length - 1;
  useEffect(() => {
    if (i === cur) return;
    setShown(false); const tm = setTimeout(() => setCur(i), FADE); return () => clearTimeout(tm);
  }, [i]);
  // інша вкладка: спершу затемнення густішає (вуаль), під ним тихо міняємо вкладку — без «знімка» й ривка
  useEffect(() => {
    if (tab === need) return;
    setVeil(true); const tm = setTimeout(() => { setTab(need); document.getElementById('scroll').scrollTop = 0; }, VEIL); return () => clearTimeout(tm);
  }, [cur]);
  // підсвітка стежить за елементом: прокрутити до нього, міряти, коли все вляглося — показати картку
  useLayoutEffect(() => {
    if (tab !== need) return;
    // рамка — навколо всіх знайдених частин разом
    let el = null, els = [];
    const m = () => {
      const b = els.map(e => e.getBoundingClientRect()).filter(x => x.width); if (!b.length) return;
      const left = Math.min(...b.map(x => x.left)), top = Math.min(...b.map(x => x.top)), right = Math.max(...b.map(x => x.right)), bottom = Math.max(...b.map(x => x.bottom));
      setR({ left, top, right, bottom, width: right - left, height: bottom - top });
    };
    // картка доїхала на місце або змінила розмір (дані з хмари, шрифт) — рамка за нею
    const ro = new ResizeObserver(m);
    const t1 = setTimeout(() => {
      els = sels.map(q => [...document.querySelectorAll(q)]).find(l => l.length) || []; el = els[0];
      if (!el) { setR(null); return; }
      els.forEach(e => ro.observe(e));
      // під вуаллю прокручуємо миттєво — однаково не видно; без вуалі — плавно
      el.scrollIntoView({ block: els.at(-1).getBoundingClientRect().bottom - el.getBoundingClientRect().top > innerHeight * 0.55 ? 'start' : 'center', behavior: veil ? 'instant' : 'smooth' });
      m();
    }, 60);
    // перший крок — чекаємо, поки затемнення плавно наросте
    const t2 = setTimeout(() => { m(); setVeil(false); setShown(true); }, sels.length ? (veil ? 300 : 650) : cur ? 300 : 550);
    addEventListener('resize', m); addEventListener('scroll', m, true); addEventListener('animationend', m, true);
    return () => { clearTimeout(t1); clearTimeout(t2); removeEventListener('resize', m); removeEventListener('scroll', m, true); removeEventListener('animationend', m, true); ro.disconnect(); };
  }, [cur, tab]);
  // «Далі» спрацьовує не одразу (щоб устигнути прочитати), але виглядає так само — без миготіння
  useEffect(() => { setReady(false); if (!shown) return; const tm = setTimeout(() => setReady(true), news ? 0 : WAIT); return () => clearTimeout(tm); }, [shown]);
  useEffect(() => { if (shown) btn.current?.focus({ preventScroll: true }); }, [shown]);
  const next = () => ready && !out && i === cur && (last ? finish() : setI(cur + 1));
  const back = () => shown && cur > 0 && setI(cur - 1);
  useEffect(() => {
    const f = e => { if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft') back(); };
    addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true);
  });

  // де картка з текстом: під підсвіткою, над нею, а якщо місця нема ніде — внизу екрана
  const ch = card.current?.offsetHeight || 170, w = Math.min(W, innerWidth - 24);
  let pos = { left: (innerWidth - w) / 2, top: (innerHeight - ch) / 2 };
  if (r) {
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    if (r.bottom + PAD + GAP + ch < innerHeight - 8) pos = { left, top: r.bottom + PAD + GAP };
    else if (r.top - PAD - GAP - ch > 8) pos = { left, top: r.top - PAD - GAP - ch };
    else {
      // висока частина (вища за екран): на ПК — поруч збоку, на телефоні — внизу екрана
      const top = Math.min(Math.max(12, r.top), innerHeight - ch - 16);
      if (r.right + PAD + GAP + w < innerWidth - 8) pos = { left: r.right + PAD + GAP, top };
      else if (r.left - PAD - GAP - w > 8) pos = { left: r.left - PAD - GAP - w, top };
      else pos = { left, top: innerHeight - ch - 16 };
    }
  }
  // з боків рамка не вилазить за екран: лінію видно з усіх чотирьох сторін
  const x0 = r && Math.max(EDGE, r.left - PAD), hole = r ? { left: x0, top: r.top - PAD, width: Math.min(innerWidth - EDGE, r.right + PAD) - x0, height: r.height + 2 * PAD }
    : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };

  // Preact 11 не додає «px» до чисел у style — додаємо самі
  const px = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v) + 'px']));
  return (
    <div class={`tour ${out ? 'out' : ''} ${veil ? 'veil' : ''}`} role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <div class={`tour-hole ${r ? 'on' : ''}`} style={px(hole)} />
      <div class={`tour-card ${shown ? 'on' : ''}`} ref={card} style={px({ ...pos, width: w })}>
        <small>{news && t('news') + ' · '}{cur + 1} / {steps.length}</small>
        {Array.isArray(key)   // давніші оновлення — лише назви
          ? <div><b id="tour-t">{t('news_more')}</b><ul>{key.slice(0, 6).map(k => <li key={k}>{t(k + 't')}</li>)}{key.length > 6 && <li>{t('news_rest', key.length - 6)}</li>}</ul></div>
          : <div><b id="tour-t">{t(key + 't')}</b><p>{t(key)}</p></div>}
        <div class="acts">
          {news ? !last && <button class="skip" onClick={finish}>{t('news_skip')}</button> : cur > 0 && <button class="skip" onClick={back}>{t('tour_back')}</button>}
          <button ref={btn} class="go" aria-disabled={!ready} onClick={next}>{t(last ? (news ? 'got_it' : 'tour_end') : 'tour_next')}</button>
        </div>
      </div>
    </div>
  );
}
