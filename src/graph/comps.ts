import { G, IDX, invalidate } from '../core/state';
import type { Comp, GraphNode, NodeDef, Params, PortType, Wire } from '../core/types';
import { T, defOf } from './defs';
import { hasValue } from './params';
import { addNode, deleteNode, graphChanged } from './model';

/**
 * Bileşenler (modül grupları). Saf veri işlemleri burada; çizim editor/node-view, panel editor/panel, seçme kipi editor/comp-pick.
 * Bir modül en çok bir bileşene üyedir. Kapalı bileşen tek kutu olarak çizilir:
 * - girişleri: üyelerin içeriden beslenmeyen görüntü / 3B / sayı girişleri (bağlı ya da boş),
 * - çıkışları: dışarıya bağlanan ya da bileşen içinde tüketilmeyen üye çıkışları,
 * - ayar bağlantıları: dışarıdan bir üye ayarına gelen sayı kabloları.
 */
export const COMP_ID = /^cmp\d{1,5}$/;
export const MAX_COMP_NODES = 64;
export const MAX_COMP_NAME = 40;
export const MAX_PUB = 24;

export interface CompIn {
  n: string;
  i: number;
  t: PortType;
}
export interface CompOut {
  n: string;
  t: PortType;
}
export interface CompParam {
  n: string;
  k: string;
}
export interface CompPorts {
  ins: CompIn[];
  outs: CompOut[];
  params: CompParam[];
}

export const compById = (id: string | null | undefined): Comp | undefined =>
  id ? G.comps.find((c) => c.id === id) : undefined;

/** Modülün üye olduğu bileşen. */
export const compOf = (nodeId: string, comps: Comp[] = G.comps): Comp | undefined =>
  comps.find((c) => c.nodes.includes(nodeId));

/** Modül kapalı bir bileşenin içinde mi (kutu çizilir, modülün kendisi gizlenir). */
export const collapsedComp = (nodeId: string): Comp | undefined => {
  const c = compOf(nodeId);
  return c && !c.open ? c : undefined;
};

export function newCompId(comps: Comp[] = G.comps): string {
  let m = 0;
  for (const c of comps) m = Math.max(m, parseInt(c.id.slice(3)) || 0);
  return 'cmp' + (m + 1);
}

/** Bileşenin girişleri, çıkışları ve dışarıdan gelen ayar bağlantıları. */
export function compPorts(
  c: Comp,
  wires: Wire[] = G.wires,
  byId: Map<string, GraphNode> = IDX.byId,
  defs: Record<string, NodeDef> = T,
): CompPorts {
  const mem = new Set(c.nodes);
  const ins: CompIn[] = [];
  const outs: CompOut[] = [];
  const params: CompParam[] = [];
  for (const id of c.nodes) {
    const n = byId.get(id);
    const d = n && defs[n.type];
    if (!n || !d) continue;
    d.ins.forEach((p, i) => {
      const w = wires.find((x) => x.k == null && x.b === id && x.i === i);
      if (!w || !mem.has(w.a)) ins.push({ n: id, i, t: p.t });
    });
    if (d.out) {
      const uses = wires.filter((x) => x.a === id);
      if (!uses.length || uses.some((x) => !mem.has(x.b))) outs.push({ n: id, t: d.out });
    }
    for (const w of wires) if (w.k != null && w.b === id && !mem.has(w.a)) params.push({ n: id, k: w.k });
  }
  // dışarıya bağlı çıkış önce (ana çıkış), sonra içeride tüketilmeyenler
  outs.sort(
    (a, b) =>
      Number(wires.some((x) => x.a === b.n && !mem.has(x.b))) - Number(wires.some((x) => x.a === a.n && !mem.has(x.b))),
  );
  return { ins, outs, params };
}

/** Kapalı kutuda küçük önizlemesi gösterilen ana çıkış (görüntü çıkışı tercih edilir). */
export function mainOut(c: Comp): string | null {
  const { outs } = compPorts(c);
  return (outs.find((o) => o.t !== 'num') ?? outs[0])?.n ?? c.nodes[c.nodes.length - 1] ?? null;
}

/** Seçilen modülden geriye (onu besleyen bütün zincir), başka bileşene üye olmayanlar. */
export function upstream(id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const st = [id];
  while (st.length) {
    const x = st.pop() as string;
    if (seen.has(x)) continue;
    seen.add(x);
    const n = IDX.byId.get(x);
    if (!n || compOf(x)) continue;
    out.push(x);
    for (const w of IDX.into.get(x) ?? []) st.push(w.a);
  }
  return out.slice(0, MAX_COMP_NODES);
}

