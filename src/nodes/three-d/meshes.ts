import { gl } from '../../core/gl/context';
import { TAU } from '../../core/math';

export interface MeshData {
  P: number[];
  N: number[];
  U: number[];
  I: number[];
}

/** Sık bölünmüş yerleşik şekiller (Bükücü burma / eğme için): DENSE + şekil. Kalibrasyon iğneleri köşe sırasına bağlı olduğundan temel ağlar değişmez. */
export const DENSE = 50;
export const denseOf = (kind: number): number => (kind < DENSE ? kind + DENSE : kind);

/** Şekil indeksine göre üçgen ağı: 0 küp, 1 küre, 2 simit, 3 silindir, 4 koni, 5 düzlem (DENSE + şekil: sık bölünmüş). Saf fonksiyon. */
export function meshData(kind: number): MeshData {
  const custom = CUSTOM.get(kind);
  if (custom) return custom;
  const dense = kind >= DENSE && kind < CUSTOM_BASE;
  if (dense) kind -= DENSE;
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const grid = (nu: number, nv: number, f: (u: number, v: number) => [number[], number[]]) => {
    const b = P.length / 3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [p, n] = f(i / nu, j / nv);
        P.push(...p);
        N.push(...n);
        U.push(i / nu, j / nv);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = b + j * (nu + 1) + i;
        const c = a + nu + 1;
        I.push(a, c, a + 1, a + 1, c, c + 1);
      }
  };
  const disc = (y: number, ny: number, r: number, seg: number) => {
    const b = P.length / 3;
    P.push(0, y, 0);
    N.push(0, ny, 0);
    U.push(0.5, 0.5);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU;
      P.push(Math.cos(a) * r, y, Math.sin(a) * r);
      N.push(0, ny, 0);
      U.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 0; i < seg; i++) I.push(b, b + 1 + i, b + 2 + i);
  };
  if (kind === 0) {
    const s = 0.42;
    const faces: [number[], number[], number[]][] = [
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ],
      [
        [-1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, -1],
      ],
      [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, -1],
        [-1, 0, 0],
        [0, 1, 0],
      ],
    ];
    // her yüz m × m ızgara (m = 1: dört köşe, iki üçgen)
    const m = dense ? 16 : 1;
    for (const [n, a, b] of faces) {
      const base = P.length / 3;
      for (let jj = 0; jj <= m; jj++)
        for (let ii = 0; ii <= m; ii++) {
          const i = (ii / m) * 2 - 1;
          const j = (jj / m) * 2 - 1;
          for (let k = 0; k < 3; k++) P.push(((n[k] ?? 0) + (a[k] ?? 0) * i + (b[k] ?? 0) * j) * s);
          N.push(...n);
          U.push((i + 1) / 2, (j + 1) / 2);
        }
      for (let jj = 0; jj < m; jj++)
        for (let ii = 0; ii < m; ii++) {
          const q = base + jj * (m + 1) + ii;
          I.push(q, q + 1, q + m + 1, q + m + 1, q + 1, q + m + 2);
        }
    }
  } else if (kind === 1)
    grid(48, 32, (u, v) => {
      const th = u * TAU;
      const ph = v * Math.PI;
      const n = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
      return [n.map((x) => x * 0.5), n];
    });
  else if (kind === 2) {
    const R = 0.4;
    const r = 0.17;
    grid(64, 24, (u, v) => {
      const th = u * TAU;
      const ph = v * TAU;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const cp = Math.cos(ph);
      const sp = Math.sin(ph);
      return [
        [ct * (R + r * cp), r * sp, st * (R + r * cp)],
        [ct * cp, sp, st * cp],
      ];
    });
  } else if (kind === 3) {
    grid(48, dense ? 24 : 1, (u, v) => {
      const th = u * TAU;
      const c = Math.cos(th);
      const s = Math.sin(th);
      return [
        [c * 0.36, v * 0.9 - 0.45, s * 0.36],
        [c, 0, s],
      ];
    });
    disc(0.45, 1, 0.36, 48);
    disc(-0.45, -1, 0.36, 48);
  } else if (kind === 4) {
    const h = 0.95;
    const r0 = 0.45;
    const k = Math.hypot(h, r0);
    grid(48, dense ? 24 : 1, (u, v) => {
      const th = u * TAU;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const r = r0 * (1 - v);
      return [
        [c * r, v * h - h / 2, s * r],
        [(c * h) / k, r0 / k, (s * h) / k],
      ];
    });
    disc(-h / 2, -1, r0, 48);
  } else if (dense) {
    grid(48, 27, (u, v) => [
      [u * 1.6 - 0.8, v * 0.9 - 0.45, 0],
      [0, 0, 1],
    ]);
  } else {
    P.push(-0.8, -0.45, 0, 0.8, -0.45, 0, -0.8, 0.45, 0, 0.8, 0.45, 0);
    N.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    U.push(0, 0, 1, 0, 0, 1, 1, 1);
    I.push(0, 1, 2, 2, 1, 3);
  }
  return { P, N, U, I };
}

