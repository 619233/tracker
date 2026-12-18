// Ефекти інтерфейсу з макета: мікроанімації «bump», вібрація, конфеті при закритті дня

// вібрація лише після справжнього дотику користувача (інакше Chrome пише помилку в консоль)
const vibrate = p => navigator.userActivation?.hasBeenActive !== false && navigator.vibrate?.(p);
export const buzz = () => vibrate(12);
// Захист кнопок-дзвіночків від випадкового дотику під час гортання: тап не рахується, якщо палець з'їхав,
// сторінка за цей час прокрутилась або дотик лише зупинив інерцію гортання (≤ 300 мс після прокрутки). Клавіатура (detail 0) і миша — завжди.
let lastScroll = 0, tg = null;
if (typeof window !== 'undefined') addEventListener('scroll', () => { lastScroll = Date.now(); }, { capture: true, passive: true });
export const settled = e => e.pointerType === 'mouse' || Date.now() - lastScroll > 300;   // екран стоїть: палець ліг не для того, щоб спинити гортання
const top = () => (document.getElementById('scroll')?.scrollTop || 0) + scrollY;
export const tapStart = e => { tg = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, s: top(), calm: Date.now() - lastScroll > 300 } : null; };   // мишу не чіпаємо: так випадково не гортають
export const tapOk = e => !e.detail || !tg || (tg.calm && Math.hypot(e.clientX - tg.x, e.clientY - tg.y) < 10 && Math.abs(top() - tg.s) < 6);
// лише конфеті й струс поважають системне «менше руху» (захист від запаморочення); решта анімацій — завжди
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Позначки «зіграти анімацію на щойно зміненому елементі» — застосовуються після перемальовування (flushBumps)
let queue = [];
export const bump = (sel, cls = 'bump') => queue.push([sel, cls]);
export function flushBumps() {
  const q = queue; queue = [];
  q.forEach(([sel, cls]) => document.querySelectorAll(sel).forEach(el => {
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);   // перезапуск анімації
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }));
}

// вітання за закритий день: кільце підстрибує, вібрація, струс екрана, конфеті з двох нижніх кутів
export function celebrate() {
  const ring = document.getElementById('heroRing');
  if (ring) { ring.classList.remove('pop'); void ring.offsetWidth; ring.classList.add('pop'); }
  vibrate([20, 90, 20]);
  if (calm()) return;
  const sc = document.getElementById('scroll'), app = document.getElementById('app');
  sc.classList.remove('shake'); void sc.offsetWidth; sc.classList.add('shake');
  const W = app.clientWidth, H = app.clientHeight;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['var(--acc)', 'var(--day)', 'color-mix(in srgb,var(--acc) 50%,#fff)', 'color-mix(in srgb,var(--day) 50%,#fff)'];
  // 44 частинки, повільний політ (≈3–3,8 с): спокійне свято, а не «вибух»
  for (let i = 0; i < 44; i++) {
    const p = document.createElement('i'), left = i % 2 === 0, x0 = left ? W * 0.08 : W * 0.92, y0 = H * 0.92;
    const w = 6 + Math.random() * 5, round = Math.random() < 0.3;
    p.style.cssText = `width:${w}px;height:${round ? w : w * 1.6}px;border-radius:${round ? '50%' : '2px'};background:${cols[i % 4]}`;
    const dir = left ? 1 : -1, vx = dir * (W * (0.15 + Math.random() * 0.6)), peak = H * (0.35 + Math.random() * 0.35), r = (Math.random() - 0.5) * 720;
    p.animate([
      { transform: `translate(${x0}px,${y0}px) rotate(0)`, opacity: 0 },
      { transform: `translate(${x0 + vx * 0.15}px,${y0 - peak * 0.4}px) rotate(${r * 0.1}deg)`, opacity: 1, offset: 0.08 },
      { transform: `translate(${x0 + vx * 0.6}px,${y0 - peak}px) rotate(${r * 0.4}deg)`, opacity: 1, offset: 0.35, easing: 'ease-in' },
      { transform: `translate(${x0 + vx}px,${y0 - peak + H * 0.7}px) rotate(${r}deg)`, opacity: 0 },
    ], { duration: 3000 + Math.random() * 800, delay: Math.random() * 250, easing: 'cubic-bezier(.2,.6,.35,1)', fill: 'both' });
    box.append(p);
  }
  app.append(box); setTimeout(() => box.remove(), 4200);
}
