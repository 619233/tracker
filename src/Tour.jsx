// Знайомство для новачка: напівпрозорий екран підсвічує частини «Сьогодні» по черзі, з короткою підказкою.
// Поки воно відкрите, натиснути щось під ним не можна. «Пропустити» — завжди можна; повторити — у «Профілі».
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from './i18n.js';

// [що підсвітити, ключ тексту]; null — картка посередині екрана, без підсвітки
const STEPS = [[null, 'tour_0'], ['.card.hero', 'tour_1'], ['nav.strip', 'tour_2'], ['.card.o2', 'tour_3'],
  ['.card.o3', 'tour_4'], ['.card.o4', 'tour_5'], ['nav.tabs .mic', 'tour_6'], ['nav.tabs', 'tour_7']];
const PAD = 6, GAP = 14, W = 320;

export function Tour({ onDone }) {
  const [i, setI] = useState(0), [r, setR] = useState(null), btn = useRef(), card = useRef();
  const [sel, key] = STEPS[i], last = i === STEPS.length - 1;
  // підсвітка стежить за елементом: прокрутити до нього, потім міряти (і при зміні розміру вікна)
  useLayoutEffect(() => {
    const el = sel && document.querySelector(sel);
    if (!el) { setR(null); return; }
    const big = el.getBoundingClientRect().height > innerHeight * 0.55;
    el.scrollIntoView({ block: big ? 'start' : 'center', behavior: 'smooth' });
    const m = () => setR(el.getBoundingClientRect());
    const tm = setTimeout(m, 380); m();
    addEventListener('resize', m); addEventListener('scroll', m, true);
    return () => { clearTimeout(tm); removeEventListener('resize', m); removeEventListener('scroll', m, true); };
  }, [i]);
  useEffect(() => { btn.current?.focus(); }, [i]);
  const next = () => (last ? onDone() : setI(i + 1));
  useEffect(() => {
    const f = e => { if (e.key === 'Escape') onDone(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft' && i) setI(i - 1); };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  });

  // де картка з текстом: під підсвіткою, над нею, а якщо місця нема ніде — внизу екрана
  const ch = card.current?.offsetHeight || 170, w = Math.min(W, innerWidth - 24);
  let pos = { left: (innerWidth - w) / 2, top: (innerHeight - ch) / 2 };
  if (r) {
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    if (r.bottom + PAD + GAP + ch < innerHeight - 8) pos = { left, top: r.bottom + PAD + GAP };
    else if (r.top - PAD - GAP - ch > 8) pos = { left, top: r.top - PAD - GAP - ch };
    else pos = { left, top: innerHeight - ch - 16 };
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
          {!last && <button class="skip" onClick={onDone}>{t('tour_skip')}</button>}
          {i > 0 && <button class="skip" onClick={() => setI(i - 1)}>{t('tour_back')}</button>}
          <button ref={btn} class="go" onClick={next}>{t(last ? 'tour_end' : i ? 'tour_next' : 'tour_start')}</button>
        </div>
      </div>
    </div>
  );
}