/** Yeni bileşen (kapalı). Başka bileşene üye olan modüller alınmaz. */
export function createComp(ids: string[], name: string): Comp | null {
  const nodes = [...new Set(ids)].filter((id) => IDX.byId.has(id) && !compOf(id)).slice(0, MAX_COMP_NODES);
  if (!nodes.length) return null;
  // ekrandaki sıraya göre (soldan sağa): kutuda girişler ve ayarlar okunaklı dizilsin
  nodes.sort((a, b) => (IDX.byId.get(a)?.x ?? 0) - (IDX.byId.get(b)?.x ?? 0));
  const c: Comp = { id: newCompId(), name: name.slice(0, MAX_COMP_NAME), open: false, nodes, pub: [] };
  G.comps.push(c);
  graphChanged();
  return c;
}

/** Grubu çözer: modüller kalır. */
export function ungroup(id: string): void {
  G.comps = G.comps.filter((c) => c.id !== id);
  graphChanged();
}

/** Bileşeni üyeleriyle siler. */
export function deleteComp(id: string): Comp | null {
  const c = compById(id);
  if (!c) return null;
  G.comps = G.comps.filter((x) => x !== c);
  for (const n of [...c.nodes]) deleteNode(n);
  graphChanged();
  return c;
}

export function setOpen(c: Comp, open: boolean): void {
  c.open = open;
  graphChanged();
}

/** Bütün üyeleri birlikte taşır. */
export function moveComp(c: Comp, dx: number, dy: number, from: Map<string, [number, number]>): void {
  for (const id of c.nodes) {
    const n = IDX.byId.get(id);
    const o = from.get(id);
    if (n && o) {
      n.x = Math.round(o[0] + dx);
      n.y = Math.round(o[1] + dy);
    }
  }
}

const valueParam = (type: string | undefined, k: string, defs: Record<string, NodeDef> = T) => {
  const p = type ? defs[type]?.ps.find((q) => q.k === k) : undefined;
  return p && p.t !== 'grp' && hasValue(p) ? p : null;
};

/** Ayarı bileşen panelinde göster / gizle. */
export function togglePub(c: Comp, n: string, k: string): boolean {
  const i = c.pub.findIndex((p) => p.n === n && p.k === k);
  if (i >= 0) {
    c.pub.splice(i, 1);
    return false;
  }
  if (!c.nodes.includes(n) || !valueParam(IDX.byId.get(n)?.type, k) || c.pub.length >= MAX_PUB) return false;
  c.pub.push({ n, k });
  invalidate();
  return true;
}

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose | null => (v && typeof v === 'object' ? (v as Loose) : null);

/** Dosyadan gelen bileşenleri doğrular: geçersiz kimlik, olmayan ya da başka bileşende olan üye atılır. */
export function normalizeComps(raw: unknown, types: Map<string, string>, defs: Record<string, NodeDef> = T): Comp[] {
  const out: Comp[] = [];
  const used = new Set<string>();
  const ids = new Set<string>();
  for (const r of Array.isArray(raw) ? (raw as unknown[]) : []) {
    const c = obj(r);
    if (!c || typeof c.id !== 'string' || !COMP_ID.test(c.id) || ids.has(c.id)) continue;
    const nodes = (Array.isArray(c.nodes) ? (c.nodes as unknown[]) : [])
      .filter((x): x is string => typeof x === 'string' && types.has(x) && !used.has(x))
      .filter((x, i, a) => a.indexOf(x) === i)
      .slice(0, MAX_COMP_NODES);
    if (!nodes.length) continue;
    nodes.forEach((x) => used.add(x));
    ids.add(c.id);
    const pub: Comp['pub'] = [];
    for (const pr of Array.isArray(c.pub) ? (c.pub as unknown[]) : []) {
      const p = obj(pr);
      const n = typeof p?.n === 'string' ? p.n : '';
      const k = typeof p?.k === 'string' ? p.k : '';
      if (!nodes.includes(n) || !valueParam(types.get(n), k, defs)) continue;
      if (pub.some((x) => x.n === n && x.k === k) || pub.length >= MAX_PUB) continue;
      pub.push({ n, k });
    }
    const name = typeof c.name === 'string' ? c.name.trim().slice(0, MAX_COMP_NAME) : '';
    out.push({ id: c.id, name, open: !!c.open, nodes, pub });
  }
  return out;
}

/* ---------- kütüphane için anlık görüntü ---------- */

/** Konumdan bağımsız bileşen tarifi: kütüphaneye kaydedilir, yeniden eklenebilir, çoğaltılabilir. */
export interface CompSnap {
  name: string;
  /** k: tarif içi anahtar (ör. "a", "b"), x/y bileşenin sol üstüne göre */
  nodes: { k: string; type: string; x: number; y: number; p: Params }[];
  wires: { a: string; b: string; i?: number; k?: string; lo?: number; hi?: number }[];
  pub: { n: string; k: string }[];
}

