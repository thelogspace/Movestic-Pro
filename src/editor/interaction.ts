import { $, isMobile } from '../core/dom';
import { clamp } from '../core/math';
import { t } from '../core/i18n';
import { G, IDX, S, invalidate } from '../core/state';
import type { Comp, GraphNode, PortType } from '../core/types';
import { defOf } from '../graph/defs';
import { connect, removeWire } from '../graph/model';
import { commit, undo } from '../graph/history';
import { GR, applyView, drawWires, portPos, posNode, toWorld, zoomAt } from './node-view';
import { portName } from './labels';
import { closePop } from './popover';
import { toast } from './toast';
import { openPicker } from './picker';
import { renderPanel, select, syncRow } from './panel';
import { compTryConnect, tryConnect } from './actions';
import { compById, moveComp, setOpen } from '../graph/comps';
import { picking, togglePick } from './comp-pick';
import { buzz, compMenu, emptyMenu, nodeMenu, wireMenu } from './context-menu';
import { nodeName } from './labels';

type Drag =
  | { kind: 'pan'; sx: number; sy: number; moved: boolean; vx: number; vy: number }
  | { kind: 'node'; sx: number; sy: number; moved: boolean; n: GraphNode; ox: number; oy: number; ins?: number }
  | { kind: 'comp'; sx: number; sy: number; moved: boolean; c: Comp; from: Map<string, [number, number]> }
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

/** Bırakılan yer: modül ya da bileşen kutusu (kutuda giriş noktası üye modüle gider). */
type Drop = { id: string; pin: number | null } | { comp: string } | null;
function dropAt(el: Element | null | undefined): Drop {
  const nd = el?.closest<HTMLElement>('.nd');
  if (!nd) return null;
  const pin = el?.closest<HTMLElement>('.pin');
  if (nd.dataset.comp)
    return pin?.dataset.n ? { id: pin.dataset.n, pin: Number(pin.dataset.i) } : { comp: nd.dataset.comp };
  return nd.dataset.id ? { id: nd.dataset.id, pin: pin ? Number(pin.dataset.i) : null } : null;
}
function connectDrop(src: string, t0: Drop, cx: number, cy: number): void {
  if (!t0) return;
  if ('comp' in t0) compTryConnect(src, t0.comp, cx, cy);
  else if (t0.id !== src) tryConnect(src, t0.id, t0.pin, cx, cy);
}
function compDrag(base: { sx: number; sy: number; moved: boolean }, c: Comp): Drag {
  const from = new Map<string, [number, number]>();
  for (const id of c.nodes) {
    const n = IDX.byId.get(id);
    if (n) from.set(id, [n.x, n.y]);
  }
  return { ...base, kind: 'comp', c, from };
}

