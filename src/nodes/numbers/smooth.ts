import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { I, N, S } from '../../graph/params';
import { P, inNum, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/** Birinci derece gecikme (üstel yaklaşma). tau saniye. Saf fonksiyon. */
export function lagStep(y: number, x: number, dt: number, tau: number): number {
  if (tau <= 1e-4) return x;
  return y + (x - y) * (1 - Math.exp(-dt / tau));
}

/** Sönümlü yay; [konum, hız]. Kararlılık için küçük alt adımlarla. Saf fonksiyon. */
export function springStep(y: number, v: number, x: number, dt: number, k: number, zeta: number): [number, number] {
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  const c = 2 * zeta * Math.sqrt(k);
  for (let i = 0; i < steps; i++) {
    v += (k * (x - y) - c * v) * h;
    y += v * h;
  }
  return [y, v];
}

interface SmoothState {
  y: number;
  v: number;
  init: boolean;
}
const ss = (rt: Runtime) => local<SmoothState>(rt, () => ({ y: 0, v: 0, init: false }));
const isSpring = (p: Params) => Number(p.mod) === 1;

/** Yumuşat: girişi gecikmeyle ya da yaylanarak izler (TouchDesigner Lag/Filter benzeri). */
export const smooth: NodeDef = {
  key: 'yumusat',
  cat: 'num',
  ab: 'Ym',
  isNew: true,
  ins: [I('num')],
  out: 'num',
  ps: [
    S('mod', 2),
    N('deger', 0, 1, 0.5),
    N('sure', 0, 3, 0.3, 0.01, (p) => !isSpring(p)),
    N('sert', 1, 400, 120, 1, isSpring),
    N('sonum', 0.05, 1.5, 0.25, 0.01, isSpring),
  ],
  num(n, rt) {
    const s = ss(rt);
    const x = inNum(n, 0) ?? P(n, 'deger');
    if (!s.init) {
      s.y = x;
      s.init = true;
    }
    const dt = STATE.dt;
    if (dt <= 0) return s.y;
    if (sel(n, 'mod') === 1) [s.y, s.v] = springStep(s.y, s.v, x, dt, P(n, 'sert'), P(n, 'sonum'));
    else s.y = lagStep(s.y, x, dt, P(n, 'sure'));
    return s.y;
  },
};
