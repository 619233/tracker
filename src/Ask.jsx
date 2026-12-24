// Віконце посередині екрана: «увійди» і «як дозволити сповіщення» (arrow — стрілка на значок біля адреси сайту). Рідний <dialog>: фокус, Esc і затемнення — від браузера.
import { useEffect, useRef } from 'preact/hooks';

export function Ask({ title, text, yes, no, onYes, onNo, arrow, children }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); ref.current.scrollTop = 0; }, []);
  return (
    <dialog ref={ref} class={arrow ? 'ask still' : 'ask'} aria-labelledby="ask-t" onCancel={e => { e.preventDefault(); onNo(); }} onClick={e => e.target === ref.current && onNo()}>
      {arrow && <span class="ask-arrow" aria-hidden="true">↑</span>}
      <div class="ask-in"><h2 id="ask-t">{title}</h2><p>{text}</p>{children}
        <button class="primary" onClick={onYes}>{yes}</button>
        {no && <button class="ghost" onClick={onNo}>{no}</button>}</div>
    </dialog>
  );
}
