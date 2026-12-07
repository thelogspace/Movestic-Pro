/**
 * Takip analizi (saf fonksiyonlar, test edilir). GPU'nun ürettiği küçük maskeden (ör. 160×90) bağlı bölgeler
 * (lekeler) bulunur; her lekenin ağırlık merkezi, kutusu ve uç noktaları (en üst ≈ baş, en sol / sağ ≈ eller)
 * hesaplanır. Koordinatlar 0–1, y yukarı (sol alt 0,0). Kareler arası kimlik en yakın merkezle korunur.
 * Nesne takibi: seçilen bölgenin renk dağılımından (ton-doygunluk histogramı) olasılık haritası ve
 * ortalama kaydırma (mean-shift) ile pencere izlenir.
 */
export type Pt = [number, number];
export interface Blob {
  x: number;
  y: number;
  /** kare alanına oranı */
  area: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  top: Pt;
  bottom: Pt;
  left: Pt;
  right: Pt;
}

/**
 * Maskedeki bağlı bölgeler (4 komşuluk), büyükten küçüğe. data: satırlar alttan üste (WebGL okuma sırası),
 * piksel başına `stride` bayt, maske `ch` kanalında.
 */
export function findBlobs(
  data: Uint8Array,
  w: number,
  h: number,
  o: { stride?: number; ch?: number; thr?: number; minArea?: number; max?: number } = {},
): Blob[] {
  const stride = o.stride ?? 4;
  const ch = o.ch ?? 3;
  const thr = o.thr ?? 128;
  const minPx = Math.max(1, Math.round((o.minArea ?? 0.002) * w * h));
  const lab = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  const out: Blob[] = [];
  let next = 1;
  for (let s = 0; s < w * h; s++) {
    if (lab[s] || (data[s * stride + ch] ?? 0) < thr) continue;
    const id = next++;
    let sp = 0;
    stack[sp++] = s;
    lab[s] = id;
    let n = 0;
    let sx = 0;
    let sy = 0;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    // uç noktalar: en üst / alt satır ve en sol / sağ sütundaki piksellerin ortası
    let topSum = 0;
    let topN = 0;
    let botSum = 0;
    let botN = 0;
    let lSum = 0;
    let lN = 0;
    let rSum = 0;
    let rN = 0;
    while (sp) {
      const p = stack[--sp] ?? 0;
      const x = p % w;
      const y = (p - x) / w;
      n++;
      sx += x;
      sy += y;
      if (y > y1) {
        y1 = y;
        topSum = 0;
        topN = 0;
      }
      if (y === y1) {
        topSum += x;
        topN++;
      }
      if (y < y0) {
        y0 = y;
        botSum = 0;
        botN = 0;
      }
      if (y === y0) {
        botSum += x;
        botN++;
      }
      if (x < x0) {
        x0 = x;
        lSum = 0;
        lN = 0;
      }
      if (x === x0) {
        lSum += y;
        lN++;
      }
      if (x > x1) {
        x1 = x;
        rSum = 0;
        rN = 0;
      }
      if (x === x1) {
        rSum += y;
        rN++;
      }
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) {
        if (q < 0 || lab[q] || (data[q * stride + ch] ?? 0) < thr) continue;
        lab[q] = id;
        stack[sp++] = q;
      }
    }
    if (n < minPx) continue;
    const X = (v: number) => (v + 0.5) / w;
    const Y = (v: number) => (v + 0.5) / h;
    out.push({
      x: X(sx / n),
      y: Y(sy / n),
      area: n / (w * h),
      x0: x0 / w,
      y0: y0 / h,
      x1: (x1 + 1) / w,
      y1: (y1 + 1) / h,
      top: [X(topSum / Math.max(topN, 1)), Y(y1)],
      bottom: [X(botSum / Math.max(botN, 1)), Y(y0)],
      left: [X(x0), Y(lSum / Math.max(lN, 1))],
      right: [X(x1), Y(rSum / Math.max(rN, 1))],
    });
  }
  out.sort((a, b) => b.area - a.area);
  return out.slice(0, o.max ?? 4);
}

