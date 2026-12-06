/**
 * Ses çözümleme (saf fonksiyonlar). Kare kare dışa aktarmada tarayıcının canlı çözümleyicisi kullanılamaz:
 * müzik çalmaz, zaman sabit adımlarla ilerler. Bu modül aynı bayt çıktısını çözülmüş sesten hesaplar.
 */

/** Yerinde radix-2 hızlı Fourier dönüşümü; uzunluk 2'nin kuvveti olmalı. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i] as number;
      re[i] = re[j] as number;
      re[j] = tr;
      const ti = im[i] as number;
      im[i] = im[j] as number;
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const br = re[b] as number;
        const bi = im[b] as number;
        const xr = br * cr - bi * ci;
        const xi = br * ci + bi * cr;
        re[b] = (re[a] as number) - xr;
        im[b] = (im[a] as number) - xi;
        re[a] = (re[a] as number) + xr;
        im[a] = (im[a] as number) + xi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/**
 * Döngüdeki sesten t anında biten pencereyi tek kanala indirger (kanalların ortalaması).
 * Ses döngüde çaldığı için başa sarar.
 */
export function windowAt(chs: readonly Float32Array[], rate: number, t: number, out: Float32Array): void {
  const len = chs[0]?.length ?? 0;
  if (!len) {
    out.fill(0);
    return;
  }
  const end = Math.floor(t * rate);
  for (let i = 0; i < out.length; i++) {
    const idx = (((end - out.length + i) % len) + len) % len;
    let s = 0;
    for (const c of chs) s += c[idx] ?? 0;
    out[i] = s / chs.length;
  }
}

/** Tarayıcı çözümleyicisinin (Blackman penceresi, zaman yumuşatması, dB ölçeği) bayt çıktısını üretir. */
export class OfflineAnalyser {
  readonly size: number;
  private readonly win: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly mag: Float64Array;

  constructor(
    size = 1024,
    private readonly smoothing = 0.6,
    private readonly minDb = -100,
    private readonly maxDb = -30,
  ) {
    this.size = size;
    this.win = new Float64Array(size);
    for (let i = 0; i < size; i++) {
      const x = (2 * Math.PI * i) / size;
      this.win[i] = 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
    }
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
    this.mag = new Float64Array(size / 2);
  }

  /** samples: size uzunluğunda; freq: size/2 kutu; wave: zaman alanı baytları. */
  analyse(samples: Float32Array, freq: Uint8Array, wave: Uint8Array | null): void {
    const { size, re, im, mag } = this;
    for (let i = 0; i < size; i++) {
      re[i] = (samples[i] ?? 0) * (this.win[i] as number);
      im[i] = 0;
    }
    fft(re, im);
    const k = this.smoothing;
    const range = this.maxDb - this.minDb;
    for (let b = 0; b < size / 2; b++) {
      const m = Math.hypot(re[b] as number, im[b] as number) / size;
      const v = (mag[b] = k * (mag[b] as number) + (1 - k) * m);
      const db = v > 0 ? 20 * Math.log10(v) : -Infinity;
      if (b < freq.length) freq[b] = Math.max(0, Math.min(255, Math.floor((255 / range) * (db - this.minDb))));
    }
    if (wave)
      for (let i = 0; i < wave.length; i++)
        wave[i] = Math.max(0, Math.min(255, Math.floor(128 * (1 + (samples[i % size] ?? 0)))));
  }
}
