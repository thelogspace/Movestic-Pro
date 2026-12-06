import type { NodeDef } from '../../core/types';
import { I, N, S } from '../../graph/params';
import { P, inNum, sel } from '../../graph/evaluate';

/** İki sayı üzerinde işlem. Saf fonksiyon. */
export function mathOp(op: number, a: number, b: number): number {
  switch (op) {
    case 0:
      return a + b;
    case 1:
      return a - b;
    case 2:
      return a * b;
    case 3:
      return Math.abs(b) < 1e-6 ? 0 : a / b;
    case 4:
      return Math.min(a, b);
    case 5:
      return Math.max(a, b);
    case 6:
      return 1 - a;
    default:
      return Math.abs(a - b);
  }
}

export const mathNode: NodeDef = {
  key: 'matematik',
  cat: 'num',
  ab: 'Mt',
  ins: [I('num'), I('num')],
  out: 'num',
  ps: [S('op', 8), N('a', -10, 10, 0), N('b', -10, 10, 1), N('yum', 0, 0.98, 0)],
  num(n, rt) {
    const r = mathOp(sel(n, 'op'), inNum(n, 0) ?? P(n, 'a'), inNum(n, 1) ?? P(n, 'b'));
    const k = P(n, 'yum');
    const prev = typeof rt.s.v === 'number' ? rt.s.v : r;
    const v = prev * k + r * (1 - k);
    rt.s.v = v;
    return v;
  },
};