export function snapshot(c: Comp): CompSnap {
  const ns = c.nodes.map((id) => IDX.byId.get(id)).filter((n): n is GraphNode => !!n);
  const x0 = Math.min(...ns.map((n) => n.x));
  const y0 = Math.min(...ns.map((n) => n.y));
  const key = new Map(ns.map((n, i) => [n.id, 'n' + i]));
  return {
    name: c.name,
    nodes: ns.map((n) => ({
      k: key.get(n.id) ?? '',
      type: n.type,
      x: n.x - x0,
      y: n.y - y0,
      p: JSON.parse(JSON.stringify(n.p)) as Params,
    })),
    wires: G.wires
      .filter((w) => key.has(w.a) && key.has(w.b))
      .map((w) => ({
        a: key.get(w.a) ?? '',
        b: key.get(w.b) ?? '',
        ...(w.k != null ? { k: w.k, lo: w.lo, hi: w.hi } : { i: w.i }),
      })),
    pub: c.pub.filter((p) => key.has(p.n)).map((p) => ({ n: key.get(p.n) ?? '', k: p.k })),
  };
}

/** Tarifin geçerli olup olmadığı (kütüphane dosyası bozulmuşsa ya da modül kaldırılmışsa eklenmez). */
export function validSnap(s: unknown, defs: Record<string, NodeDef> = T): s is CompSnap {
  const o = obj(s);
  if (!o || !Array.isArray(o.nodes) || !Array.isArray(o.wires) || !o.nodes.length) return false;
  if (o.nodes.length > MAX_COMP_NODES || o.wires.length > MAX_COMP_NODES * 8) return false;
  if (o.pub != null && !Array.isArray(o.pub)) return false;
  if (!(o.wires as unknown[]).every((w) => !!obj(w))) return false;
  if (!((o.pub as unknown[] | undefined) ?? []).every((q) => !!obj(q))) return false;
  return (o.nodes as unknown[]).every((n) => {
    const m = obj(n);
    return !!m && typeof m.k === 'string' && typeof m.type === 'string' && !!defs[m.type];
  });
}

/** Tarifi (x, y) konumuna yeni modüller olarak ekler ve kapalı bileşen kurar. */
export function instantiate(s: CompSnap, x: number, y: number): Comp | null {
  if (!validSnap(s)) return null;
  const ids = new Map<string, string>();
  for (const n of s.nodes) {
    const m = addNode(n.type, x + (Number(n.x) || 0), y + (Number(n.y) || 0), sanitize(n.type, n.p));
    ids.set(n.k, m.id);
  }
  for (const w of s.wires) {
    const a = ids.get(w.a);
    const b = ids.get(w.b);
    if (!a || !b) continue;
    const db = defOf(IDX.byId.get(b)?.type ?? '');
    const da = defOf(IDX.byId.get(a)?.type ?? '');
    if (w.k != null) {
      const p = db.ps.find((q) => q.k === w.k);
      if (p?.t === 'num' && da.out === 'num')
        G.wires.push({
          a,
          b,
          k: w.k,
          lo: Number(w.lo) || p.min,
          hi: Number.isFinite(Number(w.hi)) ? Number(w.hi) : p.max,
        });
    } else {
      const i = Number(w.i) | 0;
      if (db.ins[i]?.t === da.out) G.wires.push({ a, b, i });
    }
  }
  const c: Comp = {
    id: newCompId(),
    name: String(s.name ?? '').slice(0, MAX_COMP_NAME),
    open: false,
    nodes: [...ids.values()],
    pub: (s.pub ?? [])
      .map((p) => ({ n: ids.get(p.n) ?? '', k: p.k }))
      .filter((p) => p.n && valueParam(IDX.byId.get(p.n)?.type, p.k))
      .slice(0, MAX_PUB),
  };
  G.comps.push(c);
  graphChanged();
  return c;
}

/** Tariften gelen ayarlar: yalnız modülün bildiği ayarlar, türüne uygun değerlerle. */
function sanitize(type: string, p: Params): Params {
  const out: Params = {};
  for (const q of defOf(type).ps) {
    if (!hasValue(q) && q.t !== 'file') continue;
    const v = p?.[q.k];
    if (q.t === 'num' && typeof v === 'number' && Number.isFinite(v)) out[q.k] = Math.min(q.max, Math.max(q.min, v));
    else if (q.t === 'sel' && typeof v === 'number') out[q.k] = Math.min(q.count - 1, Math.max(0, v | 0));
    else if (q.t === 'bool' && typeof v === 'number') out[q.k] = v ? 1 : 0;
    else if (typeof v === 'string' && q.t !== 'num' && q.t !== 'sel' && q.t !== 'bool') out[q.k] = v.slice(0, 20000);
  }
  return out;
}
