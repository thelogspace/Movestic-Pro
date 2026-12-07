import { $, esc, isMobile, sideSheet, sideSheetW } from '../core/dom';
import { clamp } from '../core/math';
import { G, IDX, RT, S, VISIBLE, invalidate, newRuntime } from '../core/state';
import { t } from '../core/i18n';
import type { Comp, GraphNode } from '../core/types';
import { CATS, defOf } from '../graph/defs';
import { collapsedComp, compPorts, mainOut, type CompIn, type CompOut, type CompParam } from '../graph/comps';
import { IC } from './icons';
import { inputName, nodeName, paramName } from './labels';

export const NODE_W = 164;

/** Görünür alan dikdörtgeni (önbellekli; boyut değişince yenilenir). */
export let GR = new DOMRect();
const graph = () => $('#graph');
const world = () => $('#world');

export function measureGraph(): void {
  GR = graph().getBoundingClientRect();
}

export interface NodeLayout {
  w: number;
  h: number;
  bh: number;
  my: number;
  iy: number[];
}

/** Modül kutusunun boyutu ve port konumları. */
export function lay(type: string): NodeLayout {
  const d = defOf(type);
  let bh: number;
  if (d.out === 'num') bh = 54;
  else {
    const th = Math.round(Math.min(108, ((NODE_W - 12) * S.H) / S.W));
    bh = Math.max(th, d.ins.length * 24);
  }
  return {
    w: NODE_W,
    h: 42 + bh,
    bh,
    my: 36 + bh / 2,
    iy: d.ins.map((_, i) => 36 + (bh * (i + 1)) / (d.ins.length + 1)),
  };
}

/** Canlandırılmış (sayı bağlı) ayarlar. */
export const linkedKeys = (n: GraphNode): string[] =>
  defOf(n.type)
    .ps.filter((p) => IDX.paramWire.has(n.id + '|' + p.k))
    .map((p) => p.k);

/* ---------- bileşen kutusu ---------- */
/** Bileşenlerin ortak rengi (kategori renklerinden ayrı). */
export const COMP_C = '#b48cff';

export interface CompLayout {
  x: number;
  y: number;
  w: number;
  h: number;
  bh: number;
  ins: CompIn[];
  outs: CompOut[];
  params: CompParam[];
  iy: number[];
  oy: number[];
  main: string | null;
  num: boolean;
}
/** Bir çizim turunda hesaplanan kutu yerleşimleri (kablolar her uç için sorar). */
const CL = new Map<Comp, CompLayout>();
export const clearCompLayouts = (): void => CL.clear();

/** Kapalı bileşen kutusu: üyelerin sol üst köşesinde, girişler solda, çıkışlar sağda. */
export function compLay(c: Comp): CompLayout {
  const hit = CL.get(c);
  if (hit) return hit;
  let x = 1e9;
  let y = 1e9;
  for (const id of c.nodes) {
    const n = IDX.byId.get(id);
    if (!n) continue;
    x = Math.min(x, n.x);
    y = Math.min(y, n.y);
  }
  if (x > 1e8) x = y = 0;
  const { ins, outs, params } = compPorts(c);
  const main = mainOut(c);
  const mn = main ? IDX.byId.get(main) : undefined;
  const num = !!mn && defOf(mn.type).out === 'num';
  const th = num ? 54 : Math.round(Math.min(108, ((NODE_W - 12) * S.H) / S.W));
  const bh = Math.max(th, ins.length * 24, outs.length * 24);
  const L: CompLayout = {
    x,
    y,
    w: NODE_W,
    h: 42 + bh,
    bh,
    ins,
    outs,
    params,
    iy: ins.map((_, i) => 36 + (bh * (i + 1)) / (ins.length + 1)),
    oy: outs.map((_, i) => 36 + (bh * (i + 1)) / (outs.length + 1)),
    main,
    num,
  };
  CL.set(c, L);
  return L;
}

