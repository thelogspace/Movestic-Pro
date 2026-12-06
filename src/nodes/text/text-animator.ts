import { ease } from '../../core/easing';
import { clamp, hash2, snoise } from '../../core/math';

/** Animasyon tipleri (sıra arayüzdeki seçenek sırasıdır). */
export const ANIM = {
  none: 0,
  typewriter: 1,
  fade: 2,
  slideUp: 3,
  maskUp: 4,
  drop: 5,
  pop: 6,
  spin: 7,
  flip3d: 8,
  scatter: 9,
  blurIn: 10,
  scramble: 11,
  flicker: 12,
  zoom: 13,
  stretch: 14,
} as const;
export const ANIM_COUNT = 15;

/** Bir harfin animasyon sonucu (yerel uzayda; px birimleri em ile çarpılmış). */
export interface GlyphFx {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  rx: number;
  ry: number;
  alpha: number;
  blur: number;
  /** karıştırma: -1 yok, ≥0 rastgele karakter tohumu */
  scramble: number;
  mask: boolean;
}

export function resetFx(f: GlyphFx): GlyphFx {
  f.dx = f.dy = 0;
  f.sx = f.sy = 1;
  f.rot = f.rx = f.ry = 0;
  f.alpha = 1;
  f.blur = 0;
  f.scramble = -1;
  f.mask = false;
  return f;
}
export const newFx = (): GlyphFx => resetFx({} as GlyphFx);

/** Zamanlama: 0 döngü (giriş → bekle → çıkış), 1 bir kez, 2 elle (ilerleme ayarı). */
export interface Timeline {
  mode: number;
  duration: number;
  hold: number;
  manual: number;
}
/** Genel ilerleme 0..1 ve çıkış evresinde mi. Saf fonksiyon. */
export function timelineAt(time: number, tl: Timeline): { g: number; out: boolean } {
  const d = Math.max(tl.duration, 0.05);
  if (tl.mode === 2) return { g: clamp(tl.manual, 0, 1), out: false };
  if (tl.mode === 1) return { g: clamp(time / d, 0, 1), out: false };
  const gap = 0.35;
  const cycle = d * 2 + tl.hold + gap;
  const tt = ((time % cycle) + cycle) % cycle;
  if (tt < d) return { g: tt / d, out: false };
  if (tt < d + tl.hold) return { g: 1, out: false };
  if (tt < d * 2 + tl.hold) return { g: 1 - (tt - d - tl.hold) / d, out: true };
  return { g: 0, out: true };
}

/** Birim sırası: 0 soldan, 1 sağdan, 2 ortadan, 3 kenarlardan, 4 rastgele. Sonuç 0..1 sıra değerleri. */
export function orderRanks(count: number, mode: number, seed = 1): Float32Array {
  const r = new Float32Array(count);
  if (count <= 1) return r;
  const c = (count - 1) / 2;
  const key = (i: number) =>
    mode === 1
      ? count - 1 - i
      : mode === 2
        ? Math.abs(i - c)
        : mode === 3
          ? c - Math.abs(i - c)
          : mode === 4
            ? hash2(i, seed)
            : i;
  const idx = Array.from({ length: count }, (_, i) => i).sort((a, b) => key(a) - key(b) || a - b);
  // eşit anahtarlar (ortadan sırasında simetrik çiftler) aynı sırayı paylaşır
  let rank = 0;
  let last = NaN;
  const ranks = new Float32Array(count);
  let maxRank = 0;
  idx.forEach((i, k) => {
    const kv = key(i);
    if (k === 0 || kv !== last) rank = k === 0 ? 0 : rank + 1;
    last = kv;
    ranks[i] = rank;
    maxRank = rank;
  });
  for (let i = 0; i < count; i++) r[i] = maxRank ? (ranks[i] ?? 0) / maxRank : 0;
  return r;
}

/**
 * Birimin yerel ilerlemesi. overlap 0: birimler tek tek; 1: hepsi birlikte.
 * rank 0..1, units birim sayısı. Saf fonksiyon.
 */
export function localProgress(g: number, rank: number, overlap: number, units: number): number {
  const n = Math.max(units, 1);
  const w = n === 1 ? 1 : 1 / n + (1 - 1 / n) * clamp(overlap, 0, 1);
  return clamp((g - rank * (1 - w)) / w, 0, 1);
}

export interface AnimParams {
  kind: number;
  easing: number;
  amount: number;
  /** em: yazı boyu (px) */
  em: number;
  lineH: number;
  time: number;
  /** genel ilerleme başladı mı (karıştırma için) */
  started: boolean;
}

