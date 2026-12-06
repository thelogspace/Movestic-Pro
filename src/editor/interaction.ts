import { $, isMobile } from '../core/dom';
import { clamp } from '../core/math';
import { t } from '../core/i18n';
import { G, IDX, S, invalidate } from '../core/state';
import type { GraphNode, PortType } from '../core/types';
import { defOf } from '../graph/defs';
import { connect, removeWire } from '../graph/model';
import { commit, undo } from '../graph/history';
import { GR, applyView, drawWires, portPos, posNode, toWorld, zoomAt } from './node-view';
import { portName } from './labels';
import { closePop } from './popover';
import { toast } from './toast';
import { openPicker } from './picker';
import { renderPanel, select, syncRow } from './panel';
import { tryConnect } from './actions';

type Drag =
  | { kind: 'pan'; sx: number; sy: number; moved: boolean; vx: number; vy: number }
  | { kind: 'node'; sx: number; sy: number; moved: boolean; n: GraphNode; ox: number; oy: number }
  | { kind: 'wtap'; sx: number; sy: number; moved: boolean; w: number }
  | { kind: 'conn'; sx: number; sy: number; moved: boolean; dir: 'out'; src: string; det?: boolean }
  | { kind: 'connIn'; sx: number; sy: number; moved: boolean; dst: string; i: number }
  | { kind: 'pinch'; d0: number; z0: number; cx: number; cy: number; vx: number; vy: number };

const PT = new Map<number, { x: number; y: number }>();
let D: Drag | null = null;
let longTimer = 0;
let lastTap = 0;
let ltx = 0;
let lty = 0;
let tapConnect: string | null = null;
let hotEl: HTMLElement | null = null;

const tmp = () => $<SVGPathElement>('#tmpw' as string);

/** Sürüklenen bağlantının türü: uyumlu bağlantı noktaları vurgulanır, diğerleri soluklaşır. */
function markType(tp: PortType | null, dir: 'out' | 'in' = 'out'): void {
  const b = document.body.dataset;
  if (tp) {
    b.ct = tp;
    b.cdir = dir;
  } else {
    delete b.ct;
    delete b.cdir;
  }
}
const outType = (id: string): PortType | null => {
  const n = IDX.byId.get(id);
  return n ? ((defOf(n.type).out ?? null) as PortType | null) : null;
};
function startTemp(tp: PortType | null = null, dir: 'out' | 'in' = 'out'): void {
  document.body.classList.add('conn');
  markType(tp, dir);
  tmp().setAttribute('d', '');
}
function endTemp(): void {
  if (!tapConnect) {
    document.body.classList.remove('conn');
    markType(null);
  }
  tmp().setAttribute('d', '');
}
function updTemp(cx: number, cy: number): void {
  if (!D || (D.kind !== 'conn' && D.kind !== 'connIn')) return;
  const p = toWorld(cx, cy);
  let a: [number, number];
  let b: [number, number];
  if (D.kind === 'conn') {
    const s = IDX.byId.get(D.src);
    if (!s) return;
    a = portPos(s, 'out');
    b = p;
  } else {
    const d = IDX.byId.get(D.dst);
    if (!d) return;
    a = p;
    b = portPos(d, 'in', D.i);
  }
  const dx = Math.max(40, Math.abs(b[0] - a[0]) * 0.5);
  tmp().setAttribute('d', `M${a} C${a[0] + dx},${a[1]} ${b[0] - dx},${b[1]} ${b}`);
}
function hot(cx: number | null, cy = 0): void {
  const el = cx == null ? null : document.elementFromPoint(cx, cy);
  const nd = el?.closest<HTMLElement>('.nd') ?? null;
  if (hotEl && hotEl !== nd) hotEl.classList.remove('hot');
  hotEl = nd;
  nd?.classList.add('hot');
}
function startTap(src: string): void {
  tapConnect = src;
  document.body.classList.add('conn');
  markType(outType(src));
  $('#cbar').hidden = false;
}
export function endTap(): void {
  tapConnect = null;
  document.body.classList.remove('conn');
  markType(null);
  $('#cbar').hidden = true;
}
export const tapConnecting = (): boolean => tapConnect !== null;

