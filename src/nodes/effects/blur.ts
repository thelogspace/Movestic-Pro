import type { NodeDef } from '../../core/types';
import { prog, u1, u2 } from '../../core/gl/program';
import { IMG, N } from '../../graph/params';
import { P, inTex, pass, tgt } from '../../graph/evaluate';

export const blur: NodeDef = {
  key: 'bulanik',
  cat: 'fx',
  ab: 'Bl',
  ins: IMG,
  out: 'img',
  ps: [N('rad', 0, 40, 8, 0.1)],
  run(n, rt) {
    const a = tgt(rt, 'a');
    const o = tgt(rt, 'o');
    const bl = prog('_blur');
    const r = P(n, 'rad');
    pass(bl, a, null, [inTex(n, 0)], (pg) => {
      u2(pg, 'uDir', 1, 0);
      u1(pg, 'uR', r);
      u1(pg, 'uTh', -1);
    });
    pass(bl, o, null, [a.tex], (pg) => {
      u2(pg, 'uDir', 0, 1);
      u1(pg, 'uR', r);
      u1(pg, 'uTh', -1);
    });
    rt.out = o.tex;
  },
};
