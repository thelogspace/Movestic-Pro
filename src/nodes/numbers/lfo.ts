import type { NodeDef } from '../../core/types';
import { TAU, snoise } from '../../core/math';
import { S as STATE } from '../../core/state';
import { N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';

/** LFO dalga biçimi; x faz (döngü sayısı). Saf fonksiyon. */
export function lfoWave(kind: number, x: number): number {
  switch (kind) {
    case 0:
      return 0.5 + 0.5 * Math.sin(x * TAU);
    case 1:
      return 1 - Math.abs(1 - ((((2 * x) % 2) + 2) % 2));
    case 2:
      return ((x % 1) + 1) % 1;
    case 3:
      return ((x % 1) + 1) % 1 < 0.5 ? 1 : 0;
    default:
      return snoise(x * 2);
  }
}

export const lfo: NodeDef = {
  key: 'lfo',
  cat: 'num',
  ab: 'Lf',
  ins: [],
  out: 'num',
  ps: [S('dalga', 5), N('hiz', 0.01, 5, 0.25), N('faz', 0, 1, 0)],
  num: (n) => lfoWave(sel(n, 'dalga'), STATE.time * P(n, 'hiz') + P(n, 'faz')),
};
