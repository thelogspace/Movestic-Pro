import { $, esc } from '../core/dom';

let timer = 0;

/** Alt kısımda kısa bildirim; isteğe bağlı tek eylem düğmesi (ör. Geri al). */
export function toast(msg: string, actionLabel?: string | null, action?: (() => void) | null, ms = 2800): void {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (actionLabel ? `<button type="button">${esc(actionLabel)}</button>` : '');
  el.hidden = false;
  const b = el.querySelector('button');
  if (b)
    b.onclick = () => {
      el.hidden = true;
      action?.();
    };
  clearTimeout(timer);
  timer = window.setTimeout(() => (el.hidden = true), ms);
}
