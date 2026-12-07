import { ASPECTS, G, IDX, QUALITY, RT, S, liveMaxQFor, newRuntime, resolutionFor } from '../core/state';
import { COARSE } from '../core/dom';
import { ui } from '../core/bus';
import { clamp } from '../core/math';
import { killTarget } from '../core/gl/target';
import { caps } from '../core/gl/context';
import type { Comp, GraphNode, NodeDef, Params, Wire } from '../core/types';
import { T, defOf } from './defs';
import { curveStr, curveVals, hasValue } from './params';
import { disposeRuntime, graphChanged } from './model';
import { normalizeCues, type Cues } from '../live/cue-data';
import { ASSET_ID } from '../library/assets';
import { emptyAnim, normalizeAnim, type Anim } from '../live/anim';
import { normalizeComps } from './comps';

export const PROJECT_VERSION = 2;
const MAX_TEXT = 2000;
const MAX_CODE = 20000;

export interface ProjectFile {
  app: 'ilmek';
  v: number;
  res: { q: number; a: number };
  nodes: GraphNode[];
  wires: Wire[];
  /** bileşenler (modül grupları; varsa yazılır) */
  comps?: Comp[];
  /** sahne hafızası (en az bir yuva doluysa yazılır) */
  cues?: Cues;
  /** zaman çizelgesi (anahtar kare varsa ya da süre/kip değiştiyse yazılır) */
  anim?: Anim;
  /** sahne kipinde gösterilen ayarlar ('modül|ayar'; varsa yazılır) */
  stage?: string[];
  /** geçmişteki kimlik: yoksa yüklenince yenisi verilir (hazır sahne, içe aktarılan dosya, paylaşım bağlantısı) */
  sid?: string;
  name?: string;
}

const SID = /^[a-z0-9]{6,32}$/;
export const MAX_NAME = 80;
/** Yeni proje kimliği (zaman + rastgele; çakışma olasılığı ihmal edilebilir). */
export const newSid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function serialize(): ProjectFile {
  return {
    app: 'ilmek',
    v: PROJECT_VERSION,
    res: { q: S.res.q, a: S.res.a },
    nodes: G.nodes.map((n) => ({ id: n.id, type: n.type, x: n.x, y: n.y, p: { ...n.p } })),
    wires: G.wires.map((w) => ({ ...w })),
    ...(G.comps.length
      ? { comps: G.comps.map((c) => ({ ...c, nodes: [...c.nodes], pub: c.pub.map((p) => ({ ...p })) })) }
      : {}),
    ...(G.cues.some(Boolean) ? { cues: JSON.parse(JSON.stringify(G.cues)) as Cues } : {}),
    ...animOut(),
    ...(G.stage.length ? { stage: [...G.stage] } : {}),
    sid: G.sid,
    ...(G.name ? { name: G.name } : {}),
  };
}

/** Zaman çizelgesi: yalnız var olan modüllerin izleri, boşsa hiç yazılmaz. */
function animOut(): { anim?: Anim } {
  const a = normalizeAnim(G.anim, (id, k) => numParamOf(IDX.byId.get(id)?.type, k, T));
  return a ? { anim: a } : {};
}
function numParamOf(type: string | undefined, k: string, defs: Record<string, NodeDef>) {
  const p = type ? defs[type]?.ps.find((q) => q.k === k) : undefined;
  return p && p.t === 'num' ? { min: p.min, max: p.max } : null;
}

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose | null => (v && typeof v === 'object' ? (v as Loose) : null);

/**
 * Dışarıdan gelen (dosya, localStorage) proje verisini doğrular ve onarır. Saf fonksiyon:
 * bilinmeyen modüller, bozuk değerler, uyumsuz ya da yinelenen bağlantılar atılır; eksik ayarlar varsayılanı alır.
 */