/** İçe aktarılan modeller (OBJ): 100'den başlayan şekil kimlikleriyle. */
export const CUSTOM_BASE = 100;
const CUSTOM = new Map<number, MeshData>();
let nextId = CUSTOM_BASE;
export const isCustom = (kind: number): boolean => kind >= CUSTOM_BASE;

/** Yeni bir modeli kaydeder, şekil kimliğini döndürür. */
export function registerMesh(md: MeshData): number {
  const id = nextId++;
  CUSTOM.set(id, md);
  return id;
}

interface GpuMesh {
  vao: WebGLVertexArrayObject;
  n: number;
  type: number;
  bufs: WebGLBuffer[];
  /** yerel sınır kutusu: x0, y0, z0, x1, y1, z1 (zemin yüksekliği için) */
  bb: [number, number, number, number, number, number];
}
const CACHE = new Map<number, GpuMesh>();

/** Kaydı ve GPU belleğini bırakır (model değişince / modül silinince). */
export function freeMesh(kind: number): void {
  CUSTOM.delete(kind);
  freeEdge(kind);
  const c = CACHE.get(kind);
  if (!c) return;
  c.bufs.forEach((b) => gl.deleteBuffer(b));
  gl.deleteVertexArray(c.vao);
  CACHE.delete(kind);
}

/** GPU'ya yüklenmiş ağ (şekil başına bir kez). 65 bin köşeyi aşan modeller 32 bit indis kullanır. */
export function mesh(kind: number): GpuMesh {
  const c = CACHE.get(kind);
  if (c) return c;
  const m = meshData(kind);
  const vao = gl.createVertexArray();
  if (!vao) throw new Error('GPU memory');
  gl.bindVertexArray(vao);
  const bufs: WebGLBuffer[] = [];
  [m.P, m.N, m.U].forEach((arr, i) => {
    const b = gl.createBuffer();
    bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
  });
  const ib = gl.createBuffer();
  bufs.push(ib);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  const big = m.P.length / 3 > 65535;
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(m.I) : new Uint16Array(m.I), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.P.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = m.P[i + k] ?? 0;
      lo[k] = Math.min(lo[k] ?? v, v);
      hi[k] = Math.max(hi[k] ?? v, v);
    }
  const bb = [...lo, ...hi] as GpuMesh['bb'];
  const out = { vao, n: m.I.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, bufs, bb };
  CACHE.set(kind, out);
  return out;
}

/** Kenar çizgisi efekti için en çok bu kadar üçgen (indissiz kopya bellekte 3 kat yer tutar). */
export const EDGE_MAX_TRIS = 400000;

/**
 * İndissiz kopya: her üçgene ağırlık koordinatı (1,0,0 / 0,1,0 / 0,0,1) ve hangi kenarlarının çizileceği
 * (keskin kenar: komşu yüzle açı > `crease` derece ya da sınır kenarı). Kürede çizgi çıkmaz, küpte 12 kenar çıkar.
 * Saf fonksiyon.
 */