/** Bir birimin giriş animasyonu. p yerel ilerleme, seed harfe özel. Saf fonksiyon. */
export function applyAnim(f: GlyphFx, a: AnimParams, p: number, seed: number): GlyphFx {
  const e = ease(a.easing, p);
  const rem = 1 - e;
  const k = a.amount;
  const em = a.em;
  switch (a.kind) {
    case ANIM.typewriter:
      f.alpha = p > 0 ? 1 : 0;
      break;
    case ANIM.fade:
      f.alpha = clamp(e, 0, 1);
      break;
    case ANIM.slideUp:
      f.dy += rem * 0.7 * em * k;
      f.alpha = clamp(e, 0, 1);
      break;
    case ANIM.maskUp:
      f.dy += rem * a.lineH * 1.05 * Math.max(k, 0.2);
      f.mask = true;
      f.alpha = p > 0 ? 1 : 0;
      break;
    case ANIM.drop:
      f.dy -= rem * 2.4 * em * k;
      f.alpha = clamp(p * 4, 0, 1);
      break;
    case ANIM.pop:
      f.sx = f.sy = Math.max(e, 0);
      f.alpha = clamp(p * 3, 0, 1);
      break;
    case ANIM.spin:
      f.rot += rem * Math.PI * k;
      f.sx = f.sy = 0.3 + 0.7 * e;
      f.alpha = clamp(e, 0, 1);
      break;
    case ANIM.flip3d:
      f.rx += rem * (Math.PI / 2) * Math.min(k, 2);
      f.alpha = clamp(p * 2, 0, 1);
      break;
    case ANIM.scatter: {
      const r1 = hash2(seed, 1) - 0.5;
      const r2 = hash2(seed, 2) - 0.5;
      const r3 = hash2(seed, 3) - 0.5;
      f.dx += r1 * 6 * em * rem * k;
      f.dy += r2 * 6 * em * rem * k;
      f.rot += r3 * 2 * Math.PI * rem;
      f.alpha = clamp(e, 0, 1);
      break;
    }
    case ANIM.blurIn:
      f.blur = Math.max(f.blur, rem);
      f.sx = f.sy = 1 + rem * 0.4 * k;
      f.alpha = clamp(e, 0, 1);
      break;
    case ANIM.scramble:
      if (p < 1 && a.started) f.scramble = Math.floor(hash2(seed, Math.floor(a.time * 18)) * 1e6);
      f.alpha = a.started ? 1 : 0;
      break;
    case ANIM.flicker:
      f.alpha = p >= 1 ? 1 : hash2(seed, Math.floor(a.time * 22)) < p * p ? 1 : p > 0 ? 0.08 : 0;
      break;
    case ANIM.zoom:
      f.sx = f.sy = 1 + rem * 4 * k;
      f.blur = Math.max(f.blur, rem * 0.6);
      f.alpha = clamp(e, 0, 1);
      break;
    case ANIM.stretch:
      f.sy = 1 + rem * 2.5 * k;
      f.sx = 1 - rem * 0.6;
      f.dy -= rem * em * 0.6 * k;
      f.alpha = clamp(p * 3, 0, 1);
      break;
    default:
      break;
  }
  return f;
}

export interface LoopFx {
  wave: number;
  jitter: number;
  pulse: number;
  speed: number;
  spread: number;
}

/** Sürekli hareketler (dalga, titreşim, nabız): animasyonun üstüne eklenir. Saf fonksiyon. */
export function applyLoop(f: GlyphFx, l: LoopFx, idx: number, time: number, em: number): GlyphFx {
  const ph = time * l.speed * Math.PI * 2 - idx * l.spread;
  if (l.wave) f.dy += Math.sin(ph) * l.wave * em * 0.35;
  if (l.jitter) {
    const tt = time * l.speed * 2;
    f.dx += (snoise(tt + idx * 7.31) - 0.5) * l.jitter * em * 0.25;
    f.dy += (snoise(tt + idx * 3.17 + 50) - 0.5) * l.jitter * em * 0.25;
    f.rot += (snoise(tt + idx * 5.7 + 99) - 0.5) * l.jitter * 0.5;
  }
  if (l.pulse) {
    const s = 1 + l.pulse * 0.35 * (0.5 + 0.5 * Math.sin(ph));
    f.sx *= s;
    f.sy *= s;
  }
  return f;
}