function compPortPos(c: Comp, id: string, kind: 'out' | 'in' | 'pp', x?: number | string): [number, number] {
  const L = compLay(c);
  const mid = 36 + L.bh / 2;
  if (kind === 'out') {
    const j = L.outs.findIndex((o) => o.n === id);
    return [L.x + L.w, L.y + (L.oy[j] ?? mid)];
  }
  if (kind === 'in') {
    const j = L.ins.findIndex((p) => p.n === id && p.i === Number(x));
    return [L.x, L.y + (L.iy[j] ?? mid)];
  }
  const j = Math.max(
    0,
    L.params.findIndex((p) => p.n === id && p.k === String(x)),
  );
  return [L.x + (L.w * (j + 1)) / (L.params.length + 1), L.y + L.h];
}

export function portPos(n: GraphNode, kind: 'out' | 'in' | 'pp', x?: number | string): [number, number] {
  const cc = collapsedComp(n.id);
  if (cc) return compPortPos(cc, n.id, kind, x);
  const L = lay(n.type);
  if (kind === 'out') return [n.x + L.w, n.y + L.my];
  if (kind === 'in') return [n.x, n.y + (L.iy[Number(x)] ?? L.my)];
  const ks = linkedKeys(n);
  const j = Math.max(0, ks.indexOf(String(x)));
  return [n.x + (L.w * (j + 1)) / (ks.length + 1), n.y + L.h];
}

export function mount(id: string): void {
  const n = IDX.byId.get(id);
  if (!n) return;
  const d = defOf(n.type);
  const L = lay(n.type);
  let rt = RT.get(n.id);
  if (!rt) {
    rt = newRuntime();
    RT.set(n.id, rt);
  }
  rt.el?.remove();
  const el = document.createElement('div');
  el.className = 'nd' + (S.sel === n.id ? ' sel' : '');
  el.dataset.id = n.id;
  el.style.setProperty('--c', CATS[d.cat].c);
  el.style.height = L.h + 'px';
  let body: string;
  if (n.type === 'kaydirici')
    body = `<div class="nb sl" style="height:${L.bh}px"><input type="range" min="0" max="1" step="0.001" value="${Number(n.p.deger)}" aria-label="${esc(paramName('kaydirici', 'deger'))}"></div>`;
  else if (d.out === 'num')
    body = `<div class="nb" style="height:${L.bh}px"><canvas width="304" height="108"></canvas></div>`;
  else body = `<div class="nb" style="height:${L.bh}px"><canvas width="${S.TW}" height="${S.TH}"></canvas></div>`;
  el.innerHTML =
    `<div class="nh"><b></b><i class="er" hidden>!</i><small>${esc(n.id)}</small></div>${body}` +
    d.ins
      .map(
        (p, i) =>
          `<div class="pin t-${p.t}" data-i="${i}" style="top:${(L.iy[i] ?? 0) - 9}px"><span>${esc(inputName(n.type, i))}</span></div>`,
      )
      .join('') +
    (d.out
      ? `<div class="pout t-${d.out}" style="top:${L.my - 9}px"></div><button class="chain" type="button" style="top:${L.my - 18}px" aria-label="${esc(t('panel.add_after'))}">${IC.plus}</button>`
      : '');
  const title = el.querySelector('.nh b');
  if (title) title.textContent = nodeName(n.type);
  rt.el = el;
  const cv = el.querySelector('canvas');
  rt.ctx = cv ? cv.getContext('2d') : null;
  if (rt.err) setNodeError(n.id, rt.err);
  $('#nodes').appendChild(el);
  posNode(n);
}

export function unmount(id: string): void {
  const rt = RT.get(id);
  if (rt?.el) {
    rt.el.remove();
    rt.el = null;
    rt.ctx = null;
  }
}

export function remountAll(): void {
  $('#nodes').innerHTML = '';
  for (const rt of RT.values()) {
    rt.el = null;
    rt.ctx = null;
  }
  for (const n of G.nodes) mount(n.id);
}

export function posNode(n: GraphNode): void {
  const el = RT.get(n.id)?.el;
  if (el) el.style.transform = `translate(${n.x}px,${n.y}px)`;
}

