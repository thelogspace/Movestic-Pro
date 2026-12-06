/**
 * Glif için işaretli mesafe alanı (SDF) üretir.
 * Yöntem: kenar yumuşatmalı glif maskesinden iç ve dış kare-mesafe ızgaraları kurulur, her birine
 * Felzenszwalb & Huttenlocher (2012) ayrılabilir tam Öklid mesafe dönüşümü uygulanır.
 * Değer 0..255: kenar ≈ 255·(1 − CUTOFF); içi daha büyük.
 */
const INF = 1e20;
export const CUTOFF = 0.25;

export interface SdfGlyph {
  data: Uint8Array;
  w: number;
  h: number;
  /** bitmap sol kenarı, kalem konumuna göre (px) */
  ox: number;
  /** bitmap üst kenarı, taban çizgisine göre (px, aşağı pozitif) */
  oy: number;
  adv: number;
}

/** Bir satır ya da sütun boyunca 1B kare-mesafe dönüşümü (parabollerin alt zarfı). */
export function edt1d(
  grid: Float64Array,
  offset: number,
  stride: number,
  n: number,
  f: Float64Array,
  v: Uint16Array,
  z: Float64Array,
): void {
  for (let q = 0; q < n; q++) f[q] = grid[offset + q * stride] ?? INF;
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    const fq = (f[q] ?? INF) + q * q;
    let r = v[k] ?? 0;
    let s = (fq - ((f[r] ?? INF) + r * r)) / (2 * (q - r));
    while (s <= (z[k] ?? -INF) && k > 0) {
      k--;
      r = v[k] ?? 0;
      s = (fq - ((f[r] ?? INF) + r * r)) / (2 * (q - r));
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] ?? INF) < q) k++;
    const r = v[k] ?? 0;
    grid[offset + q * stride] = (q - r) * (q - r) + (f[r] ?? INF);
  }
}

/** 2B dönüşüm: önce sütunlar, sonra satırlar. */
export function edt2d(
  grid: Float64Array,
  w: number,
  h: number,
  f: Float64Array,
  v: Uint16Array,
  z: Float64Array,
): void {
  for (let x = 0; x < w; x++) edt1d(grid, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, f, v, z);
}

/** Maske (0..1 kapsama) → SDF baytları. Saf fonksiyon; test edilebilir. */
export function maskToSdf(mask: Float32Array, w: number, h: number, radius: number): Uint8Array {
  const len = w * h;
  const outer = new Float64Array(len);
  const inner = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    const a = mask[i] ?? 0;
    if (a >= 1) {
      outer[i] = 0;
      inner[i] = INF;
    } else if (a <= 0) {
      outer[i] = INF;
      inner[i] = 0;
    } else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  const m = Math.max(w, h);
  const f = new Float64Array(m);
  const v = new Uint16Array(m);
  const z = new Float64Array(m + 1);
  edt2d(outer, w, h, f, v, z);
  edt2d(inner, w, h, f, v, z);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    const d = Math.sqrt(outer[i] ?? 0) - Math.sqrt(inner[i] ?? 0);
    out[i] = Math.max(0, Math.min(255, Math.round(255 - 255 * (d / radius + CUTOFF))));
  }
  return out;
}

/** Tuval 2B ile glifi çizip SDF'ye çevirir. */
export class GlyphRasterizer {
  readonly ctx: CanvasRenderingContext2D;
  private readonly cw: number;
  private readonly ch: number;

  constructor(
    readonly font: string,
    readonly size: number,
    readonly buffer: number,
    readonly radius: number,
  ) {
    const c = document.createElement('canvas');
    this.cw = Math.ceil(size * 3) + buffer * 2;
    this.ch = Math.ceil(size * 2.2) + buffer * 2;
    c.width = this.cw;
    c.height = this.ch;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    ctx.font = font;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000';
  }

  measure(s: string): number {
    return this.ctx.measureText(s).width;
  }

  draw(char: string): SdfGlyph {
    const { ctx, buffer: b } = this;
    const m = ctx.measureText(char);
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft));
    const asc = Math.ceil(Math.max(0, m.actualBoundingBoxAscent));
    const gw = Math.min(
      this.cw - 2 * b,
      Math.max(0, Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight)) + 1,
    );
    const gh = Math.min(this.ch - 2 * b, Math.max(0, asc + Math.ceil(m.actualBoundingBoxDescent)) + 1);
    const w = gw + 2 * b;
    const h = gh + 2 * b;
    const glyph: SdfGlyph = { data: new Uint8Array(w * h), w, h, ox: -left - b, oy: -asc - b, adv: m.width };
    if (gw <= 1 || gh <= 1 || !char.trim()) return glyph;
    ctx.clearRect(0, 0, this.cw, this.ch);
    ctx.fillText(char, b + left, b + asc);
    const img = ctx.getImageData(b, b, gw, gh).data;
    const mask = new Float32Array(w * h);
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) mask[(y + b) * w + x + b] = (img[4 * (y * gw + x) + 3] ?? 0) / 255;
    glyph.data = maskToSdf(mask, w, h, this.radius);
    return glyph;
  }
}
