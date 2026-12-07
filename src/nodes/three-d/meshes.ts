import { gl } from '../../core/gl/context';
import { TAU } from '../../core/math';

export interface MeshData {
  P: number[];
  N: number[];
  U: number[];
  I: number[];
}

/** Şekil indeksine göre üçgen ağı: 0 küp, 1 küre, 2 simit, 3 silindir, 4 koni, 5 düzlem. Saf fonksiyon. */
export function meshData(kind: number): MeshData {
  const custom = CUSTOM.get(kind);
  if (custom) return custom;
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
    for (const [n, a, b] of faces) {
      const base = P.length / 3;
      for (const [i, j] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        for (let k = 0; k < 3; k++) P.push(((n[k] ?? 0) + (a[k] ?? 0) * i + (b[k] ?? 0) * j) * s);
        N.push(...n);
        U.push((i + 1) / 2, (j + 1) / 2);
      }
      I.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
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
    grid(48, 1, (u, v) => {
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
    grid(48, 1, (u, v) => {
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
}
const CACHE = new Map<number, GpuMesh>();

/** Kaydı ve GPU belleğini bırakır (model değişince / modül silinince). */
export function freeMesh(kind: number): void {
  CUSTOM.delete(kind);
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
  const out = { vao, n: m.I.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, bufs };
  CACHE.set(kind, out);
  return out;
}