export function edgeData(
  md: MeshData,
  crease = 25,
): { P: number[]; N: number[]; U: number[]; B: number[]; E: number[]; C: number[]; F: number[] } {
  const { P, N, U, I } = md;
  const tris = Math.floor(I.length / 3);
  const key = (i: number) =>
    `${Math.round((P[i * 3] ?? 0) * 1e4)},${Math.round((P[i * 3 + 1] ?? 0) * 1e4)},${Math.round((P[i * 3 + 2] ?? 0) * 1e4)}`;
  const pid = new Map<string, number>();
  const vid = new Int32Array(P.length / 3);
  for (let i = 0; i < vid.length; i++) {
    const k = key(i);
    let id = pid.get(k);
    if (id === undefined) pid.set(k, (id = pid.size));
    vid[i] = id;
  }
  const fn = new Float32Array(tris * 3);
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [I[t * 3] ?? 0, I[t * 3 + 1] ?? 0, I[t * 3 + 2] ?? 0];
    const e1 = [0, 1, 2].map((k) => (P[b * 3 + k] ?? 0) - (P[a * 3 + k] ?? 0));
    const e2 = [0, 1, 2].map((k) => (P[c * 3 + k] ?? 0) - (P[a * 3 + k] ?? 0));
    const n = [
      (e1[1] ?? 0) * (e2[2] ?? 0) - (e1[2] ?? 0) * (e2[1] ?? 0),
      (e1[2] ?? 0) * (e2[0] ?? 0) - (e1[0] ?? 0) * (e2[2] ?? 0),
      (e1[0] ?? 0) * (e2[1] ?? 0) - (e1[1] ?? 0) * (e2[0] ?? 0),
    ];
    const l = Math.hypot(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0) || 1;
    fn.set([(n[0] ?? 0) / l, (n[1] ?? 0) / l, (n[2] ?? 0) / l], t * 3);
  }
  const edges = new Map<string, number[]>();
  const ek = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let t = 0; t < tris; t++)
    for (let k = 0; k < 3; k++) {
      const a = vid[I[t * 3 + ((k + 1) % 3)] ?? 0] ?? 0;
      const b = vid[I[t * 3 + ((k + 2) % 3)] ?? 0] ?? 0;
      const s = ek(a, b);
      const l = edges.get(s);
      if (l) l.push(t);
      else edges.set(s, [t]);
    }
  const cosC = Math.cos((crease * Math.PI) / 180);
  const out = {
    P: [] as number[],
    N: [] as number[],
    U: [] as number[],
    B: [] as number[],
    E: [] as number[],
    C: [] as number[],
    F: [] as number[],
  };
  for (let t = 0; t < tris; t++) {
    // k. köşenin karşısındaki kenar görünür mü
    const vis = [0, 1, 2].map((k) => {
      const a = vid[I[t * 3 + ((k + 1) % 3)] ?? 0] ?? 0;
      const b = vid[I[t * 3 + ((k + 2) % 3)] ?? 0] ?? 0;
      const l = edges.get(ek(a, b)) ?? [];
      if (l.length < 2) return 1;
      return l.some(
        (o) =>
          o !== t &&
          (fn[o * 3] ?? 0) * (fn[t * 3] ?? 0) +
            (fn[o * 3 + 1] ?? 0) * (fn[t * 3 + 1] ?? 0) +
            (fn[o * 3 + 2] ?? 0) * (fn[t * 3 + 2] ?? 0) <
            cosC,
      )
        ? 1
        : 0;
    });
    // yüz merkezi ve yüz normali (Bükücü'nün patlatması için)
    const cx = [0, 1, 2].map((a) => [0, 1, 2].reduce((s, k) => s + (P[(I[t * 3 + k] ?? 0) * 3 + a] ?? 0), 0) / 3);
    for (let k = 0; k < 3; k++) {
      const v = I[t * 3 + k] ?? 0;
      out.C.push(cx[0] ?? 0, cx[1] ?? 0, cx[2] ?? 0);
      out.F.push(fn[t * 3] ?? 0, fn[t * 3 + 1] ?? 0, fn[t * 3 + 2] ?? 0);
      out.P.push(P[v * 3] ?? 0, P[v * 3 + 1] ?? 0, P[v * 3 + 2] ?? 0);
      out.N.push(N[v * 3] ?? 0, N[v * 3 + 1] ?? 0, N[v * 3 + 2] ?? 0);
      out.U.push(U[v * 2] ?? 0, U[v * 2 + 1] ?? 0);
      out.B.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
      out.E.push(vis[0] ?? 0, vis[1] ?? 0, vis[2] ?? 0);
    }
  }
  return out;
}

const EDGE_CACHE = new Map<number, { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[] } | null>();

/** Kenar çizgisi ağı (GPU), çok büyük modelde null. */
export function edgeMesh(kind: number): { vao: WebGLVertexArrayObject; n: number } | null {
  if (EDGE_CACHE.has(kind)) return EDGE_CACHE.get(kind) ?? null;
  const md = meshData(kind);
  if (md.I.length / 3 > EDGE_MAX_TRIS) {
    EDGE_CACHE.set(kind, null);
    return null;
  }
  const d = edgeData(md);
  const vao = gl.createVertexArray();
  if (!vao) return null;
  gl.bindVertexArray(vao);
  const bufs: WebGLBuffer[] = [];
  [d.P, d.N, d.U, d.B, d.E, d.C, d.F].forEach((arr, i) => {
    const b = gl.createBuffer();
    bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
  });
  gl.bindVertexArray(null);
  const out = { vao, n: d.P.length / 3, bufs };
  EDGE_CACHE.set(kind, out);
  return out;
}

function freeEdge(kind: number): void {
  const e = EDGE_CACHE.get(kind);
  EDGE_CACHE.delete(kind);
  if (!e) return;
  e.bufs.forEach((b) => gl.deleteBuffer(b));
  gl.deleteVertexArray(e.vao);
}
