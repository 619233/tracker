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
const PAD = 6, GAP = 14, W = 320, WAIT = 1200;

export function Tour({ tab, setTab, onDone }) {
  const [i, setI] = useState(0), [r, setR] = useState(null), [ready, setReady] = useState(false), btn = useRef(), card = useRef();
  const [need, sels, key] = STEPS[i], last = i === STEPS.length - 1;
  // потрібна вкладка: перемикаємо, а міряємо вже після анімації переходу
  useEffect(() => { if (tab !== need) setTab(need); }, [i]);
  // підсвітка стежить за елементом: прокрутити до нього, потім міряти (і при зміні розміру вікна)
  useLayoutEffect(() => {
    if (tab !== need) { setR(null); return; }
    let el = null, m = () => el && setR(el.getBoundingClientRect());
    const tm = setTimeout(() => {
      el = sels.map(q => document.querySelector(q)).find(Boolean);
      if (!el) { setR(null); return; }
      el.scrollIntoView({ block: el.getBoundingClientRect().height > innerHeight * 0.55 ? 'start' : 'center', behavior: 'smooth' });
      m(); setTimeout(m, 380);
    }, 60);
    addEventListener('resize', m); addEventListener('scroll', m, true);
    return () => { clearTimeout(tm); removeEventListener('resize', m); removeEventListener('scroll', m, true); };
  }, [i, tab]);
  // «Далі» оживає не одразу — щоб людина встигла прочитати
  useEffect(() => { setReady(false); const tm = setTimeout(() => setReady(true), WAIT); return () => clearTimeout(tm); }, [i]);
  useEffect(() => { if (ready) btn.current?.focus(); }, [ready]);
  const next = () => ready && (last ? onDone() : setI(i + 1));
  useEffect(() => {
    const f = e => { if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft' && i) setI(i - 1); };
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
    <div class="tour" role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <div class="tour-hole" style={px(hole)} />
      <div class="tour-card" ref={card} style={px({ ...pos, width: w })}>
        <small>{i + 1} / {STEPS.length}</small>
        <b id="tour-t">{t(key + 't')}</b>
        <p>{t(key)}</p>
        <div class="acts">
          {i > 0 && <button class="skip" onClick={() => setI(i - 1)}>{t('tour_back')}</button>}
          <button ref={btn} class={`go ${ready ? '' : 'wait'}`} key={i} aria-disabled={!ready} onClick={next}>{t(last ? 'tour_end' : i ? 'tour_next' : 'tour_start')}</button>
        </div>
      </div>
    </div>
  );
}
