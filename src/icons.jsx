import { clamp } from './calc.js';
import { sceneOf, sunMoon } from './decor.js';

// єдиний набір лінійних іконок (24×24, обведення) — з макета
const IC = {
  today: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /></>,
  week: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M8 2v4M16 2v4M3 10h18" /></>,
  bell: <><path d="M6 10a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 16 6 10Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>,
  habit: <><circle cx="12" cy="12" r="9" /><path d="M8 12.2l2.8 2.8L16 9.5" /></>,
  repeat: <><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></>,
  norm: <><path d="M4 7h9M19 7h1M4 17h2M12 17h8" /><circle cx="16" cy="7" r="2.6" /><circle cx="9" cy="17" r="2.6" /></>,
  look: <><path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.200-.5-1.500.4-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10Z" /><path d="M7.500 12h.01M9.500 7.800h.01M14.500 7.800h.01" stroke-width="2.600" /></>,
  flake: <path d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9.500 3.500 12 6l2.500-2.500M9.500 20.500 12 18l2.500 2.500" />,
  flower: <><circle cx="12" cy="12.5" r="2.6" /><circle cx="12" cy="6.6" r="3.1" /><circle cx="17.6" cy="10.7" r="3.1" /><circle cx="15.500" cy="17.300" r="3.1" /><circle cx="8.500" cy="17.300" r="3.1" /><circle cx="6.4" cy="10.7" r="3.1" /></>,
  leaf: <><path d="M11 20A7 7 0 0 1 9.800 6.100C15.500 5 17 4.480 19 2c1 2 2 4.180 2 8 0 5.500-4.780 10-10 10Z" /><path d="M2 21c0-3 1.850-5.360 5.080-6C9.500 14.520 12 13 13 12" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  set: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  send: <path d="M5 12h14M13 6l6 6-6 6" />,
  pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  vol: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></>,
  mute: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M22 9l-6 6M16 9l6 6" /></>,
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  prev: <path d="M15 18l-6-6 6-6" />,
  next: <path d="M9 18l6-6-6-6" />,
  year: <><path d="M3 20 9.5 9l3.5 6 2.5-4L21 20Z" /><path d="M9.5 9V3.5l4 1.8-4 1.8" /></>, // «Вершина»: гора з прапорцем
};

export const Icon = ({ n }) => <svg class="ic" viewBox="0 0 24 24" aria-hidden="true">{IC[n]}</svg>;

export const Check = () => (
  <svg viewBox="0 0 14 14"><path d="M3 7.5l2.6 2.6L11 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
);

// Кільце-«пончик»: отвір 68%, як у таблиці
export function Ring({ size, pct, color, label, fs }) {
  const w = size * 0.16, r = size / 2 - w / 2, c = 2 * Math.PI * r, p = clamp(pct, 0, 1), h = size / 2;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={h} cy={h} r={r} fill="none" stroke="var(--ring)" stroke-width={w} />
      {p > 0 && <circle cx={h} cy={h} r={r} fill="none" stroke={color} stroke-width={w} stroke-linecap="round"
        stroke-dasharray={`${c * p} ${c}`} transform={`rotate(-90 ${h} ${h})`} />}
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" fill="currentColor" font-weight="700" font-size={fs || size * 0.22}>{label}</text>
    </svg>
  );
}

// порожні екрани: сонце (у темній темі — місяць) над хвилею й чайки; у сезон чи свято — своя ілюстрація (decor.js); лише анімація, без тапів
const SUN = sunMoon(60, 34, 14, '<circle cx="60" cy="34" r="14" fill="color-mix(in srgb,var(--sun) 35%,transparent)" stroke="var(--sun)" stroke-width="2"/><path d="M60 10v-5M80 18l4-4M40 18l-4-4M88 34h5M32 34h-5" stroke="var(--sun)" stroke-width="2"/>');
export const EmptyArt = ({ title, sub }) => {
  const sc = sceneOf();
  return <div class="empty-state">
    {sc ? <svg viewBox="0 0 120 72" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round" dangerouslySetInnerHTML={{ __html: sc }} />
    : <svg viewBox="0 0 120 72" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g dangerouslySetInnerHTML={{ __html: SUN }} />
      <path d="M6 64c14-14 28-14 42-4s30 8 40-2 22-8 26 6" stroke="var(--acc)" stroke-width="2.5" fill="color-mix(in srgb,var(--acc) 12%,transparent)" />
      <path d="M86 22l4 3 4-3M98 28l3 2 3-2" stroke="var(--sub)" stroke-width="1.5" />
    </svg>}
    <b>{title}</b><span>{sub}</span>
  </div>;
};
