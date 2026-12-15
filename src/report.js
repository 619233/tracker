// «Завантажити мої дані»: усі записи однією сторінкою, яку відкриває будь-який браузер (і можна надрукувати чи зберегти як PDF).
import { parseIso, addDays, isoDate } from './calc.js';
import { t, tl, locale, EMO_KEYS } from './i18n.js';
import { fmt, MOOD, WELL, ENERGY } from './State.jsx';

// текст людини вставляємо лише так: «<» у задачі не має стати розміткою
const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const date = (iso, o) => parseIso(iso).toLocaleDateString(locale(), o);
const DM = { day: 'numeric', month: 'long' }, MY = { month: 'long', year: 'numeric' };
const list = a => (a?.length ? `<ul>${a.map(x => `<li${x.done ? ' class="ok"' : ''}>${x.done ? '✓' : '○'} ${esc(x.text)}</li>`).join('')}</ul>` : '');
const newest = o => Object.entries(o || {}).sort(([a], [b]) => (a < b ? 1 : -1));

function dayHtml(d, H) {
  const m = [];
  if (d.sleep != null) m.push([t('sleep'), fmt(d.sleep) + t('u_h')]);
  if (d.water != null) m.push([t('water'), fmt(d.water) + t('u_l')]);
  if (d.stress != null) m.push([t('stress'), d.stress + ' / 10']);
  if (d.energy != null) m.push([t('energy'), `${d.energy} / 5 ${ENERGY[5 - d.energy] || ''}`]);
  if (d.mood != null) m.push([t('mood'), `${MOOD[d.mood]} ${tl('mood')[d.mood]}`]);
  if (d.well != null) m.push([t('well'), `${WELL[d.well]} ${tl('well')[d.well]}`]);
  if (d.emo?.length) m.push([t('rep_emo'), d.emo.map(e => tl('emo')[EMO_KEYS.indexOf(e)] || e).join(', ')]);
  const done = H.filter(h => d.habits?.[h.id]).map(h => `${h.e} ${h.n}`);
  if (done.length) m.push([t('habits'), done.join(', ')]);
  return (m.length ? `<p>${m.map(([k, v]) => `<span><i>${esc(k)}:</i> ${esc(v)}</span>`).join(' ')}</p>` : '') + list(d.tasks)
    + (d.thought?.trim() ? `<blockquote>${esc(d.thought)}</blockquote>` : '');
}

export function reportHtml(s) {
  const st = s.settings, goals = { y: '', m: '', w: '' };
  for (const [k, g] of newest(s.weeks)) {
    const add = (f, title, items) => { if (items?.length) goals[f] += `<article><h3>${esc(title)}</h3>${list(items)}</article>`; };
    add('y', t('year_goals', k.slice(0, 4)), g.ygoals);
    add('m', date(k, MY), g.mgoals);
    add('w', `${date(k, DM)} – ${date(addDays(k, 6), { ...DM, year: 'numeric' })}`, g.goals);
  }
  let days = '', month = '';
  for (const [k, d] of newest(s.days)) {
    const body = dayHtml(d, st.habits); if (!body) continue;
    if (k.slice(0, 7) !== month) { month = k.slice(0, 7); days += `<h2>${esc(date(k, MY))}</h2>`; }
    days += `<article><h3>${esc(date(k, { weekday: 'long', ...DM }))}</h3>${body}</article>`;
  }
  const all = goals.y + goals.m + goals.w, li = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const set = `<article><h3>${t('habits')}</h3>${li(st.habits.map(h => `${h.e} ${h.n}`))}</article>`
    + (st.regular.length ? `<article><h3>${t('s_regular')}</h3>${li(st.regular.map(r => `${tl('short')[r.wd]} — ${r.text}`))}</article>` : '')
    + `<article><h3>${t('norms')}</h3>${li([`${t('sleep')}: ${fmt(st.norm.sleep)}${t('u_h')}`, `${t('water')}: ${fmt(st.norm.water)}${t('u_l')}`, `${t('stress')}: ${st.norm.stress} / 10`])}</article>`;
  return `<!doctype html><html lang="${st.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t('rep_t')}</title><style>
:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px 16px}
h1{margin:0}h2{margin:36px 0 12px;font-size:22px}h2::first-letter,h3::first-letter{text-transform:uppercase}h3{margin:0 0 6px;font-size:16px}
article{border:1px solid #8884;border-radius:14px;padding:12px 16px;margin:10px 0;break-inside:avoid;overflow-wrap:anywhere}
p{margin:0 0 6px}p span{display:inline-block;margin-right:14px}i{font-style:normal;opacity:.65}ul{list-style:none;margin:0;padding:0}.ok{opacity:.7}
blockquote{margin:8px 0 0;padding-left:12px;border-left:3px solid #8888;white-space:pre-wrap}small{opacity:.65}
</style></head><body><h1>${t('rep_t')}</h1><small>${esc(date(isoDate(new Date()), { ...DM, year: 'numeric' }))}</small>
${days || `<p>${t('rep_none')}</p>`}${all ? `<h2>${t('goals_short')}</h2>${all}` : ''}<h2>${t('rep_set')}</h2>${set}</body></html>`;
}
