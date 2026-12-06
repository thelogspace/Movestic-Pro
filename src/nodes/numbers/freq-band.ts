import type { NodeDef, Params, Runtime } from '../../core/types';
import { clamp } from '../../core/math';
import { S as STATE } from '../../core/state';
import { analyserOf, readFreq } from '../../core/audio-bus';
import { I, N, S } from '../../graph/params';
import { P, inSource, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/** Hazır bantlar (Hz). Son seçenek "Özel": alt / üst sınır ayarlardan. */
export const BANDS_HZ: readonly (readonly [number, number])[] = [
  [20, 60],
  [60, 250],
  [250, 500],
  [500, 2000],
  [2000, 4000],
  [4000, 6000],
  [6000, 16000],
];

/** Hz aralığını FFT kutu aralığına çevirir [a, b). Saf fonksiyon. */
export function bandBins(lo: number, hi: number, rate: number, fftSize: number): [number, number] {
  const hz = rate / fftSize;
  const n = fftSize / 2;
  const a = clamp(Math.floor(Math.min(lo, hi) / hz), 0, n - 1);
  const b = clamp(Math.ceil(Math.max(lo, hi) / hz), a + 1, n);
  return [a, b];
}

/** Kutuların ortalama gücü 0..1. */
export function bandLevel(buf: ArrayLike<number>, a: number, b: number): number {
  let s = 0;
  for (let i = a; i < b; i++) s += buf[i] ?? 0;
  return b > a ? s / (b - a) / 255 : 0;
}

/** Zarf izleyici: yükselirken atak, inerken bırakma süresiyle yaklaşır. */
export function follow(v: number, target: number, dt: number, atk: number, rel: number): number {
  const tau = target > v ? atk : rel;
  if (tau <= 0) return target;
  return v + (target - v) * (1 - Math.exp(-dt / tau));
}

export interface Onset {
  avg: number;
  env: number;
  since: number;
  /** önceki karenin seviyesi */
  prev: number;
}

/**
 * Vuruş algılama: seviye bir önceki kareye göre sıçrar ve kayan ortalamanın belirgin üstüne çıkarsa tetiklenir
 * (en sık 8 kez/sn); sabit kalan ses tetiklemez,
 * çıkış 1'e çıkıp sönme süresiyle azalır. sens 0..1: yüksek değer daha kolay tetikler.
 */
export function onsetStep(o: Onset, level: number, dt: number, sens: number, decay: number): boolean {
  o.since += dt;
  const th = o.avg * (1.1 + (1 - sens) * 1.2) + 0.015 + (1 - sens) * 0.06;
  const rise = level - o.prev > 0.02 + (1 - sens) * 0.08;
  const hit = dt > 0 && rise && level > th && o.since > 0.12;
  if (dt > 0) o.prev = level;
  o.avg += (level - o.avg) * (1 - Math.exp(-dt / 0.6));
  if (hit) {
    o.env = 1;
    o.since = 0;
  } else o.env *= Math.exp(-dt / Math.max(decay, 0.01));
  return hit;
}

interface BandState extends Onset {
  v: number;
  buf: Uint8Array<ArrayBuffer>;
}
const st = (rt: Runtime) =>
  local<BandState>(rt, () => ({ v: 0, avg: 0, env: 0, since: 1, prev: 0, buf: new Uint8Array(512) }));

const custom = (p: Params) => Number(p.bant) === BANDS_HZ.length;
const lvl = (p: Params) => Number(p.mod) === 0;
const hit = (p: Params) => Number(p.mod) === 1;

/**
 * Frekans: yalnızca girişine bağlı Ses modülünün seçilen frekans aralığını (bağlı değilse 0)
 * 0–1 sayıya çevirir. Seviye ya da vuruş darbesi; çıkışı herhangi bir ayara bağlanır (boyut, konum, renk…).
 */
export const freqBand: NodeDef = {
  key: 'frekans',
  cat: 'num',
  ab: 'Fr',
  isNew: true,
  ins: [I('num')],
  out: 'num',
  hint: 'hint.band',
  ps: [
    S('bant', BANDS_HZ.length + 1, 1),
    N('alt', 20, 20000, 80, 1, custom),
    N('ust', 20, 20000, 250, 1, custom),
    S('mod', 2),
    N('kaz', 0, 8, 2),
    N('esik', 0, 0.9, 0, 0.01, lvl),
    N('atak', 0, 1, 0.03, 0.005, lvl),
    N('birak', 0, 2, 0.25, 0.01, lvl),
    N('hass', 0, 1, 0.5, 0.01, hit),
    N('son', 0.02, 2, 0.3, 0.01, hit),
  ],
  num(n, rt) {
    const s = st(rt);
    const src = inSource(n, 0);
    const an = src ? analyserOf(src) : null; // bağlı Ses modülü yoksa hiçbir şey dinlemez
    const dt = STATE.dt;
    let level = 0;
    if (an) {
      if (s.buf.length !== an.frequencyBinCount) s.buf = new Uint8Array(an.frequencyBinCount);
      readFreq(an, s.buf);
      const [lo, hi] = BANDS_HZ[sel(n, 'bant')] ?? [P(n, 'alt'), P(n, 'ust')];
      const [a, b] = bandBins(lo, hi, an.context.sampleRate, an.fftSize);
      level = clamp(bandLevel(s.buf, a, b) * P(n, 'kaz'), 0, 1);
    }
    if (sel(n, 'mod') === 1) {
      onsetStep(s, level, dt, P(n, 'hass'), P(n, 'son'));
      return s.env;
    }
    const e = P(n, 'esik');
    const gated = e > 0 ? Math.max(0, (level - e) / (1 - e)) : level;
    s.v = follow(s.v, gated, dt, P(n, 'atak'), P(n, 'birak'));
    return s.v;
  },
};