export function refreshPorts(id: string): void {
  const n = IDX.byId.get(id);
  const el = RT.get(id)?.el;
  if (!n || !el) return;
  const L = lay(n.type);
  el.querySelectorAll<HTMLElement>('.pin').forEach((p) =>
    p.classList.toggle('on', IDX.inWire.has(n.id + '|' + p.dataset.i)),
  );
  el.querySelector('.pout')?.classList.toggle('on', !!(IDX.outOf.get(n.id) ?? []).length);
  el.querySelectorAll('.pp').forEach((p) => p.remove());
  const ks = linkedKeys(n);
  ks.forEach((k, j) => {
    const p = document.createElement('div');
    p.className = 'pp';
    p.dataset.k = k;
    p.style.left = (L.w * (j + 1)) / (ks.length + 1) - 9.5 + 'px';
    const s = document.createElement('span');
    s.textContent = paramName(n.type, k);
    p.appendChild(s);
    el.appendChild(p);
  });
}

export function setNodeError(id: string, msg: string | null): void {
  const e = RT.get(id)?.el?.querySelector<HTMLElement>('.er');
  if (!e) return;
  e.hidden = !msg;
  e.title = msg ?? '';
}

const bez = (a: number[], b: number[], c: number[], d: number[]): [number, number] => [
  ((a[0] ?? 0) + 3 * (b[0] ?? 0) + 3 * (c[0] ?? 0) + (d[0] ?? 0)) / 8,
  ((a[1] ?? 0) + 3 * (b[1] ?? 0) + 3 * (c[1] ?? 0) + (d[1] ?? 0)) / 8,
];

/** Kablonun ortasındaki tutamak, bağlantı noktasıyla aynı şekilde: ● görüntü, ■ 3B, ▶ sayı. */
function midMark(tp: string, x: number, y: number): string {
  const X = x.toFixed(1);
  const Y = y.toFixed(1);
  if (tp === 'geo')
    return `<rect class="wd geo" x="${(x - 5.5).toFixed(1)}" y="${(y - 5.5).toFixed(1)}" width="11" height="11" rx="2"/>`;
  if (tp === 'num')
    return `<path class="wd num" d="M${(x - 5).toFixed(1)} ${(y - 6.5).toFixed(1)}L${(x + 7).toFixed(1)} ${Y}L${(x - 5).toFixed(1)} ${(y + 6.5).toFixed(1)}Z"/>`;
  return `<circle class="wd ${tp}" cx="${X}" cy="${Y}" r="6"/>`;
}

export function drawWires(): void {
  clearCompLayouts();
  syncComps();
  let s = '';
  IDX.mids = [];
  G.wires.forEach((w, idx) => {
    const a = IDX.byId.get(w.a);
    const b = IDX.byId.get(w.b);
    if (!a || !b) return;
    // kapalı bileşenin kendi içindeki kablolar çizilmez
    const ca = collapsedComp(w.a);
    if (ca && ca === collapsedComp(w.b)) return;
    const tp = defOf(a.type).out ?? 'img';
    const p0 = portPos(a, 'out');
    let p1: number[];
    let p2: number[];
    let p3: number[];
    if (w.k != null) {
      p3 = portPos(b, 'pp', w.k);
      const dx = Math.max(40, Math.abs((p3[0] ?? 0) - p0[0]) * 0.45);
      const dy = Math.max(50, Math.abs((p3[1] ?? 0) - p0[1]) * 0.5);
      p1 = [p0[0] + dx, p0[1]];
      p2 = [p3[0] ?? 0, (p3[1] ?? 0) + dy];
    } else {
      p3 = portPos(b, 'in', w.i);
      const dx = Math.max(50, Math.abs((p3[0] ?? 0) - p0[0]) * 0.5);
      p1 = [p0[0] + dx, p0[1]];
      p2 = [(p3[0] ?? 0) - dx, p3[1] ?? 0];
    }
    const m = bez(p0, p1, p2, p3);
    IDX.mids.push([m[0], m[1], idx]);
    const on = S.sel && (w.a === S.sel || w.b === S.sel || selComp(w.a) || selComp(w.b)) ? ' flow' : '';
    s += `<path class="w ${tp}${on}" data-w="${idx}" d="M${p0} C${p1} ${p2} ${p3}"/>${midMark(tp, m[0], m[1])}`;
  });
  $('#wg').innerHTML = s;
}

