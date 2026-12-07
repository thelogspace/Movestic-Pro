import { S, invalidate } from '../core/state';
import { emitTransport, transportNow } from '../core/audio-bus';
import { ui } from '../core/bus';
import { getLang } from '../core/i18n';

/**
 * Oynatma denetimi: hız (yavaş çekim), kare kare ileri / geri. Proje zamanı, anahtar kareler, LFO'lar ve
 * simülasyonlar (parçacık, akışkan, tepkime) aynı hızla yavaşlar; ses ve video dosyaları da (audio-bus).
 */
export const RATES = [0.1, 0.25, 0.5, 1, 2] as const;
/** kare adımının uzunluğu (sn): 30 kare / sn */
export const STEP_FPS = 30;

/** "0,25×" (Türkçe) / "0.25×" (İngilizce) */
export const rateLabel = (r = S.rate): string => `${r.toLocaleString(getLang())}×`;
/** Dışa aktarma sürerken hız 1 (kayıt gerçek zamanlı kalsın). */
export const effectiveRate = (): number => (S.exporting ? 1 : S.rate);

export function setRate(r: number): void {
  S.rate = RATES.find((x) => x === r) ?? 1;
  invalidate();
}
export function nudgeRate(dir: 1 | -1): void {
  const i = RATES.findIndex((x) => x === S.rate);
  const j = Math.min(Math.max((i < 0 ? 3 : i) + dir, 0), RATES.length - 1);
  setRate(RATES[j] ?? 1);
}

/** Bir kare ileri (+1) ya da geri (−1); oynuyorsa önce duraklatır. Simülasyonlar geri gidemez: geri adımda yalnız zaman. */
export function stepFrame(dir: 1 | -1): void {
  if (S.playing) {
    S.playing = false;
    ui.updPlay();
  }
  const d = 1 / STEP_FPS;
  const before = S.time;
  S.time = Math.max(0, S.time + dir * d);
  S.timeW = S.time % 1000;
  if (dir > 0) S.stepDt = d;
  emitTransport({ playing: false, rate: effectiveRate(), step: S.time - before });
  invalidate();
}

/** Her karede: oynatma ya da hız değiştiyse ses ve video dosyalarına bildirir. */
export function syncTransport(): void {
  const tp = transportNow();
  const r = effectiveRate();
  if (tp.playing !== S.playing || tp.rate !== r) emitTransport({ playing: S.playing, rate: r, step: 0 });
}
