// Текст рядка, який можна виправити: дотик — і він стає полем. Enter або дотик поза полем зберігає, Escape скасовує.
// Утримання, як і раніше, перетягує рядок (App.jsx).
import { options } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { t } from './i18n.js';
import { tapStart, tapOk } from './fx.js';

export function EditText({ text, set }) {
  const [on, setOn] = useState(false), input = useRef(), off = useRef(false);
  const open = () => {
    // малюємо поле одразу, а не наступним кроком: iPhone відкриває клавіатуру, лише коли фокус стався в самому дотику
    const was = options.debounceRendering; options.debounceRendering = f => f(); setOn(true); options.debounceRendering = was;
    off.current = false; input.current?.focus();
  };
  const save = e => { const v = e.currentTarget.value.trim(); setOn(false); if (!off.current && v && v !== text) set(v); };
  return on
    ? <input ref={input} class="txt" defaultValue={text} maxLength={200} aria-label={t('edit_x', text)} autocomplete="off" enterkeyhint="done" onBlur={save}
        onKeyDown={e => { if (e.key === 'Escape') off.current = true; if (e.key === 'Escape' || (e.key === 'Enter' && !e.isComposing)) e.currentTarget.blur(); e.stopPropagation(); }} />
    : <span class="txt" role="button" tabIndex={0} aria-label={t('edit_x', text)} onPointerDown={tapStart} onClick={e => tapOk(e) && open()} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); open(); } }}>{text}</span>;
}