/* ---------- görünüm ---------- */
export const toWorld = (cx: number, cy: number): [number, number] => [
  (cx - GR.left - S.view.x) / S.view.z,
  (cy - GR.top - S.view.y) / S.view.z,
];

export function applyView(): void {
  const v = S.view;
  world().style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
  const s = 24 * v.z;
  const g = graph();
  g.style.backgroundSize = `${s}px ${s}px`;
  g.style.backgroundPosition = `${v.x}px ${v.y}px`;
}

export function zoomAt(cx: number, cy: number, k: number): void {
  const z = clamp(S.view.z * k, 0.25, 2.5);
  const [wx, wy] = toWorld(cx, cy);
  S.view.z = z;
  S.view.x = cx - GR.left - wx * z;
  S.view.y = cy - GR.top - wy * z;
  applyView();
}

export function fit(): void {
  measureGraph();
  const v = S.view;
  if (!G.nodes.length) {
    v.z = 1;
    v.x = GR.width / 2 - 82;
    v.y = GR.height / 2 - 70;
    applyView();
    return;
  }
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const n of G.nodes) {
    const L = lay(n.type);
    x0 = Math.min(x0, n.x - 30);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + L.w + 30);
    y1 = Math.max(y1, n.y + L.h + 26);
  }
  const m = isMobile();
  const top = m ? Math.max(56, $('#vw').getBoundingClientRect().bottom - GR.top + 14) : 36;
  // zaman çizelgesi açıksa alttaki şerit de boş alan sayılmaz
  const tl = document.getElementById('tl');
  const bot = (m ? 92 : 96) + (tl && !tl.hidden ? tl.offsetHeight : 0);
  const pad = m ? 18 : 48;
  const aw = GR.width - pad * 2;
  const ah = Math.max(120, GR.height - top - bot);
  const z = clamp(Math.min(aw / (x1 - x0), ah / (y1 - y0)), m ? 0.5 : 0.3, 1.1);
  v.z = z;
  v.x = pad + Math.max(0, (aw - (x1 - x0) * z) / 2) - x0 * z;
  v.y = top + (ah - (y1 - y0) * z) / 2 - y0 * z;
  applyView();
}

export function ensureVisible(n: GraphNode | undefined): void {
  if (!n) return;
  const L = lay(n.type);
  if (sideSheet()) {
    // sayfa sağda: modül sayfanın soluna sığsın
    const sr = innerWidth - sideSheetW() - 12;
    const sx = GR.left + S.view.x + (n.x + L.w) * S.view.z;
    if (sx > sr) {
      S.view.x -= sx - sr;
      applyView();
    }
    return;
  }
  const sb = innerHeight * 0.5;
  const sy = GR.top + S.view.y + (n.y + L.h) * S.view.z;
  if (sy > sb) {
    S.view.y -= sy - sb + 12;
    applyView();
  }
}

export function centerOn(n: GraphNode): void {
  const L = lay(n.type);
  const side = sideSheet() && document.body.classList.contains('sheet');
  S.view.x = (side ? (GR.width - sideSheetW()) * 0.5 : GR.width * 0.5) - (n.x + L.w / 2) * S.view.z;
  S.view.y = GR.height * (isMobile() && !sideSheet() ? 0.28 : 0.45) - (n.y + L.h / 2) * S.view.z;
  applyView();
}

export function viewCenter(): [number, number] {
  return toWorld(GR.left + GR.width * (isMobile() ? 0.42 : 0.5), GR.top + GR.height * (isMobile() ? 0.55 : 0.5));
}

/** Çakışmayan bir yer bul (aşağı kaydırarak). */
export function freeSpot(x: number, y: number, type: string): [number, number] {
  const L = lay(type);
  for (let k = 0; k < 40; k++) {
    const hit = G.nodes.some((n) => {
      const M = lay(n.type);
      return x < n.x + M.w + 16 && x + L.w + 16 > n.x && y < n.y + M.h + 16 && y + L.h + 16 > n.y;
    });
    if (!hit) break;
    y += 40;
  }
  return [Math.round(x), Math.round(y)];
}