export function normalize(input: unknown, defs: Record<string, NodeDef> = T, fallbackQ = 1): ProjectFile {
  const g = obj(input);
  const res = obj(g?.res);
  const out: ProjectFile = {
    app: 'ilmek',
    v: PROJECT_VERSION,
    res: {
      q: res ? clamp(Number(res.q) | 0, 0, QUALITY.length - 1) : fallbackQ,
      a: res ? clamp(Number(res.a) | 0, 0, ASPECTS.length - 1) : 0,
    },
    nodes: [],
    wires: [],
  };
  const ids = new Set<string>();
  const nodes = Array.isArray(g?.nodes) ? (g.nodes as unknown[]) : [];
  for (const raw of nodes) {
    const n = obj(raw);
    if (!n) continue;
    const type = String(n.type);
    const d = defs[type];
    const id = n.id;
    if (!d || typeof id !== 'string' || !/^[a-z]{2,16}\d{1,5}$/.test(id) || ids.has(id)) continue;
    ids.add(id);
    const src = obj(n.p) ?? {};
    const p: Params = {};
    for (const q of d.ps) {
      // dosya ayarı: yalnız dosya deposundaki içerik özeti saklanır
      if (q.t === 'file' && typeof src[q.k] === 'string' && ASSET_ID.test(src[q.k] as string))
        p[q.k] = src[q.k] as string;
      if (!hasValue(q)) continue;
      const v = src[q.k];
      if (q.t === 'num') {
        const x = Number(v);
        p[q.k] = v !== undefined && v !== null && v !== '' && isFinite(x) ? x : q.v;
      } else if (q.t === 'sel') p[q.k] = v === undefined ? q.v : clamp(Number(v) | 0, 0, q.count - 1);
      else if (q.t === 'bool') p[q.k] = v === undefined ? q.v : v ? 1 : 0;
      else if (q.t === 'col') p[q.k] = typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : q.v;
      else if (q.t === 'curve') p[q.k] = curveStr(curveVals(v, q.v));
      else p[q.k] = typeof v === 'string' ? v.slice(0, q.t === 'text' && q.code ? MAX_CODE : MAX_TEXT) : q.v;
    }
    out.nodes.push({ id, type, x: Number(n.x) || 0, y: Number(n.y) || 0, p });
  }
  const typeOf = new Map(out.nodes.map((n) => [n.id, n.type]));
  const wires = Array.isArray(g?.wires) ? (g.wires as unknown[]) : [];
  for (const raw of wires) {
    const w = obj(raw);
    if (!w) continue;
    const a = String(w.a);
    const b = String(w.b);
    const ta = typeOf.get(a);
    const tb = typeOf.get(b);
    if (!ta || !tb || a === b) continue;
    const da = defs[ta];
    const db = defs[tb];
    if (!da || !db) continue;
    if (w.k != null) {
      const p = db.ps.find((q) => q.k === w.k && q.t === 'num');
      if (!p || p.t !== 'num' || da.out !== 'num') continue;
      if (out.wires.some((x) => x.b === b && x.k === p.k)) continue;
      const lo = Number(w.lo);
      const hi = Number(w.hi);
      out.wires.push({ a, b, k: p.k, lo: isFinite(lo) ? lo : p.min, hi: isFinite(hi) ? hi : p.max });
    } else {
      const i = Number(w.i) | 0;
      const inp = db.ins[i];
      if (!inp || da.out !== inp.t) continue;
      if (out.wires.some((x) => x.k == null && x.b === b && x.i === i)) continue;
      out.wires.push({ a, b, i });
    }
  }
  const types = new Map(out.nodes.map((n) => [n.id, n.type]));
  const comps = normalizeComps(g?.comps, types, defs);
  if (comps.length) out.comps = comps;
  const anim = normalizeAnim(g?.anim, (id, k) => numParamOf(types.get(id), k, defs));
  if (anim) out.anim = anim;
  const cues = normalizeCues(g?.cues, out.nodes, (t) => defs[t]);
  if (cues.some(Boolean)) out.cues = cues;
  const stage = normalizeStage(g?.stage, out.nodes, defs);
  if (stage.length) out.stage = stage;
  if (typeof g?.sid === 'string' && SID.test(g.sid)) out.sid = g.sid;
  if (typeof g?.name === 'string' && g.name.trim()) out.name = g.name.trim().slice(0, MAX_NAME);
  return out;
}

