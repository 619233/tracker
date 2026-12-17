// Повзунок, який не змінити ненароком, гортаючи екран.
// Палець: значення рухає лише сам кружечок і лише вбік, на відстань руху (доріжка й короткий дотик нічого не міняють).
// Миша: як звичайно — клік по доріжці й перетягування. Клавіатура й TalkBack / VoiceOver працюють із самим input.
import { useRef } from 'preact/hooks';

const R = 13, NEAR = 26, SLOP = 6;   // радіус кружечка; як далеко від його центра ще можна взятися; з якого руху тягнемо

export function Range({ min, max, step, value, label, color, set }) {
  const g = useRef(null), box = useRef(), input = useRef();
  const put = v => { const n = min + Math.round((Math.max(min, Math.min(max, v)) - min) / step) * step; if (n !== g.current.last) { g.current.last = n; set(n); } };
  const geo = () => { const r = box.current.getBoundingClientRect(), w = r.width - 2 * R; return { w, x0: r.left + R, thumb: r.left + R + w * (value - min) / (max - min) }; };
  const down = e => {
    if (e.button > 0 || !e.isPrimary) return;
    const { w, x0, thumb } = geo(), mouse = e.pointerType === 'mouse';
    if (!mouse && Math.abs(e.clientX - thumb) > NEAR) {   // не кружечок: він коротко підстрибує — підказка, за що тягнути
      g.current = { tap: true, x: e.clientX, y: e.clientY }; return;
    }
    e.stopPropagation();   // інакше рух кружечка ще й гортав би день (App.jsx)
    g.current = { mouse, on: mouse, x: e.clientX, y: e.clientY, from: value, w, last: mouse ? value : null };
    if (mouse) { box.current.setPointerCapture(e.pointerId); input.current.focus({ preventScroll: true }); e.preventDefault(); g.current.from = min + (e.clientX - x0) / w * (max - min); put(g.current.from); }
  };
  const move = e => {
    const d = g.current; if (!d || d.tap) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (Math.abs(dx) <= Math.abs(dy)) { g.current = null; return; }   // рух угору чи вниз — це гортання
      d.on = true; d.x += Math.sign(dx) * SLOP; box.current.setPointerCapture(e.pointerId);
    }
    put(d.from + (e.clientX - d.x) / d.w * (max - min));
  };
  const up = e => {
    const d = g.current; g.current = null;
    if (d?.tap && Math.hypot(e.clientX - d.x, e.clientY - d.y) < SLOP) { const c = box.current.classList; c.remove('hint'); void box.current.offsetWidth; c.add('hint'); }
  };
  return (
    <div class="rng" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { g.current = null; }}>
      <input ref={input} type="range" min={min} max={max} step={step} value={value} aria-label={label} style={{ '--p': (value - min) / (max - min) * 100 + '%', '--c': color }}
        onInput={e => set(+e.currentTarget.value)} />
    </div>
  );
}
