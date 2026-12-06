import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { hash1 } from '../../core/math';
import { N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/** 1B değer gürültüsü 0..1 (yumuşak geçişli). Saf fonksiyon. */
export function valueNoise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i + seed * 101.3) * (1 - u) + hash1(i + 1 + seed * 101.3) * u;
}

/** Sınırlarda yansıyan rastgele yürüyüş adımı. Saf fonksiyon. */
export function walkStep(v: number, step: number): number {
  let x = v + step;
  if (x > 1) x = 2 - x;
  if (x < 0) x = -x;
  return Math.min(1, Math.max(0, x));
}

const st = (rt: Runtime) => local<{ v: number; n: number }>(rt, () => ({ v: 0.5, n: 0 }));
const walk = (p: Params) => Number(p.mod) === 2;

/** Rastgele: yumuşak gürültü, tut-bırak (her adımda yeni değer) ya da rastgele yürüyüş. 0–1 arası. */
export const random: NodeDef = {
  key: 'rastgele',
  cat: 'num',
  ab: 'Rs',
  isNew: true,
  ins: [],
  out: 'num',
  ps: [S('mod', 3), N('hiz', 0.05, 20, 1, 0.01), N('tohum', 0, 100, 0, 1), N('adim', 0.01, 1, 0.3, 0.01, walk)],
  num(n, rt) {
    const mode = sel(n, 'mod');
    const seed = P(n, 'tohum');
    const x = STATE.time * P(n, 'hiz');
    if (mode === 0) return valueNoise1(x, seed);
    if (mode === 1) return hash1(Math.floor(x) + seed * 101.3);
    const s = st(rt);
    s.n++;
    s.v = walkStep(s.v, (hash1(s.n * 1.618 + seed) - 0.5) * P(n, 'adim') * STATE.dt * P(n, 'hiz') * 4);
    return s.v;
  },
};