/** Ekranda görünen modülleri bulur (yalnızca onlar ve kaynakları hesaplanır). */
export function computeVisible(): void {
  const v = S.view;
  const x0 = -v.x / v.z;
  const y0 = -v.y / v.z;
  const x1 = x0 + GR.width / v.z;
  const y1 = y0 + GR.height / v.z;
  VISIBLE.clear();
  for (const n of G.nodes) {
    if (collapsedComp(n.id)) continue;
    const L = lay(n.type);
    if (n.x + L.w > x0 && n.x < x1 && n.y + L.h > y0 && n.y < y1) VISIBLE.add(n.id);
  }
  // kapalı bileşen: kutu görünüyorsa ana çıkışı (küçük önizleme) hesaplanır, kaynakları da onunla gelir
  for (const c of G.comps) {
    if (c.open) continue;
    const L = compLay(c);
    if (L.main && L.x + L.w > x0 && L.x < x1 && L.y + L.h > y0 && L.y < y1) VISIBLE.add(L.main);
  }
}

/* ---------- bileşen kutuları ve çerçeveleri ---------- */
interface CompEl {
  box: HTMLElement | null;
  frame: HTMLElement | null;
  ctx: CanvasRenderingContext2D | null;
  sig: string;
}
const CEL = new Map<string, CompEl>();
/** kapalı kutuya küçük önizleme çizen üye (çizim yeri kutunun tuvaline taşınır) */
const STOLEN = new Set<string>();
const selComp = (nodeId: string): boolean => !!S.sel && S.sel.startsWith('cmp') && compOfSel(nodeId);
const compOfSel = (nodeId: string): boolean => !!G.comps.find((c) => c.id === S.sel && c.nodes.includes(nodeId));

export const compName = (c: Comp): string => c.name || t('comp.unnamed');

function boxHTML(c: Comp, L: CompLayout): string {
  const cv = L.num
    ? '<canvas width="304" height="108"></canvas>'
    : `<canvas width="${S.TW}" height="${S.TH}"></canvas>`;
  const pins = L.ins
    .map((p, j) => {
      const n = IDX.byId.get(p.n);
      const nm = n ? `${inputName(n.type, p.i) || nodeName(n.type)}` : '';
      return `<div class="pin t-${p.t}" data-n="${esc(p.n)}" data-i="${p.i}" style="top:${(L.iy[j] ?? 0) - 9}px"><span>${esc(nm)}</span></div>`;
    })
    .join('');
  const outs = L.outs
    .map((o, j) => `<div class="pout t-${o.t}" data-n="${esc(o.n)}" style="top:${(L.oy[j] ?? 0) - 9}px"></div>`)
    .join('');
  const pps = L.params
    .map((p, j) => {
      const n = IDX.byId.get(p.n);
      return `<div class="pp" data-n="${esc(p.n)}" data-k="${esc(p.k)}" style="left:${(L.w * (j + 1)) / (L.params.length + 1) - 9.5}px"><span>${esc(n ? paramName(n.type, p.k) : p.k)}</span></div>`;
    })
    .join('');
  return `<div class="nh"><b>${esc(compName(c))}</b><small>${esc(t('comp.count', { n: c.nodes.length }))}</small></div><button class="cexp" type="button" data-cact="open" data-comp="${c.id}" title="${esc(t('comp.open'))}" aria-label="${esc(t('comp.open'))}">${IC.full}</button><div class="nb" style="height:${L.bh}px">${cv}</div>${pins}${outs}${pps}`;
}

function frameHTML(c: Comp): string {
  return `<div class="cfh" data-comp="${c.id}"><b>${esc(compName(c))}</b><small>${esc(t('comp.count', { n: c.nodes.length }))}</small><button class="cexp" type="button" data-cact="close" data-comp="${c.id}" title="${esc(t('comp.close'))}" aria-label="${esc(t('comp.close'))}">${IC.fit}</button></div>`;
}

