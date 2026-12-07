/**
 * Projektör kalibrasyonu (saf fonksiyonlar, test edilir).
 *
 * Sanal kamera gerçek projektörün yerine konur: konum (x, y, z), yön (sapma, yunuslama, yuvarlanma), dikey görüş
 * açısı ve mercek kaydırma (lens shift; projektörlerde görüntü çoğu zaman merceğin ortasından değil yukarıdan çıkar).
 * Kullanıcı modelin birkaç noktasını gerçek nesnenin üstünde göründüğü yere sürükler; kamera bu eşleşmelere en iyi
 * uyacak şekilde Levenberg–Marquardt ile bulunur. Az noktada da kararlı kalsın diye her parametre önceki değerine
 * hafifçe bağlıdır: tek nokta sürüklemek kamerayı çevirir, ikinci nokta görüş açısını ve yuvarlanmayı da ayarlar,
 * dört-beş nokta sonrası konum da oturur.
 */
export type V3 = [number, number, number];

export interface ProjCam {
  x: number;
  y: number;
  z: number;
  /** derece */
  yaw: number;
  pitch: number;
  roll: number;
  fov: number;
  /** mercek kaydırma: görüntü genişliğinin / yüksekliğinin oranı */
  sx: number;
  sy: number;
}
export const CAM_KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'fov', 'sx', 'sy'] as const;

export interface Pin {
  /** modeldeki nokta (dünya koordinatı) */
  X: V3;
  /** çıkıştaki yeri, 0–1 (sol alt 0,0) */
  u: number;
  v: number;
}

const D = Math.PI / 180;

/** Yörünge kamerasının (açı, yükseklik, uzaklık) eşdeğeri: kalibrasyona oradan başlanır. */
export function fromOrbit(azDeg: number, elDeg: number, d: number, fov: number): ProjCam {
  const az = azDeg * D;
  const el = elDeg * D;
  const ce = Math.cos(el);
  return {
    x: ce * Math.sin(az) * d,
    y: Math.sin(el) * d,
    z: ce * Math.cos(az) * d,
    yaw: azDeg,
    pitch: -elDeg,
    roll: 0,
    fov,
    sx: 0,
    sy: 0,
  };
}

/** Kameradan dünyaya dönüş (sütunlar: sağ, yukarı, arka). R = Ry(sapma)·Rx(yunuslama)·Rz(yuvarlanma). */
export function basis(c: ProjCam): [V3, V3, V3] {
  const cy = Math.cos(c.yaw * D);
  const sy = Math.sin(c.yaw * D);
  const cp = Math.cos(c.pitch * D);
  const sp = Math.sin(c.pitch * D);
  const cr = Math.cos(c.roll * D);
  const sr = Math.sin(c.roll * D);
  // Ry·Rx
  const r0: V3 = [cy, 0, -sy];
  const u0: V3 = [sy * sp, cp, cy * sp];
  const b: V3 = [sy * cp, -sp, cy * cp];
  // Rz yuvarlanma: sağ ve yukarı kendi düzleminde döner
  const right: V3 = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr];
  const up: V3 = [-r0[0] * sr + u0[0] * cr, -r0[1] * sr + u0[1] * cr, -r0[2] * sr + u0[2] * cr];
  return [right, up, b];
}

/** Dünya → kamera (sütun öncelikli 4×4). */
export function viewMatrix(out: Float32Array, c: ProjCam): Float32Array {
  const [r, u, b] = basis(c);
  const p: V3 = [c.x, c.y, c.z];
  const dot = (a: V3) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
  out.set([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r), -dot(u), -dot(b), 1]);
  return out;
}

