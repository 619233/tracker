// Знайомство для новачка: напівпрозорий екран підсвічує частини «Сьогодні» по черзі, з короткою підказкою.
// Пропустити не можна, тап повз картку нічого не робить; «Далі» оживає через WAIT мс, щоб не протикати навмання.
// Повторити — у «Профілі».
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from './i18n.js';

// [вкладка, що підсвітити (перше знайдене), ключ тексту]; [] — картка посередині, без підсвітки
const STEPS = [['today', [], 'tour_0'], ['today', ['.card.hero'], 'tour_1'], ['today', ['nav.strip'], 'tour_2'],
  ['today', ['.card.o2'], 'tour_3'], ['today', ['.card.o3'], 'tour_4'], ['today', ['.card.o4'], 'tour_5'],
  ['today', ['nav.tabs .mic'], 'tour_6'], ['week', ['.card.wrap', 'header.top'], 'tour_w'],
  ['year', ['.card.o1', 'header.top'], 'tour_y'], ['set', ['#habits', 'header.top'], 'tour_p'], ['today', [], 'tour_7']];
const PAD = 6, GAP = 14, W = 320, WAIT = 900, FADE = 260, OUT = 1200, VEIL = 650;

export function Tour({ tab, setTab, onDone }) {
  // i — куди йдемо, cur — що зараз показано. Перехід: картка тихо зникає → підсвітка перепливає → картка зʼявляється
  const [i, setI] = useState(0), [cur, setCur] = useState(0), [shown, setShown] = useState(false);
  const [r, setR] = useState(null), [ready, setReady] = useState(false), [out, setOut] = useState(false), [veil, setVeil] = useState(false), btn = useRef(), card = useRef();
  // кінець: усе плавно розчиняється, і лише тоді знайомство закривається — на початку «Сьогодні»
  const finish = () => { document.getElementById('scroll').scrollTo({ top: 0, behavior: 'smooth' }); setShown(false); setOut(true); setTimeout(onDone, OUT); };
  const [need, sels, key] = STEPS[cur], last = cur === STEPS.length - 1;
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
    let el = null, m = () => el && setR(el.getBoundingClientRect());
    const t1 = setTimeout(() => {
      el = sels.map(q => document.querySelector(q)).find(Boolean);
      if (!el) { setR(null); return; }
      // під вуаллю прокручуємо миттєво — однаково не видно; без вуалі — плавно
      el.scrollIntoView({ block: el.getBoundingClientRect().height > innerHeight * 0.55 ? 'start' : 'center', behavior: veil ? 'instant' : 'smooth' });
      m();
    }, 60);
    // перший крок — чекаємо, поки затемнення плавно наросте
    const t2 = setTimeout(() => { m(); setVeil(false); setShown(true); }, sels.length ? (veil ? 300 : 650) : cur ? 300 : 550);
    addEventListener('resize', m); addEventListener('scroll', m, true);
    return () => { clearTimeout(t1); clearTimeout(t2); removeEventListener('resize', m); removeEventListener('scroll', m, true); };
  }, [cur, tab]);
  // «Далі» спрацьовує не одразу (щоб устигнути прочитати), але виглядає так само — без миготіння
  useEffect(() => { setReady(false); if (!shown) return; const tm = setTimeout(() => setReady(true), WAIT); return () => clearTimeout(tm); }, [shown]);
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
  const hole = r ? { left: r.left - PAD, top: r.top - PAD, width: r.width + 2 * PAD, height: r.height + 2 * PAD }
    : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };

  // Preact 11 не додає «px» до чисел у style — додаємо самі
  const px = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v) + 'px']));
  return (
    <div class={`tour ${out ? 'out' : ''} ${veil ? 'veil' : ''}`} role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <div class="tour-hole" style={px(hole)} />
      <div class={`tour-card ${shown ? 'on' : ''}`} ref={card} style={px({ ...pos, width: w })}>
        <small>{cur + 1} / {STEPS.length}</small>
        <b id="tour-t">{t(key + 't')}</b>
        <p>{t(key)}</p>
        <div class="acts">
          {cur > 0 && <button class="skip" onClick={back}>{t('tour_back')}</button>}
          <button ref={btn} class="go" aria-disabled={!ready} onClick={next}>{t(last ? 'tour_end' : cur ? 'tour_next' : 'tour_start')}</button>
        </div>
      </div>
    </div>
  );
}