/** Önceki karedeki sırayı korur: her eski lekeye en yakın yeni leke (açgözlü); kalanlar sona eklenir. */
export function matchBlobs(prev: readonly Blob[], cur: readonly Blob[]): Blob[] {
  const left = [...cur];
  const out: Blob[] = [];
  for (const p of prev) {
    if (!left.length) break;
    let bi = 0;
    let bd = Infinity;
    left.forEach((c, i) => {
      const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    if (bd > 0.09) continue; // çok uzak: aynı nesne değil
    out.push(...left.splice(bi, 1));
  }
  return [...out, ...left];
}

const lerpPt = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
/** Titremeyi azaltan yumuşatma (k: yeni değerin ağırlığı). */
export function smoothBlob(a: Blob, b: Blob, k: number): Blob {
  const L = (x: number, y: number) => x + (y - x) * k;
  return {
    x: L(a.x, b.x),
    y: L(a.y, b.y),
    area: L(a.area, b.area),
    x0: L(a.x0, b.x0),
    y0: L(a.y0, b.y0),
    x1: L(a.x1, b.x1),
    y1: L(a.y1, b.y1),
    top: lerpPt(a.top, b.top, k),
    bottom: lerpPt(a.bottom, b.bottom, k),
    left: lerpPt(a.left, b.left, k),
    right: lerpPt(a.right, b.right, k),
  };
}

/* ---------- nesne takibi: renk histogramı + ortalama kaydırma ---------- */

export const HUE_BINS = 16;
export const SAT_BINS = 4;
export const GRAY_BINS = 8;
export const HIST_N = HUE_BINS * SAT_BINS + GRAY_BINS;

/** RGB (0–255) → histogram kutusu: renkli pikseller ton × doygunluk, grimsiler parlaklık. */
export function colorBin(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const v = mx / 255;
  const s = mx ? (mx - mn) / mx : 0;
  if (s < 0.22 || v < 0.12) return HUE_BINS * SAT_BINS + Math.min(GRAY_BINS - 1, Math.floor(v * GRAY_BINS));
  const d = mx - mn;
  let hue = mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  hue = (((hue / 6) % 1) + 1) % 1;
  const hb = Math.min(HUE_BINS - 1, Math.floor(hue * HUE_BINS));
  const sb = Math.min(SAT_BINS - 1, Math.floor(((s - 0.22) / 0.78) * SAT_BINS));
  return hb * SAT_BINS + sb;
}

export interface Win {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/**
 * Bölgenin histogramı, çevresine göre ayırt edicilikle ağırlıklı (arka planda da bol olan renkler zayıflar).
 * Koordinatlar piksel; data satırları alttan üste, RGBA.
 */
export function regionHist(data: Uint8Array, w: number, h: number, win: Win): Float32Array {
  const fg = new Float32Array(HIST_N);
  const bg = new Float32Array(HIST_N);
  const x0 = Math.max(0, Math.floor(win.cx - win.w / 2));
  const x1 = Math.min(w, Math.ceil(win.cx + win.w / 2));
  const y0 = Math.max(0, Math.floor(win.cy - win.h / 2));
  const y1 = Math.min(h, Math.ceil(win.cy + win.h / 2));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const bin = colorBin(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
      const inside = x >= x0 && x < x1 && y >= y0 && y < y1;
      if (inside) fg[bin] = (fg[bin] ?? 0) + 1;
      else bg[bin] = (bg[bin] ?? 0) + 1;
    }
  const fgN = Math.max(1, (x1 - x0) * (y1 - y0));
  const bgN = Math.max(1, w * h - fgN);
  let mx = 0;
  for (let i = 0; i < HIST_N; i++) {
    const f = (fg[i] ?? 0) / fgN;
    const b = (bg[i] ?? 0) / bgN;
    // çevrede de bol olan renk (ör. zemin) sıfırlanır; yalnız nesneye özgü renkler kalır
    fg[i] = f > 0.01 ? Math.max(0, (f - b * 1.2) / f) : 0;
    mx = Math.max(mx, fg[i] ?? 0);
  }
  if (mx > 0) for (let i = 0; i < HIST_N; i++) fg[i] = (fg[i] ?? 0) / mx;
  return fg;
}

/** Olasılık haritası (0–1) piksel başına. */
export function backProject(
  data: Uint8Array,
  w: number,
  h: number,
  hist: Float32Array,
  out?: Float32Array,
): Float32Array {
  const p = out ?? new Float32Array(w * h);
  for (let i = 0; i < w * h; i++)
    p[i] = hist[colorBin(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0)] ?? 0;
  return p;
}

/** Ortalama kaydırma: pencere olasılığın ağırlık merkezine taşınır; boyut toplam olasılığa göre uyarlanır. */
export function meanShift(
  p: Float32Array,
  w: number,
  h: number,
  win: Win,
  iters = 10,
  adapt = true,
): Win & { mass: number } {
  let { cx, cy, w: ww, h: hh } = win;
  let mass = 0;
  for (let it = 0; it < iters; it++) {
    const x0 = Math.max(0, Math.floor(cx - ww / 2));
    const x1 = Math.min(w, Math.ceil(cx + ww / 2));
    const y0 = Math.max(0, Math.floor(cy - hh / 2));
    const y1 = Math.min(h, Math.ceil(cy + hh / 2));
    let m = 0;
    let mx = 0;
    let my = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const v = p[y * w + x] ?? 0;
        m += v;
        mx += v * (x + 0.5);
        my += v * (y + 0.5);
      }
    mass = m / Math.max(1, (x1 - x0) * (y1 - y0));
    if (m < 1e-6) break;
    const nx = mx / m;
    const ny = my / m;
    const moved = Math.hypot(nx - cx, ny - cy);
    cx = nx;
    cy = ny;
    if (moved < 0.2) break;
  }
  if (adapt && mass > 0) {
    // doluluk azsa pencere küçülür, fazlaysa büyür (nesne yaklaşıp uzaklaşınca)
    const k = Math.min(1.15, Math.max(0.87, Math.sqrt(mass / 0.45)));
    const ar = hh / Math.max(ww, 1e-6);
    ww = Math.min(w, Math.max(4, ww * k));
    hh = Math.min(h, Math.max(4, ww * ar));
  }
  return { cx, cy, w: ww, h: hh, mass };
}