/** Perspektif + mercek kaydırma. */
export function projMatrix(out: Float32Array, c: ProjCam, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan((Math.max(5, Math.min(150, c.fov)) * D) / 2);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[8] = -2 * c.sx;
  out[9] = -2 * c.sy;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

/** Noktanın çıkıştaki yeri (0–1) ya da kameranın arkasındaysa null. */
export function project(c: ProjCam, aspect: number, X: V3): [number, number] | null {
  const [r, u, b] = basis(c);
  const d: V3 = [X[0] - c.x, X[1] - c.y, X[2] - c.z];
  const xc = r[0] * d[0] + r[1] * d[1] + r[2] * d[2];
  const yc = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
  const zc = b[0] * d[0] + b[1] * d[1] + b[2] * d[2];
  if (zc > -1e-3) return null;
  const f = 1 / Math.tan((Math.max(5, Math.min(150, c.fov)) * D) / 2);
  const xn = (f / aspect) * (xc / -zc) + 2 * c.sx;
  const yn = f * (yc / -zc) + 2 * c.sy;
  return [xn * 0.5 + 0.5, yn * 0.5 + 0.5];
}

const toVec = (c: ProjCam): number[] => CAM_KEYS.map((k) => c[k]);
const fromVec = (q: number[]): ProjCam => {
  const c = {} as ProjCam;
  CAM_KEYS.forEach((k, i) => (c[k] = q[i] ?? 0));
  c.fov = Math.max(8, Math.min(120, c.fov));
  return c;
};

/** Önceki değere bağlılık ağırlıkları (birim başına): konum, açılar, görüş açısı, kaydırma. */
const PRIOR = [0.004, 0.004, 0.004, 0.0006, 0.0006, 0.0012, 0.0015, 0.08, 0.08];
const STEP = [1e-3, 1e-3, 1e-3, 1e-2, 1e-2, 1e-2, 1e-2, 1e-4, 1e-4];

function residuals(q: number[], q0: readonly number[], pins: readonly Pin[], aspect: number, out: number[]): number[] {
  out.length = 0;
  const c = fromVec(q);
  for (const p of pins) {
    const s = project(c, aspect, p.X);
    if (!s) out.push(5, 5);
    else out.push((s[0] - p.u) * aspect, s[1] - p.v);
  }
  q.forEach((v, i) => out.push((v - (q0[i] ?? 0)) * (PRIOR[i] ?? 0)));
  return out;
}

/** Küçük doğrusal sistem çözümü (kısmi pivotlu Gauss). */
function solveLin(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i] ?? 0]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]?.[c] ?? 0) > Math.abs(M[p]?.[c] ?? 0)) p = r;
    const rowP = M[p];
    if (!rowP || Math.abs(rowP[c] ?? 0) < 1e-14) return null;
    [M[c], M[p]] = [rowP, M[c] as number[]];
    const rc = M[c] as number[];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const rr = M[r] as number[];
      const k = (rr[c] ?? 0) / (rc[c] ?? 1);
      if (k) for (let j = c; j <= n; j++) rr[j] = (rr[j] ?? 0) - k * (rc[j] ?? 0);
    }
  }
  return M.map((r, i) => (r[n] ?? 0) / (r[i] ?? 1));
}

const sq = (r: number[]): number => r.reduce((s, x) => s + x * x, 0);

/**
 * Kamerayı eşleşmelere uydurur. Dönüş: yeni kamera ve ortalama hata (çıkış yüksekliğine oranla; ×1080 ≈ piksel).
 */
export function solveCam(
  start: ProjCam,
  pins: readonly Pin[],
  aspect: number,
  iters = 40,
): { cam: ProjCam; err: number } {
  const q0 = toVec(start);
  let q = [...q0];
  if (!pins.length) return { cam: start, err: 0 };
  let r = residuals(q, q0, pins, aspect, []);
  let cost = sq(r);
  let lambda = 1e-3;
  const n = q.length;
  const tmp: number[] = [];
  for (let it = 0; it < iters; it++) {
    // sayısal Jacobian (merkezi fark)
    const J: number[][] = [];
    for (let j = 0; j < n; j++) {
      const h = STEP[j] ?? 1e-3;
      const qa = [...q];
      const qb = [...q];
      qa[j] = (qa[j] ?? 0) + h;
      qb[j] = (qb[j] ?? 0) - h;
      const ra = residuals(qa, q0, pins, aspect, []);
      const rb = residuals(qb, q0, pins, aspect, tmp);
      J.push(ra.map((v, i) => (v - (rb[i] ?? 0)) / (2 * h)));
    }
    const JTJ: number[][] = [];
    const JTr: number[] = [];
    for (let a = 0; a < n; a++) {
      const ja = J[a] as number[];
      JTr.push(-ja.reduce((s, v, i) => s + v * (r[i] ?? 0), 0));
      const row: number[] = [];
      for (let b = 0; b < n; b++) {
        const jb = J[b] as number[];
        row.push(ja.reduce((s, v, i) => s + v * (jb[i] ?? 0), 0));
      }
      JTJ.push(row);
    }
    let improved = false;
    for (let tries = 0; tries < 8 && !improved; tries++) {
      const A = JTJ.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lambda) + 1e-12 : v)));
      const d = solveLin(A, JTr);
      if (!d) {
        lambda *= 10;
        continue;
      }
      const qn = q.map((v, i) => v + (d[i] ?? 0));
      const rn = residuals(qn, q0, pins, aspect, []);
      const cn = sq(rn);
      if (cn < cost) {
        q = qn;
        r = rn;
        const gain = cost - cn;
        cost = cn;
        lambda = Math.max(1e-7, lambda * 0.3);
        improved = true;
        if (gain < 1e-14) it = iters;
      } else lambda *= 10;
    }
    if (!improved) break;
  }
  const cam = fromVec(q);
  let e = 0;
  for (const p of pins) {
    const s = project(cam, aspect, p.X);
    e += s ? Math.hypot((s[0] - p.u) * aspect, s[1] - p.v) : 1;
  }
  return { cam, err: e / pins.length };
}

