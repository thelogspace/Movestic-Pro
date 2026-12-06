import type { NodeDef } from '../../core/types';
import { N } from '../../graph/params';
import { P } from '../../graph/evaluate';

export const slider: NodeDef = {
  key: 'kaydirici',
  cat: 'num',
  ab: 'Ky',
  ins: [],
  out: 'num',
  ps: [N('deger', 0, 1, 0.5, 0.001)],
  num: (n) => P(n, 'deger'),
};
