import { IDX, S, invalidate } from '../core/state';
import { commit } from '../graph/history';
import type { GraphNode } from '../core/types';
import { area } from './corner-handles';
import { gridOf, ptsStr, warpAt, MASK_MAX, type P2 } from '../nodes/mapping/warp-math';
import { warpN } from '../nodes/mapping/mesh-warp';
import { maskPoints } from '../nodes/mapping/poly-mask';

/**
 * Izgara Bükme ve Çokgen Maske noktaları: modül seçiliyken önizlemenin üstünde sürüklenir.
 * Sürükleme göreli (dokunulan yer noktanın tam üstü olmasa da zıplamaz).
 * Maske: kenar ortasındaki küçük noktaya dokun → yeni nokta (hemen sürüklenebilir); noktaya çift dokun → sil.
 */
let box: HTMLDivElement | null = null;
let raf = 0;
let drag: { i: number; fx: number; fy: number; p: P2; moved: boolean } | null = null;
let lastTap = { i: -1, at: 0 };

const MODAL = '#learn:not([hidden]),#gal:not([hidden]),#exp:not([hidden]),#pk:not([hidden])';
const TYPES = new Set(['izgarab', 'cokmaske']);

function cur(): GraphNode | null {
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  return n && TYPES.has(n.type) ? n : null;
}
const pointsOf = (n: GraphNode): P2[] => (n.type === 'izgarab' ? gridOf(n.p.pts, warpN(n.p)) : maskPoints(n.p.pts));

function build(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'ptsed';
  el.innerHTML = '<svg></svg>';
  el.addEventListener('pointerdown', (e) => {
    const n = cur();
    const h = (e.target as Element).closest<SVGElement>('[data-i],[data-mid]');
    if (!n || !h) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* eğitimin yapay işaretçisi: yakalama gerekmez */
    }
    const pts = pointsOf(n);
    let i = Number(h.dataset.i ?? -1);
    if (h.dataset.mid !== undefined && pts.length < MASK_MAX) {
      // kenar ortası: yeni nokta eklenir ve sürüklenir
      const k = Number(h.dataset.mid);
      const a = pts[k] as P2;
      const b = pts[(k + 1) % pts.length] as P2;
      pts.splice(k + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      n.p.pts = ptsStr(pts);
      i = k + 1;
    }
    const p = pts[i];
    if (!p) return;
    drag = { i, fx: e.clientX, fy: e.clientY, p: [...p], moved: h.dataset.mid !== undefined };
  });
  el.addEventListener('pointermove', (e) => {
    const n = cur();
    if (!drag || !n) return;
    const a = area();
    const pts = pointsOf(n);
    if (!pts[drag.i]) return;
    const dx = (e.clientX - drag.fx) / a.width;
    const dy = -(e.clientY - drag.fy) / a.height;
    if (Math.abs(dx) + Math.abs(dy) > 0.002) drag.moved = true;
    pts[drag.i] = [Math.min(1.5, Math.max(-0.5, drag.p[0] + dx)), Math.min(1.5, Math.max(-0.5, drag.p[1] + dy))];
    n.p.pts = ptsStr(pts);
    invalidate();
  });
  const end = () => {
    const d = drag;
    drag = null;
    const n = cur();
    if (!d || !n) return;
    if (d.moved) return commit();
    const now = performance.now();
    if (n.type === 'cokmaske' && lastTap.i === d.i && now - lastTap.at < 350) {
      const pts = pointsOf(n);
      if (pts.length > 3) {
        pts.splice(d.i, 1);
        n.p.pts = ptsStr(pts);
        commit();
        invalidate();
      }
      lastTap = { i: -1, at: 0 };
    } else lastTap = { i: d.i, at: now };
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  document.body.appendChild(el);
  return el;
}

function place(): void {
  const n = cur();
  const svg = box?.querySelector('svg');
  if (!box || !svg || !n) return stop();
  box.hidden = !!document.querySelector(MODAL);
  const a = area();
  const X = (p: P2) => `${(a.left + p[0] * a.width).toFixed(1)},${(a.top + (1 - p[1]) * a.height).toFixed(1)}`;
  const pts = pointsOf(n);
  let h = '';
  if (n.type === 'izgarab') {
    const N0 = warpN(n.p);
    const smooth = !!Number(n.p.yumusak);
    const line = (f: (t: number) => P2) => {
      const s: string[] = [];
      for (let k = 0; k <= 24; k++) s.push(X(f(k / 24)));
      return `<polyline points="${s.join(' ')}"/>`;
    };
    for (let j = 0; j < N0; j++) h += line((t) => warpAt(pts, N0, t, j / (N0 - 1), smooth));
    for (let i = 0; i < N0; i++) h += line((t) => warpAt(pts, N0, i / (N0 - 1), t, smooth));
  } else {
    h += `<polygon points="${pts.map(X).join(' ')}"/>`;
    if (pts.length < MASK_MAX)
      pts.forEach((p, k) => {
        const q = pts[(k + 1) % pts.length] as P2;
        const [x, y] = X([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]).split(',');
        h += `<circle class="mid" data-mid="${k}" cx="${x}" cy="${y}" r="7"/>`;
      });
  }
  pts.forEach((p, i) => {
    const [x, y] = X(p).split(',');
    h += `<circle class="pt${drag?.i === i ? ' on' : ''}" data-i="${i}" cx="${x}" cy="${y}" r="11"/>`;
  });
  svg.innerHTML = h;
  raf = requestAnimationFrame(place);
}

function stop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  drag = null;
  if (box) box.hidden = true;
}

/** Seçim değişince çağrılır. */
export function syncPointHandles(): void {
  if (!cur()) return stop();
  box ??= build();
  box.hidden = false;
  if (!raf) raf = requestAnimationFrame(place);
}
