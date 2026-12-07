import { G, IDX, RT, S, invalidate, newRuntime } from '../core/state';
import { ui } from '../core/bus';
import { t } from '../core/i18n';
import { clamp } from '../core/math';
import { gl } from '../core/gl/context';
import { killTarget } from '../core/gl/target';
import type { GraphNode, Params, Runtime, Wire } from '../core/types';
import { defOf } from './defs';
import { defaults } from './params';

/** Dizinleri ve topolojik sırayı yeniler, portları ve kabloları yeniden çizer. */
let changeHook: () => void = () => undefined;
/** Grafik her değiştiğinde çağrılır (ör. saklı dosyaları modüllere geri yüklemek için; main bağlar). */
export const setGraphHook = (fn: () => void): void => void (changeHook = fn);

export function graphChanged(): void {
  IDX.byId = new Map(G.nodes.map((n) => [n.id, n]));
  G.wires = G.wires.filter((w) => IDX.byId.has(w.a) && IDX.byId.has(w.b));
  IDX.inWire = new Map();
  IDX.paramWire = new Map();
  IDX.into = new Map();
  IDX.outOf = new Map();
  for (const w of G.wires) {
    if (w.k != null) IDX.paramWire.set(w.b + '|' + w.k, w);
    else IDX.inWire.set(w.b + '|' + w.i, w);
    pushTo(IDX.into, w.b, w);
    pushTo(IDX.outOf, w.a, w);
  }
  // bileşenler: silinen üyeler çıkar, boş kalan bileşen kalkar
  if (G.comps.length) {
    for (const c of G.comps) {
      c.nodes = c.nodes.filter((id) => IDX.byId.has(id));
      c.pub = c.pub.filter((p) => c.nodes.includes(p.n));
    }
    G.comps = G.comps.filter((c) => c.nodes.length);
  }
  IDX.order = topoOrder(G.nodes, G.wires);
  for (const n of G.nodes) ui.refreshPorts(n.id);
  ui.drawWires();
  invalidate();
  changeHook();
}

function pushTo(m: Map<string, Wire[]>, k: string, w: Wire): void {
  const l = m.get(k);
  if (l) l.push(w);
  else m.set(k, [w]);
}

/** Kahn algoritması; döngüdeki modüller sıraya girmez. */
export function topoOrder(nodes: GraphNode[], wires: Wire[]): GraphNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const deg = new Map(nodes.map((n) => [n.id, 0]));
  const out = new Map<string, string[]>();
  for (const w of wires) {
    deg.set(w.b, (deg.get(w.b) ?? 0) + 1);
    const l = out.get(w.a);
    if (l) l.push(w.b);
    else out.set(w.a, [w.b]);
  }
  const q = nodes.filter((n) => !deg.get(n.id)).map((n) => n.id);
  const order: GraphNode[] = [];
  for (let qi = 0; qi < q.length; qi++) {
    const id = q[qi] as string;
    const n = byId.get(id);
    if (n) order.push(n);
    for (const b of out.get(id) ?? []) {
      const d = (deg.get(b) ?? 0) - 1;
      deg.set(b, d);
      if (!d) q.push(b);
    }
  }
  return order;
}

/** `from` modülünden `to` modülüne bir yol var mı? */
export function reaches(from: string, to: string): boolean {
  const st = [from];
  const seen = new Set<string>();
  while (st.length) {
    const id = st.pop() as string;
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const w of IDX.outOf.get(id) ?? []) st.push(w.b);
  }
  return false;
}

/** a'nın çıkışını b'nin bir girişine (sayı slotu) ya da ayarına (anahtar) bağlar. */
export function connect(a: string, b: string, slot: number | string, lo?: number, hi?: number): boolean {
  if (a === b || reaches(b, a)) {
    ui.toast(t('toast.cycle'));
    return false;
  }
  const nb = IDX.byId.get(b);
  if (!nb) return false;
  if (typeof slot === 'number') {
    const old = IDX.inWire.get(b + '|' + slot);
    if (old) G.wires.splice(G.wires.indexOf(old), 1);
    G.wires.push({ a, b, i: slot });
  } else {
    const old = IDX.paramWire.get(b + '|' + slot);
    if (old) G.wires.splice(G.wires.indexOf(old), 1);
    const p = defOf(nb.type).ps.find((q) => q.k === slot);
    if (!p || p.t !== 'num') return false;
    const v = Number(nb.p[slot]) || 0;
    const sp = (p.max - p.min) * 0.25;
    G.wires.push({
      a,
      b,
      k: slot,
      lo: lo ?? +clamp(v - sp, p.min, p.max).toFixed(4),
      hi: hi ?? +clamp(v + sp, p.min, p.max).toFixed(4),
    });
  }
  graphChanged();
  return true;
}

export function removeWire(w: Wire): void {
  const i = G.wires.indexOf(w);
  if (i >= 0) G.wires.splice(i, 1);
  graphChanged();
  if (S.sel && (w.a === S.sel || w.b === S.sel)) ui.renderPanel();
}

export function newId(type: string): string {
  let m = 0;
  for (const n of G.nodes)
    if (n.type === type) {
      const k = parseInt(n.id.slice(type.length)) || 0;
      if (k > m) m = k;
    }
  return type + (m + 1);
}

export function addNode(type: string, x: number, y: number, ps?: Params): GraphNode {
  const d = defOf(type);
  const n: GraphNode = { id: newId(type), type, x: Math.round(x), y: Math.round(y), p: { ...defaults(d.ps), ...ps } };
  G.nodes.push(n);
  IDX.byId.set(n.id, n);
  if (!RT.has(n.id)) RT.set(n.id, newRuntime());
  ui.mount(n.id);
  graphChanged();
  return n;
}

/** Modülün GPU ve medya kaynaklarını bırakır. */
export function disposeRuntime(type: string | null, rt: Runtime): void {
  for (const k in rt.tg) {
    const tg = rt.tg[k];
    if (tg) killTarget(tg);
  }
  rt.tg = {};
  rt.out = null;
  if (type) {
    try {
      defOf(type).dispose?.(rt);
    } catch (e) {
      console.warn('dispose', e);
    }
  }
  const tex = rt.s.mtex;
  if (tex instanceof WebGLTexture) gl.deleteTexture(tex);
  rt.s = {};
}

export function deleteNode(id: string): GraphNode | null {
  const n = IDX.byId.get(id);
  if (!n) return null;
  G.nodes.splice(G.nodes.indexOf(n), 1);
  G.wires = G.wires.filter((w) => w.a !== id && w.b !== id);
  const rt = RT.get(id);
  if (rt) {
    ui.unmount(id);
    disposeRuntime(n.type, rt);
    RT.delete(id);
  }
  if (S.sel === id) S.sel = null;
  graphChanged();
  return n;
}