/** Bileşen kutularını ve çerçevelerini grafikle eşitler (her kablo çiziminde). */
function syncComps(): void {
  const live = new Set(G.comps.map((c) => c.id));
  for (const [id, e] of CEL)
    if (!live.has(id)) {
      e.box?.remove();
      e.frame?.remove();
      CEL.delete(id);
    }
  const hidden = new Set<string>();
  const mains = new Set<string>();
  const host = $('#nodes');
  for (const c of G.comps) {
    let e = CEL.get(c.id);
    if (!e) {
      e = { box: null, frame: null, ctx: null, sig: '' };
      CEL.set(c.id, e);
    }
    const L = compLay(c);
    if (!c.open) {
      c.nodes.forEach((id) => hidden.add(id));
      e.frame?.remove();
      e.frame = null;
      const sig = JSON.stringify([compName(c), c.nodes.length, L.ins, L.outs, L.params, L.bh, L.num, S.TW, S.TH]);
      if (!e.box || e.sig !== sig || !e.box.isConnected) {
        e.box?.remove();
        const el = document.createElement('div');
        el.className = 'nd comp';
        el.dataset.comp = c.id;
        el.style.setProperty('--c', COMP_C);
        el.innerHTML = boxHTML(c, L);
        host.appendChild(el);
        e.box = el;
        e.ctx = el.querySelector('canvas')?.getContext('2d') ?? null;
        e.sig = sig;
      }
      const el = e.box;
      el.style.height = L.h + 'px';
      el.style.transform = `translate(${L.x}px,${L.y}px)`;
      el.classList.toggle('sel', S.sel === c.id);
      el.querySelectorAll<HTMLElement>('.pin').forEach((p) =>
        p.classList.toggle('on', IDX.inWire.has(p.dataset.n + '|' + p.dataset.i)),
      );
      const mem = new Set(c.nodes);
      el.querySelectorAll<HTMLElement>('.pout').forEach((p) =>
        p.classList.toggle(
          'on',
          (IDX.outOf.get(p.dataset.n ?? '') ?? []).some((w) => !mem.has(w.b)),
        ),
      );
      if (L.main) {
        const rt = RT.get(L.main);
        if (rt && e.ctx) {
          rt.ctx = e.ctx;
          mains.add(L.main);
        }
      }
    } else {
      e.box?.remove();
      e.box = null;
      e.sig = '';
      if (!e.frame || !e.frame.isConnected) {
        e.frame = document.createElement('div');
        e.frame.className = 'cframe';
        e.frame.dataset.comp = c.id;
        e.frame.style.setProperty('--c', COMP_C);
        host.prepend(e.frame);
      }
      const fh = frameHTML(c);
      if (e.frame.innerHTML !== fh) e.frame.innerHTML = fh;
      let x1 = -1e9;
      let y1 = -1e9;
      for (const id of c.nodes) {
        const n = IDX.byId.get(id);
        if (!n) continue;
        const M = lay(n.type);
        x1 = Math.max(x1, n.x + M.w);
        y1 = Math.max(y1, n.y + M.h);
      }
      e.frame.style.transform = `translate(${L.x - 16}px,${L.y - 44}px)`;
      e.frame.style.width = x1 - L.x + 32 + 'px';
      e.frame.style.height = y1 - L.y + 62 + 'px';
      e.frame.classList.toggle('sel', S.sel === c.id);
    }
  }
  // üyeler: kapalı bileşendekiler gizlenir; çizim yeri ödünç alınan tuval geri verilir
  for (const id of STOLEN)
    if (!mains.has(id)) {
      const rt = RT.get(id);
      if (rt) rt.ctx = rt.el?.querySelector('canvas')?.getContext('2d') ?? null;
    }
  STOLEN.clear();
  mains.forEach((id) => STOLEN.add(id));
  for (const [id, rt] of RT) rt.el?.classList.toggle('inc', hidden.has(id));
}

export function initNodeView(): void {
  measureGraph();
  new ResizeObserver(() => {
    measureGraph();
    invalidate();
  }).observe(graph());
}
