// Віконце посередині екрана з двома кнопками (увійти, дозволити нагадування). Рідний <dialog>: фокус, Esc і затемнення — від браузера.
import { useEffect, useRef } from 'preact/hooks';

export function Ask({ title, text, yes, no, onYes, onNo }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} class="ask" aria-labelledby="ask-t" onCancel={e => { e.preventDefault(); onNo(); }} onClick={e => e.target === ref.current && onNo()}>
      <div class="ask-in"><h2 id="ask-t">{title}</h2><p>{text}</p>
        <button class="primary" onClick={onYes}>{yes}</button>
        <button class="ghost" onClick={onNo}>{no}</button></div>
    </dialog>
  );
}
