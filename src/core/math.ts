export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const fract = (x: number): number => x - Math.floor(x);

export type RGB = [number, number, number];

/** '#rrggbb' → [0..1, 0..1, 0..1] */
export function rgb(hex: unknown): RGB {
  const n = parseInt(String(hex).slice(1), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Aynı girdi için hep aynı 0..1 değeri (tohumlu, durumsuz). */
export function hash1(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export const hash2 = (a: number, b: number): number => hash1(a * 57.13 + b * 113.7);

/** Yumuşak 1B değer gürültüsü, 0..1. */
export function snoise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i), hash1(i + 1), u);
}

/** Tohumlu sözde rastgele üreteç (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Renk tonunu derece kadar döndürür (GLSL `hue` ile aynı). */
export function hueRotate(c: RGB, deg: number): RGB {
  const a = deg * DEG;
  const k = 0.57735;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const [r, g, b] = c;
  const d = k * (r + g + b) * (1 - ca);
  return [
    clamp(r * ca + (k * b - k * g) * sa + k * d, 0, 1),
    clamp(g * ca + (k * r - k * b) * sa + k * d, 0, 1),
    clamp(b * ca + (k * g - k * r) * sa + k * d, 0, 1),
  ];
}

/** HSV (0..1) → RGB */
export function hsv(h: number, s: number, v: number): RGB {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}
