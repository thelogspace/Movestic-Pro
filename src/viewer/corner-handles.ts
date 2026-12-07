import { $ } from '../core/dom';
import { IDX, S, invalidate } from '../core/state';
import { clamp } from '../core/math';
import { commit } from '../graph/history';
import { syncRow } from '../editor/panel';
import { PIN_KEYS } from '../nodes/effects/corner-pin';

/**
 * Köşe Sabitle tutamaçları: modül seçiliyken önizlemenin üstünde 4 sürüklenebilir nokta ve aralarında çizgi.
 * Önizleme tuvali object-fit: contain ile çizildiğinden görüntü alanı en-boy oranından hesaplanır.
 * Katman sayfanın üstünde sabittir (önizlemenin yuvarlak köşeleri tutamaçları kırpmasın; tam ekranda da çalışır).
 * Konumlar her karede güncellenir (alt sayfa / tam ekran geçişlerinde kaymaz); yalnız modül seçiliyken çalışır.
 */
let box: HTMLDivElement | null = null;
let raf = 0;
let drag = -1;

export function area(): DOMRect {
  const r = $('#glc').getBoundingClientRect();
  const ar = S.W / S.H;
  let w = r.width;
  let h = r.height;
  if (w / h > ar) w = h * ar;
  else h = w / ar;
  return new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
}

function build(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'pins';
  el.innerHTML =
    '<svg><polygon/></svg>' +
    [0, 1, 2, 3].map((i) => `<button type="button" data-i="${i}" aria-label="${i + 1}"></button>`).join('');
  el.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-i]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    drag = Number(b.dataset.i);
    b.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    const n = S.sel ? IDX.byId.get(S.sel) : undefined;
    if (drag < 0 || !n) return;
    const a = area();
    const kx = PIN_KEYS[drag * 2] ?? 'k1x';
    const ky = PIN_KEYS[drag * 2 + 1] ?? 'k1y';
    n.p[kx] = Math.round(clamp((e.clientX - a.left) / a.width, -0.5, 1.5) * 1000) / 1000;
    n.p[ky] = Math.round(clamp(1 - (e.clientY - a.top) / a.height, -0.5, 1.5) * 1000) / 1000;
    syncRow(n, kx);
    syncRow(n, ky);
    invalidate();
  });
  const end = () => {
    if (drag < 0) return;
    drag = -1;
    commit();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  document.body.appendChild(el);
  return el;
}

function place(): void {
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  // Öğren / galeri / dışa aktarma gibi tam ekran pencereler açıkken tutamaçlar gizlenir
  const modal = document.querySelector('#learn:not([hidden]),#gal:not([hidden]),#exp:not([hidden]),#pk:not([hidden])');
  if (!box || !n || n.type !== 'kose') return stop();
  box.hidden = !!modal;
  const a = area();
  const pts: string[] = [];
  box.querySelectorAll<HTMLElement>('button').forEach((b, i) => {
    const x = a.left + (Number(n.p[PIN_KEYS[i * 2] ?? '']) || 0) * a.width;
    const y = a.top + (1 - (Number(n.p[PIN_KEYS[i * 2 + 1] ?? '']) || 0)) * a.height;
    b.style.transform = `translate(${x}px,${y}px)`;
    pts.push(`${x},${y}`);
  });
  box.querySelector('polygon')?.setAttribute('points', pts.join(' '));
  raf = requestAnimationFrame(place);
}

function stop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  if (box) box.hidden = true;
}

/** Seçim değişince çağrılır: Köşe Sabitle seçiliyse tutamaçları gösterir. */
export function syncPins(): void {
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  if (!n || n.type !== 'kose') return stop();
  box ??= build();
  box.hidden = false;
  if (!raf) raf = requestAnimationFrame(place);
}