function hitWire(cx: number, cy: number, px = 18): number {
  const [x, y] = toWorld(cx, cy);
  const r = px / S.view.z;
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

/** Basılı tutunca (kımıldamadan) bağlam menüsü. */
function holdMenu(open: () => void): void {
  clearTimeout(longTimer);
  longTimer = window.setTimeout(() => {
    if (D && D.kind !== 'pinch' && !D.moved && PT.size === 1) {
      D = null;
      PT.clear();
      buzz();
      open();
    }
  }, 520);
}

/** Bağlantısız modül sürüklenirken altındaki kablo: türü uyuyorsa araya eklenebilir (vurgulanır). */
function insertTarget(n: GraphNode, cx: number, cy: number): number {
  if (IDX.into.get(n.id)?.length || IDX.outOf.get(n.id)?.length) return -1;
  const wi = hitWire(cx, cy, 40);
  const w = G.wires[wi];
  if (!w || w.k != null || w.a === n.id || w.b === n.id) return -1;
  const a = IDX.byId.get(w.a);
  const tp = a && defOf(a.type).out;
  const d = defOf(n.type);
  return tp && d.out === tp && d.ins.some((i) => i.t === tp) ? wi : -1;
}

function insertOnWire(n: GraphNode, wi: number): void {
  const w = G.wires[wi];
  const a = w && IDX.byId.get(w.a);
  if (!w || !a) return;
  const tp = defOf(a.type).out;
  const i = defOf(n.type).ins.findIndex((p) => p.t === tp);
  const { a: src, b: dst } = w;
  const slot = w.i ?? 0;
  removeWire(w);
  connect(src, n.id, i);
  connect(n.id, dst, slot);
  toast(t('toast.inserted', { name: nodeName(n.type) }), t('common.undo'), undo);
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
  const cbox = nd?.dataset.comp ? compById(nd.dataset.comp) : undefined;
  const base = { sx: e.clientX, sy: e.clientY, moved: false };
  // açık bileşenin çerçeve başlığı: bütün üyeleri birlikte taşır
  const cfh = tg.closest<HTMLElement>('.cfh');
  if (cfh) {
    const c = compById(cfh.dataset.comp);
    if (c) D = compDrag(base, c);
    return;
  }
  // bileşen için seçme kipi: modüle dokunmak seçer / bırakır (noktalar da modül sayılır)
  if (picking()) {
    const n = id ? IDX.byId.get(id) : undefined;
    if (n) D = { ...base, kind: 'node', n, ox: n.x, oy: n.y };
    else D = { ...base, kind: 'pan', vx: S.view.x, vy: S.view.y };
    return;
  }
  if (e.button === 1) {
    D = { ...base, kind: 'pan', vx: S.view.x, vy: S.view.y };
    return;
  }
  if (tapConnect) {
    const src = tapConnect;
    endTap();
    PT.delete(e.pointerId);
    if (nd) connectDrop(src, dropAt(tg), e.clientX, e.clientY);
    else openPicker({ mode: 'from', src, pos: toWorld(e.clientX, e.clientY) });
    return;
  }
  const pout = tg.closest<HTMLElement>('.pout');
  const pin = tg.closest<HTMLElement>('.pin');
  const pp = tg.closest<HTMLElement>('.pp');
  // bileşen kutusundaki noktalar üye modüllere aittir
  const outId = pout?.dataset.n ?? id;
  const inId = pin?.dataset.n ?? id;
  const ppId = pp?.dataset.n ?? id;
  if (pout && outId) {
    D = { ...base, kind: 'conn', dir: 'out', src: outId };
    return startTemp(outType(outId));
  }
  if (pin && inId) {
    const id = inId;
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
  if (pp && ppId) {
    const w = IDX.paramWire.get(ppId + '|' + pp.dataset.k);
    if (w) {
      removeWire(w);
      D = { ...base, kind: 'conn', dir: 'out', src: w.a, det: true, moved: true };
      startTemp(outType(w.a));
      updTemp(e.clientX, e.clientY);
    }
    return;
  }
  if (cbox) {
    if (!isMobile() && S.sel !== cbox.id) select(cbox.id);
    D = compDrag(base, cbox);
    if (e.pointerType !== 'mouse') holdMenu(() => compMenu(cbox.id, base.sx, base.sy));
    return;
  }
  if (nd && id) {
    const n = IDX.byId.get(id);
    if (!n) return;
    if (!isMobile() && S.sel !== id) select(id);
    D = { ...base, kind: 'node', n, ox: n.x, oy: n.y };
    if (e.pointerType !== 'mouse') holdMenu(() => nodeMenu(n.id, base.sx, base.sy));
    return;
  }
  const wi = hitWire(e.clientX, e.clientY);
  if (wi >= 0) {
    D = { ...base, kind: 'wtap', w: wi };
    if (e.pointerType !== 'mouse') holdMenu(() => wireMenu(wi, base.sx, base.sy));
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
    D.ins = insertTarget(D.n, e.clientX, e.clientY);
    if (D.ins >= 0) document.querySelector(`#wg path[data-w="${D.ins}"]`)?.classList.add('ins');
  } else if (D.kind === 'comp') {
    moveComp(D.c, dx / S.view.z, dy / S.view.z, D.from);
    for (const id of D.c.nodes) {
      const n = IDX.byId.get(id);
      if (n) posNode(n);
    }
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
    if (!d.moved && ok && !picking()) {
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
    if (d.moved && ok && d.ins != null && d.ins >= 0) {
      insertOnWire(d.n, d.ins);
      drawWires();
      commit();
      renderPanel();
    } else if (d.moved) commit();
    else if (ok && picking()) togglePick(d.n.id);
    else if (ok) select(d.n.id);
    return;
  }
  if (d.kind === 'comp') {
    if (d.moved) commit();
    else if (ok) select(d.c.id);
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
  const inGraph = !!el && $('#graph').contains(el);
  const drop = dropAt(el);
  if (d.kind === 'conn') {
    if (!d.moved && !d.det) return startTap(d.src);
    if (drop && !('id' in drop && drop.id === d.src)) {
      if (d.det) commit();
      connectDrop(d.src, drop, e.clientX, e.clientY);
    } else if (d.det) {
      commit();
      toast(t('toast.unlinked'), t('common.undo'), undo);
    } else if (inGraph && !nd) openPicker({ mode: 'from', src: d.src, pos: toWorld(e.clientX, e.clientY) });
    return;
  }
  // girişten geriye sürükleme
  if (!d.moved) return openPicker({ mode: 'to', dst: d.dst, i: d.i });
  // bileşen kutusuna bırakıldı: altındaki çıkış noktası ya da türü uyan ilk çıkış
  const cb = nd?.dataset.comp ? compById(nd.dataset.comp) : undefined;
  const srcId = cb
    ? (el?.closest<HTMLElement>('.pout')?.dataset.n ??
      cb.nodes.find((m) => {
        const mn = IDX.byId.get(m);
        const dn = IDX.byId.get(d.dst);
        return mn && dn && !cb.nodes.includes(d.dst) && defOf(mn.type).out === defOf(dn.type).ins[d.i]?.t;
      }))
    : nd?.dataset.id;
  if (nd && srcId && srcId !== d.dst) {
    const s = IDX.byId.get(srcId);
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
  // sağ tık: bağlam menüsü (modül, bileşen, kablo, boş alan)
  graph.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const pt = (e as PointerEvent).pointerType;
    if (pt && pt !== 'mouse') return; // dokunmatikte uzun bas zaten açar
    const tg = e.target as HTMLElement;
    if (tg.closest('input,select,textarea,button')) return;
    const nd = tg.closest<HTMLElement>('.nd');
    if (nd?.dataset.comp) return compMenu(nd.dataset.comp, e.clientX, e.clientY);
    if (nd?.dataset.id) return nodeMenu(nd.dataset.id, e.clientX, e.clientY);
    const wi = hitWire(e.clientX, e.clientY);
    if (wi >= 0) return wireMenu(wi, e.clientX, e.clientY);
    emptyMenu(e.clientX, e.clientY);
  });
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
    const cb = (e.target as HTMLElement).closest<HTMLElement>('[data-cact]');
    const cc = compById(cb?.dataset.comp);
    if (cb && cc) {
      e.stopPropagation();
      setOpen(cc, cb.dataset.cact === 'open');
      commit();
      renderPanel();
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLElement>('.chain');
    const id = b?.closest<HTMLElement>('.nd')?.dataset.id;
    if (b && id) {
      e.stopPropagation();
      openPicker({ mode: 'chain', src: id });
    }
  });
}
