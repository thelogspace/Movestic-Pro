import { $, esc } from '../core/dom';
import { clamp } from '../core/math';
import { IC } from './icons';

export interface PopItem {
  label?: string;
  sub?: string;
  sep?: string;
  /** simge adı (icons.ts) */
  ic?: keyof typeof IC;
  /** yıkıcı iş (sil): kırmızı */
  danger?: boolean;
  act?: () => void;
}

const pop = () => $('#pop');

/** Konumlu açılır menü (ayırıcılar ve alt açıklamalarla). */
export function openPop(x: number, y: number, title: string, items: PopItem[]): void {
  const el = pop();
  el.innerHTML =
    (title ? `<div class="poph">${esc(title)}</div>` : '') +
    items
      .map((it, i) =>
        it.sep
          ? `<div class="popsep">${esc(it.sep)}</div>`
          : `<button type="button" data-i="${i}"${it.danger ? ' class="danger"' : ''}>${it.ic ? `<span class="pic">${IC[it.ic]}</span>` : ''}<span class="ptx"><b>${esc(it.label ?? '')}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></button>`,
      )
      .join('');
  el.classList.toggle(
    'icons',
    items.some((it) => it.ic),
  );
  el.hidden = false;
  el.classList.remove('in');
  void el.offsetWidth; // giriş geçişi her açılışta yeniden oynar
  el.classList.add('in');
  const r = el.getBoundingClientRect();
  el.style.left = clamp(x, 8, innerWidth - r.width - 8) + 'px';
  el.style.top = clamp(y, 8, innerHeight - r.height - 8) + 'px';
  el.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-i]');
    if (!b) return;
    const it = items[Number(b.dataset.i)];
    closePop();
    it?.act?.();
  };
}

export function closePop(): void {
  pop().hidden = true;
}
export const popOpen = (): boolean => !pop().hidden;

export function initPopover(): void {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const t = e.target as HTMLElement;
      if (popOpen() && !pop().contains(t) && !t.closest('[data-pop]')) closePop();
    },
    true,
  );
}
