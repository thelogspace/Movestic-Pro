/**
 * Izgara bükme ve çokgen maske için saf yardımcılar (test edilir).
 * Noktalar metin olarak saklanır: "x,y;x,y;…" (0–1, sol alt 0,0). Izgara satır satır, alttan üste, soldan sağa.
 */
export type P2 = [number, number];

export function parsePts(s: unknown, max = 64): P2[] {
  if (typeof s !== 'string' || !s) return [];
  const out: P2[] = [];
  for (const part of s.split(';')) {
    const [a, b] = part.split(',').map(Number);
    if (a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) return [];
    out.push([a, b]);
    if (out.length > max) return [];
  }
  return out;
}
export const ptsStr = (p: readonly P2[]): string => p.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(';');

/** n×n düzgün ızgara. */
export function gridPts(n: number): P2[] {
  const out: P2[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push([i / (n - 1), j / (n - 1)]);
  return out;
}

/** Kayıtlı noktalar n×n ise onları, değilse düzgün ızgarayı döndürür. */
export function gridOf(s: unknown, n: number): P2[] {
  const p = parsePts(s, 64);
  return p.length === n * n ? p : gridPts(n);
}

const cr = (p0: number, p1: number, p2: number, p3: number, t: number): number =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/** Izgara yüzeyinde (u, v) noktası: doğrusal ya da yumuşak (Catmull–Rom; kontrol noktalarından geçer). */
export function warpAt(g: readonly P2[], n: number, u: number, v: number, smooth: boolean): P2 {
  const fx = Math.min(Math.max(u, 0), 1) * (n - 1);
  const fy = Math.min(Math.max(v, 0), 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(fx));
  const j = Math.min(n - 2, Math.floor(fy));
  const tx = fx - i;
  const ty = fy - j;
  // kenarlarda dışa doğru doğrusal uzatma
  const at = (a: number, b: number): P2 => {
    const ca = Math.min(Math.max(a, 0), n - 1);
    const cb = Math.min(Math.max(b, 0), n - 1);
    const p = g[cb * n + ca] ?? [0, 0];
    if (a === ca && b === cb) return p;
    const ia = a < 0 ? 1 : a > n - 1 ? n - 2 : ca;
    const ib = b < 0 ? 1 : b > n - 1 ? n - 2 : cb;
    const q = g[ib * n + ia] ?? p;
    return [2 * p[0] - q[0], 2 * p[1] - q[1]];
  };
  if (!smooth || n < 3) {
    const a = at(i, j);
    const b = at(i + 1, j);
    const c = at(i, j + 1);
    const d = at(i + 1, j + 1);
    return [
      (a[0] * (1 - tx) + b[0] * tx) * (1 - ty) + (c[0] * (1 - tx) + d[0] * tx) * ty,
      (a[1] * (1 - tx) + b[1] * tx) * (1 - ty) + (c[1] * (1 - tx) + d[1] * tx) * ty,
    ];
  }
  const row = (jj: number): P2 => {
    const p = [-1, 0, 1, 2].map((k) => at(i + k, jj));
    return [
      cr(p[0]?.[0] ?? 0, p[1]?.[0] ?? 0, p[2]?.[0] ?? 0, p[3]?.[0] ?? 0, tx),
      cr(p[0]?.[1] ?? 0, p[1]?.[1] ?? 0, p[2]?.[1] ?? 0, p[3]?.[1] ?? 0, tx),
    ];
  };
  const r = [-1, 0, 1, 2].map((k) => row(j + k));
  return [
    cr(r[0]?.[0] ?? 0, r[1]?.[0] ?? 0, r[2]?.[0] ?? 0, r[3]?.[0] ?? 0, ty),
    cr(r[0]?.[1] ?? 0, r[1]?.[1] ?? 0, r[2]?.[1] ?? 0, r[3]?.[1] ?? 0, ty),
  ];
}

/** Nokta sayısı değişince yüzeyin biçimi korunur: yeni ızgara eski yüzeyden örneklenir. */
export function resample(g: readonly P2[], n: number, m: number, smooth: boolean): P2[] {
  const out: P2[] = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) out.push(warpAt(g, n, i / (m - 1), j / (m - 1), smooth));
  return out;
}

/** Çokgenin içinde mi (çift-tek kuralı). */
export function inside(poly: readonly P2[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as P2;
    const b = poly[j] as P2;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/** Varsayılan maske: ortada dikdörtgen. */
export const DEFAULT_MASK: P2[] = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.75, 0.75],
  [0.25, 0.75],
];
export const MASK_MAX = 32;
