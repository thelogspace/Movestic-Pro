import type { MeshData } from './meshes';

/**
 * Wavefront .obj okuyucu (kendi kodumuz). Konum (v), doku (vt) ve normal (vn) satırlarını, çokgen yüzleri (f)
 * yelpaze üçgenlemeyle okur; negatif (sondan sayılan) indisleri destekler. Malzeme, grup ve eğri satırları
 * yok sayılır. Model ortalanır ve en uzun yarı boyu 0,5 olacak biçimde ölçeklenir (diğer şekillerle aynı boy).
 * Normal yoksa yüzey alanına göre ağırlıklı yumuşak normaller hesaplanır.
 */
export const OBJ_MAX_TRIS = 1_500_000;

export interface ObjResult {
  mesh: MeshData;
  tris: number;
}

/** Saf fonksiyon. Geçersiz ya da boş dosyada hata fırlatır. */
export function parseObj(text: string): ObjResult {
  const v: number[] = [];
  const vt: number[] = [];
  const vn: number[] = [];
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const seen = new Map<string, number>();
  let hasN = true;
  let tris = 0;

  const vertex = (tok: string): number => {
    const [a = '', b = '', c = ''] = tok.split('/');
    const res = (s: string, len: number): number => {
      const k = parseInt(s, 10);
      if (!isFinite(k) || k === 0) return -1;
      return k < 0 ? len + k : k - 1;
    };
    const pi = res(a, v.length / 3);
    if (pi < 0 || pi * 3 >= v.length) throw new Error('index');
    const ti = b ? res(b, vt.length / 2) : -1;
    const ni = c ? res(c, vn.length / 3) : -1;
    const key = pi + '/' + ti + '/' + ni; // çözülmüş indisler: "-1" ile "3" aynı köşeyse paylaşılır
    let id = seen.get(key);
    if (id !== undefined) return id;
    P.push(v[pi * 3] ?? 0, v[pi * 3 + 1] ?? 0, v[pi * 3 + 2] ?? 0);
    U.push(ti >= 0 ? (vt[ti * 2] ?? 0) : 0, ti >= 0 ? (vt[ti * 2 + 1] ?? 0) : 0);
    if (ni >= 0 && ni * 3 < vn.length) N.push(vn[ni * 3] ?? 0, vn[ni * 3 + 1] ?? 0, vn[ni * 3 + 2] ?? 1);
    else {
      hasN = false;
      N.push(0, 0, 0);
    }
    id = P.length / 3 - 1;
    seen.set(key, id);
    return id;
  };

  let start = 0;
  const L = text.length;
  while (start < L) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = L;
    const line = text.slice(start, end).trim();
    start = end + 1;
    if (line.length < 2 || line.charCodeAt(0) === 35 /* # */) continue;
    const parts = line.split(/\s+/);
    const tag = parts[0];
    if (tag === 'v') v.push(+(parts[1] ?? 0) || 0, +(parts[2] ?? 0) || 0, +(parts[3] ?? 0) || 0);
    else if (tag === 'vt') vt.push(+(parts[1] ?? 0) || 0, +(parts[2] ?? 0) || 0);
    else if (tag === 'vn') vn.push(+(parts[1] ?? 0) || 0, +(parts[2] ?? 0) || 0, +(parts[3] ?? 0) || 0);
    else if (tag === 'f' && parts.length >= 4) {
      const ids = parts.slice(1).map(vertex);
      const a = ids[0] ?? 0;
      for (let i = 1; i + 1 < ids.length; i++) {
        I.push(a, ids[i] ?? 0, ids[i + 1] ?? 0);
        if (++tris > OBJ_MAX_TRIS) throw new Error('size');
      }
    }
  }
  if (!tris) throw new Error('empty');
  return { mesh: finishMesh(P, N, U, I, hasN), tris };
}

/**
 * Ortak son adım (OBJ ve glTF): model ortalanır, en uzun yarı boyu 0,5 olacak biçimde ölçeklenir; normal yoksa
 * alan ağırlıklı yumuşak normaller hesaplanır, varsa birim uzunluğa getirilir. Dizileri yerinde değiştirir.
 */
export function finishMesh(P: number[], N: number[], U: number[], I: number[], hasN: boolean): MeshData {
  // ortala ve ölçekle
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3)
    for (let c = 0; c < 3; c++) {
      const x = P[i + c] ?? 0;
      if (x < (mn[c] ?? 0)) mn[c] = x;
      if (x > (mx[c] ?? 0)) mx[c] = x;
    }
  const ctr = [0, 1, 2].map((c) => ((mn[c] ?? 0) + (mx[c] ?? 0)) / 2);
  const half = Math.max(...[0, 1, 2].map((c) => ((mx[c] ?? 0) - (mn[c] ?? 0)) / 2)) || 1;
  const k = 0.5 / half;
  for (let i = 0; i < P.length; i++) P[i] = ((P[i] ?? 0) - (ctr[i % 3] ?? 0)) * k;

  if (!hasN) smoothNormals(P, N, I);
  else
    for (let i = 0; i < N.length; i += 3) {
      const l = Math.hypot(N[i] ?? 0, N[i + 1] ?? 0, N[i + 2] ?? 0) || 1;
      N[i] = (N[i] ?? 0) / l;
      N[i + 1] = (N[i + 1] ?? 0) / l;
      N[i + 2] = (N[i + 2] ?? 1) / l;
    }
  return { P, N, U, I };
}

/** Aynı konumdaki köşeler normali paylaşır (doku dikişlerinde kırık görünmesin); alan ağırlıklı. */
function smoothNormals(P: number[], N: number[], I: number[]): void {
  const key = (i: number) => `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
  const grp = new Map<string, number>();
  const gid = new Int32Array(P.length / 3);
  for (let i = 0; i < gid.length; i++) {
    const s = key(i);
    let g = grp.get(s);
    if (g === undefined) grp.set(s, (g = grp.size));
    gid[i] = g;
  }
  const acc = new Float64Array(grp.size * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] ?? 0;
    const b = I[t + 1] ?? 0;
    const c = I[t + 2] ?? 0;
    const ux = (P[b * 3] ?? 0) - (P[a * 3] ?? 0);
    const uy = (P[b * 3 + 1] ?? 0) - (P[a * 3 + 1] ?? 0);
    const uz = (P[b * 3 + 2] ?? 0) - (P[a * 3 + 2] ?? 0);
    const wx = (P[c * 3] ?? 0) - (P[a * 3] ?? 0);
    const wy = (P[c * 3 + 1] ?? 0) - (P[a * 3 + 1] ?? 0);
    const wz = (P[c * 3 + 2] ?? 0) - (P[a * 3 + 2] ?? 0);
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    for (const q of [a, b, c]) {
      const g = (gid[q] ?? 0) * 3;
      acc[g] = (acc[g] ?? 0) + nx;
      acc[g + 1] = (acc[g + 1] ?? 0) + ny;
      acc[g + 2] = (acc[g + 2] ?? 0) + nz;
    }
  }
  for (let i = 0; i < gid.length; i++) {
    const g = (gid[i] ?? 0) * 3;
    const x = acc[g] ?? 0;
    const y = acc[g + 1] ?? 0;
    const z = acc[g + 2] ?? 0;
    const l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l;
    N[i * 3 + 1] = y / l;
    N[i * 3 + 2] = z / l;
  }
}
