import { rgb } from './math';

/** Hazır 5 renkli paletler (koyudan açığa). Renk Haritası, Parçacık ve Nokta Bulutu kullanır. */
export const PALETTES: readonly (readonly string[])[] = [
  ['#0b0221', '#3a0ca3', '#f72585', '#4cc9f0', '#f1faff'], // neon
  ['#120c26', '#5b1a5e', '#d1495b', '#f6a04d', '#ffe8a3'], // gün batımı
  ['#021526', '#03346e', '#1f7a8c', '#6ec6ca', '#e8fbff'], // okyanus
  ['#050200', '#5c0a00', '#c2410c', '#f59e0b', '#fff3b0'], // ateş
  ['#0b1d0e', '#1f4d2b', '#4f8a3a', '#b5c95b', '#f2f0c9'], // orman
];

/** Paleti uniform3fv dizisine yazar (15 float). */
export function paletteInto(out: Float32Array, index: number): Float32Array {
  const pal = PALETTES[Math.min(Math.max(index, 0), PALETTES.length - 1)] ?? PALETTES[0] ?? [];
  pal.forEach((h, i) => out.set(rgb(h), i * 3));
  return out;
}

/** İki renk arasında 5 adım. */
export function rampInto(out: Float32Array, a: string, b: string): Float32Array {
  const c1 = rgb(a);
  const c2 = rgb(b);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++) out[i * 3 + j] = (c1[j] ?? 0) + ((c2[j] ?? 0) - (c1[j] ?? 0)) * (i / 4);
  return out;
}
