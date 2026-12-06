import type { NodeDef } from '../../core/types';
import { ease } from '../../core/easing';
import { S as STATE } from '../../core/state';
import { A, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';

/**
 * Zaman rampası: geçen süreyi 0..1 değere çevirir. Saf fonksiyon.
 * mode 0 döngü, 1 gidip gel, 2 bir kez (1'de kalır).
 */
export function ramp(elapsed: number, duration: number, mode: number, easing: number): number {
  const d = Math.max(duration, 1e-3);
  if (elapsed <= 0) return 0;
  let x = elapsed / d;
  if (mode === 0) x = x % 1;
  else if (mode === 1) {
    const k = x % 2;
    x = k > 1 ? 2 - k : k;
  } else x = Math.min(x, 1);
  return ease(easing, x);
}

export const timeRamp: NodeDef = {
  key: 'zaman',
  cat: 'num',
  ab: 'Zm',
  isNew: true,
  ins: [],
  out: 'num',
  ps: [N('sure', 0.1, 30, 3, 0.1), S('mod', 3), S('yumus', 6), N('gecik', 0, 10, 0, 0.1), A('bas')],
  num(n, rt) {
    let t0 = typeof rt.s.t0 === 'number' ? rt.s.t0 : 0;
    if (t0 > STATE.time) rt.s.t0 = t0 = 0; // zaman başa sarıldı
    return ramp(STATE.time - t0 - P(n, 'gecik'), P(n, 'sure'), sel(n, 'mod'), sel(n, 'yumus'));
  },
  act(_n, rt) {
    rt.s.t0 = STATE.time;
  },
};
