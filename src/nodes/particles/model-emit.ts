import type { Geo } from '../../core/types';
import { gl } from '../../core/gl/context';
import { setSampling } from '../../core/gl/target';
import { seeded } from '../../core/math';
import { isCustom, meshData, type MeshData } from '../three-d/meshes';

/**
 * 3B modelden yayma: bağlı Geometri'nin yüzeyinden alana göre ağırlıklı örnek noktalar.
 * Doku düzeni (64 × 96, RGBA32F): satır 0–31 konum, 32–63 normal, 64–95 kopya rengi.
 */
export const MODEL_W = 64;
export const MODEL_ROWS = 32;
export const MODEL_N = MODEL_W * MODEL_ROWS;

/** Üçgen ağın yüzeyinden count nokta (yerel uzay): [px,py,pz,nx,ny,nz]×count. Alana göre ağırlıklı; saf fonksiyon. */
export function surfaceSamples(md: MeshData, count: number, rnd: () => number): Float32Array {
  const out = new Float32Array(count * 6);
  const tris = md.I.length / 3;
  if (!tris) return out;
  const cum = new Float64Array(tris);
  const P = md.P;
  const v = (i: number, c: number) => P[(md.I[i] ?? 0) * 3 + c] ?? 0;
  let total = 0;
  for (let t = 0; t < tris; t++) {
    const ax = v(t * 3 + 1, 0) - v(t * 3, 0);
    const ay = v(t * 3 + 1, 1) - v(t * 3, 1);
    const az = v(t * 3 + 1, 2) - v(t * 3, 2);
    const bx = v(t * 3 + 2, 0) - v(t * 3, 0);
    const by = v(t * 3 + 2, 1) - v(t * 3, 1);
    const bz = v(t * 3 + 2, 2) - v(t * 3, 2);
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    total += Math.hypot(cx, cy, cz) * 0.5;
    cum[t] = total;
  }
  for (let k = 0; k < count; k++) {
    const x = rnd() * total;
    let lo = 0;
    let hi = tris - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if ((cum[m] ?? 0) < x) lo = m + 1;
      else hi = m;
    }
    // üçgen içinde düzgün dağılım (karekök hilesi)
    const r1 = Math.sqrt(rnd());
    const r2 = rnd();
    const w0 = 1 - r1;
    const w1 = r1 * (1 - r2);
    const w2 = r1 * r2;
    const a = (md.I[lo * 3] ?? 0) * 3;
    const b = (md.I[lo * 3 + 1] ?? 0) * 3;
    const d = (md.I[lo * 3 + 2] ?? 0) * 3;
    for (let c = 0; c < 3; c++) {
      out[k * 6 + c] = w0 * (P[a + c] ?? 0) + w1 * (P[b + c] ?? 0) + w2 * (P[d + c] ?? 0);
      out[k * 6 + 3 + c] = w0 * (md.N[a + c] ?? 0) + w1 * (md.N[b + c] ?? 0) + w2 * (md.N[d + c] ?? 0);
    }
  }
  return out;
}

const LOCAL = new Map<number, Float32Array>();
/** İçe aktarılan modellerin örnekleri ağ nesnesine bağlı tutulur: model değişince eskisi kendiliğinden bırakılır. */
const LOCAL_CUSTOM = new WeakMap<MeshData, Float32Array>();
function samplesOf(shape: number): Float32Array {
  if (isCustom(shape)) {
    const md = meshData(shape);
    let s = LOCAL_CUSTOM.get(md);
    if (!s) LOCAL_CUSTOM.set(md, (s = surfaceSamples(md, MODEL_N, seeded(777))));
    return s;
  }
  let s = LOCAL.get(shape);
  if (!s) LOCAL.set(shape, (s = surfaceSamples(meshData(shape), MODEL_N, seeded(777 + shape))));
  return s;
}
const DATA = new Float32Array(MODEL_W * MODEL_ROWS * 3 * 4);

/** Örnekleri her kopyanın dönüşümüyle dünya uzayına taşır (kopyalar örnekleri sırayla paylaşır). Saf (DATA'ya yazar). */
export function fillModel(geo: Geo, out: Float32Array = DATA): Float32Array {
  const loc = samplesOf(geo.shape);
  const inst = geo.inst;
  const block = MODEL_N * 4;
  for (let i = 0; i < MODEL_N; i++) {
    const it = inst[i % Math.max(inst.length, 1)];
    const m = it?.m;
    const px = loc[i * 6] ?? 0;
    const py = loc[i * 6 + 1] ?? 0;
    const pz = loc[i * 6 + 2] ?? 0;
    const nx = loc[i * 6 + 3] ?? 0;
    const ny = loc[i * 6 + 4] ?? 0;
    const nz = loc[i * 6 + 5] ?? 0;
    const o = i * 4;
    if (m) {
      out[o] = (m[0] ?? 0) * px + (m[4] ?? 0) * py + (m[8] ?? 0) * pz + (m[12] ?? 0);
      out[o + 1] = (m[1] ?? 0) * px + (m[5] ?? 0) * py + (m[9] ?? 0) * pz + (m[13] ?? 0);
      out[o + 2] = (m[2] ?? 0) * px + (m[6] ?? 0) * py + (m[10] ?? 0) * pz + (m[14] ?? 0);
      const tx = (m[0] ?? 0) * nx + (m[4] ?? 0) * ny + (m[8] ?? 0) * nz;
      const ty = (m[1] ?? 0) * nx + (m[5] ?? 0) * ny + (m[9] ?? 0) * nz;
      const tz = (m[2] ?? 0) * nx + (m[6] ?? 0) * ny + (m[10] ?? 0) * nz;
      const l = Math.hypot(tx, ty, tz) || 1;
      out[block + o] = tx / l;
      out[block + o + 1] = ty / l;
      out[block + o + 2] = tz / l;
    } else {
      out[o] = px;
      out[o + 1] = py;
      out[o + 2] = pz;
      out[block + o] = nx;
      out[block + o + 1] = ny;
      out[block + o + 2] = nz;
    }
    out[o + 3] = 1;
    out[block + o + 3] = 0;
    const c = it?.c ?? [1, 1, 1];
    out[block * 2 + o] = c[0];
    out[block * 2 + o + 1] = c[1];
    out[block * 2 + o + 2] = c[2];
    out[block * 2 + o + 3] = 1;
  }
  return out;
}

/** Model dokusunu (yoksa kurar) günceller ve döner. */
export function uploadModel(tex: WebGLTexture | null, geo: Geo): WebGLTexture | null {
  const t = tex ?? gl.createTexture();
  if (!t) return null;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MODEL_W, MODEL_ROWS * 3, 0, gl.RGBA, gl.FLOAT, fillModel(geo));
  setSampling(gl.NEAREST, gl.CLAMP_TO_EDGE);
  return t;
}