/** Bu cihazda canlı çalışabilecek en yüksek kalite indeksi (telefonda 1080p, bilgisayarda 4K'ya kadar). */
export const liveMaxQ = (): number => liveMaxQFor(COARSE, caps?.maxTex || 4096);

/** Sahne kipinde gösterilebilen ayar türleri. */
export const STAGE_TYPES = new Set(['num', 'bool', 'sel', 'col']);
export const MAX_STAGE = 32;

/** Sahne listesi: yalnız var olan modüllerin gösterilebilen ayarları, tekrarsız. */
export function normalizeStage(v: unknown, nodes: GraphNode[], defs: Record<string, NodeDef> = T): string[] {
  if (!Array.isArray(v)) return [];
  const types = new Map(nodes.map((n) => [n.id, n.type]));
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string' || out.includes(x)) continue;
    const [id = '', k = ''] = x.split('|');
    const d = defs[types.get(id) ?? ''];
    const p = d?.ps.find((q) => q.k === k);
    if (p && STAGE_TYPES.has(p.t)) out.push(x);
    if (out.length >= MAX_STAGE) break;
  }
  return out;
}

/** Çıkış çözünürlüğünü uygular; bütün modül dokuları yeni boyutta yeniden kurulur. Proje cihazın
 * kaldıramayacağı bir kalitede kaydedildiyse (ör. 4K proje telefonda) canlıda cihazın en yükseği kullanılır;
 * dosyadaki değer korunur. */
export function applyRes(): void {
  [S.W, S.H] = resolutionFor(Math.min(S.res.q, liveMaxQ()), S.res.a);
  // geniş en-boyda uzun kenar ekran kartının sınırını aşmasın (oran korunur)
  const lim = caps?.maxTex || 4096;
  if (Math.max(S.W, S.H) > lim) {
    const k = lim / Math.max(S.W, S.H);
    S.W = Math.floor((S.W * k) / 2) * 2;
    S.H = Math.floor((S.H * k) / 2) * 2;
  }
  S.TW = Math.floor(S.W / 4);
  S.TH = Math.floor(S.H / 4);
  for (const rt of RT.values()) {
    for (const k in rt.tg) {
      const tg = rt.tg[k];
      if (tg) killTarget(tg);
    }
    rt.tg = {};
    rt.out = null;
  }
  ui.onResolution();
}

/** Projeyi yükler. fresh: bütün çalışma durumu (medya, simülasyonlar) sıfırlanır. */
export function restore(input: unknown, fresh = false): void {
  const g = normalize(input, T, S.res.q);
  if (fresh) {
    for (const [id, rt] of RT) {
      ui.unmount(id);
      disposeRuntime(IDX.byId.get(id)?.type ?? null, rt);
    }
    RT.clear();
  }
  const nt = new Map(g.nodes.map((n) => [n.id, n.type]));
  for (const [id, rt] of RT) {
    const old = IDX.byId.get(id);
    if (!nt.has(id) || (old && nt.get(id) !== old.type)) {
      ui.unmount(id);
      disposeRuntime(old?.type ?? null, rt);
      RT.delete(id);
    }
  }
  const resChanged = g.res.q !== S.res.q || g.res.a !== S.res.a;
  G.nodes = g.nodes;
  G.wires = g.wires;
  G.comps = g.comps ?? [];
  G.cues = g.cues ?? [];
  G.anim = g.anim ?? emptyAnim();
  G.stage = g.stage ?? [];
  G.sid = g.sid ?? newSid();
  G.name = g.name ?? '';
  S.res.q = g.res.q;
  S.res.a = g.res.a;
  if (resChanged) applyRes();
  IDX.byId = new Map(G.nodes.map((n) => [n.id, n]));
  for (const n of G.nodes) if (!RT.has(n.id)) RT.set(n.id, newRuntime());
  ui.remountAll();
  graphChanged();
  if (S.sel && !IDX.byId.has(S.sel)) S.sel = null;
  ui.select(S.sel, true);
}

export { defOf };
