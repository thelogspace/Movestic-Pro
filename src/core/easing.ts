import { clamp } from './math';

/** Yumuşatma eğrileri: 0..1 → 0..1 (geri/elastik aşabilir). Sıra arayüzdeki seçenek sırasıdır. */
export const EASINGS: ReadonlyArray<(t: number) => number> = [
  // 0 yumuşak (cubic in-out)
  (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  // 1 doğrusal
  (t) => t,
  // 2 çıkış (expo out)
  (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  // 3 geri (back out, hafif aşma)
  (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
  // 4 elastik
  (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1;
  },
  // 5 sekme
  (t) => bounceOut(t),
];

export function bounceOut(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}

export function ease(kind: number, t: number): number {
  const f = EASINGS[kind] ?? EASINGS[0];
  return f ? f(clamp(t, 0, 1)) : clamp(t, 0, 1);
}