/** Modelin köşelerine en yakın (en dışta kalan) en çok `max` noktası: kalibrasyonda tutamaç olur. */
export function refPoints(P: ArrayLike<number>, m: ArrayLike<number>, max = 8): number[] {
  const n = Math.floor(P.length / 3);
  if (!n) return [];
  const W = (i: number): V3 => {
    const x = P[i * 3] ?? 0;
    const y = P[i * 3 + 1] ?? 0;
    const z = P[i * 3 + 2] ?? 0;
    return [
      (m[0] ?? 1) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0),
      (m[1] ?? 0) * x + (m[5] ?? 1) * y + (m[9] ?? 0) * z + (m[13] ?? 0),
      (m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 1) * z + (m[14] ?? 0),
    ];
  };
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  const step = Math.max(1, Math.floor(n / 200000));
  for (let i = 0; i < n; i += step) {
    const w = W(i);
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k] as number, w[k] as number);
      hi[k] = Math.max(hi[k] as number, w[k] as number);
    }
  }
  const out: number[] = [];
  const minSep = 0.15 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  for (let c = 0; c < 8 && out.length < max; c++) {
    const t: V3 = [c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]];
    let bi = -1;
    let bd = Infinity;
    for (let i = 0; i < n; i += step) {
      const w = W(i);
      const d = (w[0] - t[0]) ** 2 + (w[1] - t[1]) ** 2 + (w[2] - t[2]) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    if (bi < 0) continue;
    const wb = W(bi);
    // aynı noktaya düşen köşeler (ör. koni ucu) tek tutamaç olur
    if (out.some((o) => Math.hypot(...(W(o).map((v, k) => v - (wb[k] ?? 0)) as V3)) < minSep)) continue;
    out.push(bi);
  }
  return out;
}

/** Modelin bir köşesinin dünya konumu. */
export function worldPoint(P: ArrayLike<number>, m: ArrayLike<number>, i: number): V3 {
  const x = P[i * 3] ?? 0;
  const y = P[i * 3 + 1] ?? 0;
  const z = P[i * 3 + 2] ?? 0;
  return [
    (m[0] ?? 1) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0),
    (m[1] ?? 0) * x + (m[5] ?? 1) * y + (m[9] ?? 0) * z + (m[13] ?? 0),
    (m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 1) * z + (m[14] ?? 0),
  ];
}

/** Sabitlenen noktalar metin olarak saklanır: "köşe,u,v;köşe,u,v". */
export function parsePins(s: unknown): { i: number; u: number; v: number }[] {
  if (typeof s !== 'string' || !s) return [];
  return s
    .split(';')
    .map((x) => x.split(',').map(Number))
    .filter((a) => a.length === 3 && a.every(Number.isFinite) && (a[0] ?? -1) >= 0)
    .map(([i, u, v]) => ({ i: Math.round(i ?? 0), u: u ?? 0, v: v ?? 0 }))
    .slice(0, 16);
}
export const pinsStr = (p: readonly { i: number; u: number; v: number }[]): string =>
  p.map((x) => `${x.i},${x.u.toFixed(4)},${x.v.toFixed(4)}`).join(';');