function hitWire(cx: number, cy: number): number {
  const [x, y] = toWorld(cx, cy);
  const r = 18 / S.view.z;
  let best = -1;
  let bd = r * r;
  for (const [mx, my, i] of IDX.mids) {
    const d = (mx - x) ** 2 + (my - y) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

function startPinch(): void {
  clearTimeout(longTimer);
  if (D?.kind === 'node' && D.moved) commit();
  if (D?.kind === 'conn') {
    endTemp();
    if (D.det) commit();
  }
  const [a, b] = [...PT.values()];
  if (!a || !b) return;
  D = {
    kind: 'pinch',
    d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    z0: S.view.z,
    cx: (a.x + b.x) / 2,
    cy: (a.y + b.y) / 2,
    vx: S.view.x,
    vy: S.view.y,
  };
}
function doPinch(d: Extract<Drag, { kind: 'pinch' }>): void {
  const [a, b] = [...PT.values()];
  if (!a || !b) return;
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  const cx = (a.x + b.x) / 2;
  const cy = (a.y + b.y) / 2;
  const z = clamp((d.z0 * dist) / d.d0, 0.25, 2.5);
  const wx = (d.cx - GR.left - d.vx) / d.z0;
  const wy = (d.cy - GR.top - d.vy) / d.z0;
  S.view.z = z;
  S.view.x = cx - GR.left - wx * z;
  S.view.y = cy - GR.top - wy * z;
  applyView();
}

function onDown(e: PointerEvent): void {
  if (e.pointerType === 'mouse' && e.button === 2) return;
  const tg = e.target as HTMLElement;
  if (tg.closest('input,select,textarea,button,label')) return;
  PT.set(e.pointerId, { x: e.clientX, y: e.clientY });
  closePop();
  if (PT.size === 2) return startPinch();
  if (PT.size > 2) return;
  const nd = tg.closest<HTMLElement>('.nd');
  const id = nd?.dataset.id ?? null;
  const base = { sx: e.clientX, sy: e.clientY, moved: false };
  if (e.button === 1) {
    D = { ...base, kind: 'pan', vx: S.view.x, vy: S.view.y };
    return;
  }
  if (tapConnect) {
    const src = tapConnect;
    endTap();
    PT.delete(e.pointerId);
    const pin = tg.closest<HTMLElement>('.pin');
    if (id && id !== src) tryConnect(src, id, pin ? Number(pin.dataset.i) : null, e.clientX, e.clientY);
    else if (!id) openPicker({ mode: 'from', src, pos: toWorld(e.clientX, e.clientY) });
    return;
  }
  const pout = tg.closest('.pout');
  const pin = tg.closest<HTMLElement>('.pin');
  const pp = tg.closest<HTMLElement>('.pp');
  if (pout && id) {
    D = { ...base, kind: 'conn', dir: 'out', src: id };
    return startTemp(outType(id));
  }
  if (pin && id) {
    const i = Number(pin.dataset.i);
    const w = IDX.inWire.get(id + '|' + i);
    if (w) {
      removeWire(w);
      D = { ...base, kind: 'conn', dir: 'out', src: w.a, det: true, moved: true };
      startTemp(outType(w.a));
      updTemp(e.clientX, e.clientY);
    } else {
      D = { ...base, kind: 'connIn', dst: id, i };
      startTemp((pin.className.match(/t-(img|geo|num)/)?.[1] ?? 'img') as PortType, 'in');
    }
    return;
  }
  if (pp && id) {
    const w = IDX.paramWire.get(id + '|' + pp.dataset.k);
    if (w) {
      removeWire(w);
      D = { ...base, kind: 'conn', dir: 'out', src: w.a, det: true, moved: true };
      startTemp(outType(w.a));
      updTemp(e.clientX, e.clientY);
    }
    return;
  }
  if (nd && id) {
    const n = IDX.byId.get(id);
    if (!n) return;
    if (!isMobile() && S.sel !== id) select(id);
    D = { ...base, kind: 'node', n, ox: n.x, oy: n.y };
    return;
  }
  const wi = hitWire(e.clientX, e.clientY);
  if (wi >= 0) {
    D = { ...base, kind: 'wtap', w: wi };
    return;
  }
  D = { ...base, kind: 'pan', vx: S.view.x, vy: S.view.y };
  clearTimeout(longTimer);
  longTimer = window.setTimeout(() => {
    if (D?.kind === 'pan' && !D.moved && PT.size === 1) {
      D = null;
      PT.clear();
      try {
        navigator.vibrate?.(12);
      } catch {
        /* titreşim desteklenmiyor */
      }
      openPicker({ mode: 'free', pos: toWorld(base.sx, base.sy) });
    }
  }, 560);
}

function onMove(e: PointerEvent): void {
  if (!PT.has(e.pointerId)) return;
  PT.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!D) return;
  if (D.kind === 'pinch') return doPinch(D);
  const dx = e.clientX - D.sx;
  const dy = e.clientY - D.sy;
  if (!D.moved && dx * dx + dy * dy > 36) {
    D.moved = true;
    clearTimeout(longTimer);
  }
  if (!D.moved) return;
  if (D.kind === 'pan') {
    S.view.x = D.vx + dx;
    S.view.y = D.vy + dy;
    applyView();
  } else if (D.kind === 'node') {
    D.n.x = Math.round(D.ox + dx / S.view.z);
    D.n.y = Math.round(D.oy + dy / S.view.z);
    posNode(D.n);
    drawWires();
  } else if (D.kind === 'conn' || D.kind === 'connIn') {
    updTemp(e.clientX, e.clientY);
    hot(e.clientX, e.clientY);
  }
}

function onUp(e: PointerEvent): void {
  if (!PT.has(e.pointerId)) return;
  PT.delete(e.pointerId);
  if (!D) return;
  if (D.kind === 'pinch') {
    if (!PT.size) D = null;
    return;
  }
  clearTimeout(longTimer);
  const d = D;
  D = null;
  hot(null);
  const ok = e.type === 'pointerup';
  if (d.kind === 'pan') {
    if (!d.moved && ok) {
      const now = performance.now();
      if (now - lastTap < 340 && Math.hypot(e.clientX - ltx, e.clientY - lty) < 24) {
        lastTap = 0;
        openPicker({ mode: 'free', pos: toWorld(e.clientX, e.clientY) });
      } else {
        lastTap = now;
        ltx = e.clientX;
        lty = e.clientY;
        if (S.sel || document.body.classList.contains('sheet')) select(null);
      }
    }
    return;
  }
  if (d.kind === 'node') {
    if (d.moved) commit();
    else if (ok) select(d.n.id);
    return;
  }
  if (d.kind === 'wtap') {
    const w = G.wires[d.w];
    if (!d.moved && ok && w) {
      removeWire(w);
      commit();
      toast(t('toast.unlinked'), t('common.undo'), undo);
    }
    return;
  }
  endTemp();
  if (!ok) {
    if (d.kind === 'conn' && d.det) commit();
    return;
  }
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const nd = el?.closest<HTMLElement>('.nd');
  const pin = el?.closest<HTMLElement>('.pin');
  const inGraph = !!el && $('#graph').contains(el);
  if (d.kind === 'conn') {
    if (!d.moved && !d.det) return startTap(d.src);
    if (nd && nd.dataset.id !== d.src) {
      if (d.det) commit();
      tryConnect(d.src, nd.dataset.id ?? '', pin ? Number(pin.dataset.i) : null, e.clientX, e.clientY);
    } else if (d.det) {
      commit();
      toast(t('toast.unlinked'), t('common.undo'), undo);
    } else if (inGraph && !nd) openPicker({ mode: 'from', src: d.src, pos: toWorld(e.clientX, e.clientY) });
    return;
  }
  // girişten geriye sürükleme
  if (!d.moved) return openPicker({ mode: 'to', dst: d.dst, i: d.i });
  if (nd && nd.dataset.id !== d.dst) {
    const s = IDX.byId.get(nd.dataset.id ?? '');
    const dst = IDX.byId.get(d.dst);
    if (!s || !dst) return;
    const need = defOf(dst.type).ins[d.i]?.t as PortType;
    if (defOf(s.type).out === need) {
      if (connect(s.id, d.dst, d.i)) {
        commit();
        renderPanel();
      }
    } else toast(t('connect.expects', { type: portName(need) }));
  } else if (inGraph && !nd) openPicker({ mode: 'to', dst: d.dst, i: d.i });
}

export function initInteraction(): void {
  const graph = $('#graph');
  graph.addEventListener('contextmenu', (e) => e.preventDefault());
  graph.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  graph.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      const dx = e.deltaMode === 1 ? e.deltaX * 33 : e.deltaX;
      if (e.ctrlKey || (dx === 0 && Math.abs(dy) >= 50))
        zoomAt(e.clientX, e.clientY, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)));
      else {
        S.view.x -= dx;
        S.view.y -= dy;
        applyView();
      }
    },
    { passive: false },
  );
  $('#cbarX').onclick = endTap;
  // modül üstündeki kaydırıcı (Kaydırıcı modülü)
  $('#nodes').addEventListener('input', (e) => {
    const r = e.target as HTMLInputElement;
    const id = r.closest<HTMLElement>('.nd')?.dataset.id;
    const n = id ? IDX.byId.get(id) : undefined;
    if (!n || !r.matches('.nb.sl input')) return;
    n.p.deger = +r.value;
    syncRow(n, 'deger');
    invalidate();
  });
  $('#nodes').addEventListener('change', (e) => {
    if ((e.target as HTMLElement).matches('.nb.sl input')) commit();
  });
  $('#nodes').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.chain');
    const id = b?.closest<HTMLElement>('.nd')?.dataset.id;
    if (b && id) {
      e.stopPropagation();
      openPicker({ mode: 'chain', src: id });
    }
  });
}
