import { gl, EMPTY, QUAD } from '../core/gl/context';
import { prog, u1, u2, u3v, ui as uInt, type Program } from '../core/gl/program';
import { makeTarget, killTarget } from '../core/gl/target';
import { rgb } from '../core/math';
import { G, IDX, NEEDED, RT, S, VISIBLE } from '../core/state';
import { ui } from '../core/bus';
import type { GraphNode, ParamDef, Runtime, Target } from '../core/types';
import { defOf } from './defs';
import { animTime, sample } from '../live/anim';

/**
 * Sayısal ayarın anlık değeri: bir sayı modülüne bağlıysa lo→hi aralığına eşlenir; anahtar kareleri varsa
 * zaman çizelgesindeki değer; yoksa ayarın kendisi.
 */
export function P(n: GraphNode, k: string): number {
  const id = n.id + '|' + k;
  const w = IDX.paramWire.get(id);
  if (w) {
    const s = RT.get(w.a);
    const lo = w.lo ?? 0;
    const hi = w.hi ?? 1;
    return lo + (hi - lo) * (s ? s.val : 0);
  }
  const tr = G.anim.tracks[id];
  if (tr?.length) return sample(tr, tlTime());
  return Number(n.p[k]) || 0;
}
/** Zaman çizelgesinin şu anki zamanı (sn). */
export const tlTime = (): number => animTime(S.time, G.anim.len, G.anim.mode);
/** Seçim / açık-kapalı değeri (tamsayı). */
export const sel = (n: GraphNode, k: string): number => Number(n.p[k]) | 0;
export const str = (n: GraphNode, k: string): string => String(n.p[k] ?? '');

/** i. görüntü girişine bağlı dokuyu verir. */
export function inTex(n: GraphNode, i: number): WebGLTexture | null {
  const w = IDX.inWire.get(n.id + '|' + i);
  if (!w) return null;
  const s = IDX.byId.get(w.a);
  if (!s || defOf(s.type).out !== 'img') return null;
  return RT.get(w.a)?.out ?? null;
}
/** i. sayı girişinin değeri (bağlı değilse null). */
export function inNum(n: GraphNode, i: number): number | null {
  const w = IDX.inWire.get(n.id + '|' + i);
  const s = w && RT.get(w.a);
  return s ? s.val : null;
}

/** i. girişe bağlı modülün kimliği (bağlı değilse null). */
export function inSource(n: GraphNode, i: number): string | null {
  return IDX.inWire.get(n.id + '|' + i)?.a ?? null;
}

/** Modülün adlandırılmış hedef dokusu; çözünürlük değişince yeniden kurulur. */
export function tgt(rt: Runtime, name: string, depth = false): Target {
  let t = rt.tg[name];
  if (!t || t.w !== S.W || t.h !== S.H) {
    if (t) killTarget(t);
    t = rt.tg[name] = makeTarget(S.W, S.H, depth);
  }
  return t;
}

const UNAME = new WeakMap<ParamDef, string>();
const uname = (p: ParamDef): string => {
  let s = UNAME.get(p);
  if (!s) UNAME.set(p, (s = 'u_' + p.k));
  return s;
};

/** Ayarları u_<anahtar> uniform'larına aktarır. */
export function setParams(pg: Program, n: GraphNode): void {
  for (const p of defOf(n.type).ps) {
    if (p.t === 'num') {
      let v = P(n, p.k);
      if (p.step >= 1) v = Math.round(v);
      u1(pg, uname(p), v);
    } else if (p.t === 'sel' || p.t === 'bool') u1(pg, uname(p), sel(n, p.k));
    else if (p.t === 'col') u3v(pg, uname(p), rgb(n.p[p.k]));
  }
}

/** Tek tam ekran geçiş: girişleri t0..t2'ye bağlar, ayarları aktarır, çizer. */
export function pass(
  pg: Program,
  tg: Target,
  n: GraphNode | null,
  ins: (WebGLTexture | null)[],
  extra?: (pg: Program) => void,
): void {
  gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb);
  gl.viewport(0, 0, tg.w, tg.h);
  gl.useProgram(pg.p);
  u2(pg, 'uRes', S.W, S.H);
  u1(pg, 'uTime', S.timeW);
  for (let i = 0; i < 3; i++) {
    const x = ins[i] ?? null;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, x ?? EMPTY);
    uInt(pg, 't' + i, i);
    u1(pg, 'h' + i, x ? 1 : 0);
  }
  if (n) setParams(pg, n);
  if (extra) extra(pg);
  gl.bindVertexArray(QUAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** `fs` gövdeli modüllerin varsayılan çalıştırıcısı. */
export function simple(n: GraphNode, rt: Runtime): void {
  const d = defOf(n.type);
  const tg = tgt(rt, 'o');
  pass(
    prog(n.type),
    tg,
    n,
    d.ins.map((_, i) => inTex(n, i)),
  );
  rt.out = tg.tex;
}

/** Görünen modüller + önizleme hedefi ve onların bütün kaynakları hesaplanır. */
export function computeNeeded(): void {
  NEEDED.clear();
  const st = [...VISIBLE];
  if (S.viewTarget) st.push(S.viewTarget);
  // görüntü okuyan sayı modülleri (Takip Verisi) her zaman hesaplanır: kaynakları da gerekir
  for (const n of G.nodes) if (defOf(n.type).pull) st.push(n.id);
  if (S.liveOut) st.push(...S.outIds);
  while (st.length) {
    const id = st.pop() as string;
    if (NEEDED.has(id)) continue;
    NEEDED.add(id);
    for (const w of IDX.into.get(id) ?? []) st.push(w.a);
  }
}

/** Topolojik sırayla bütün gerekli modülleri çalıştırır. Hatalar modülün üstünde gösterilir. */
export function evaluate(): void {
  for (const n of IDX.order) {
    const d = defOf(n.type);
    const rt = RT.get(n.id);
    if (!rt) continue;
    try {
      if (d.out === 'num' && d.num) {
        rt.val = Number(d.num(n, rt)) || 0;
        rt.hi = (rt.hi + 1) & 63;
        rt.hist[rt.hi] = rt.val;
      } else if (NEEDED.has(n.id)) {
        if (d.run) d.run(n, rt);
        else simple(n, rt);
      }
      if (rt.err) {
        rt.err = null;
        ui.setNodeError(n.id, null);
      }
    } catch (e) {
      if (!rt.err) {
        rt.err = String(e instanceof Error ? e.message : e).slice(0, 300);
        ui.setNodeError(n.id, rt.err);
        console.warn(n.id, e);
        if (S.sel === n.id) ui.renderPanel();
      }
      rt.out = null;
    }
  }
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
}
