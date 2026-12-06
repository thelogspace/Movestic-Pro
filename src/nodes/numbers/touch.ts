import type { NodeDef } from '../../core/types';
import { S as STATE } from '../../core/state';
import { N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';

export const touch: NodeDef = {
  key: 'dokunma',
  cat: 'num',
  ab: 'Dk',
  ins: [],
  out: 'num',
  ps: [S('eksen', 3), N('yum', 0, 0.98, 0.85)],
  num(n, rt) {
    const e = sel(n, 'eksen');
    const target = e === 0 ? STATE.ptr.x : e === 1 ? STATE.ptr.y : STATE.ptr.down;
    const k = P(n, 'yum');
    const prev = typeof rt.s.v === 'number' ? rt.s.v : target;
    const v = prev * k + target * (1 - k);
    rt.s.v = v;
    return v;
  },
};
