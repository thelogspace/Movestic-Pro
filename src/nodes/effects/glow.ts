import type { NodeDef } from '../../core/types';
import { prog, u1, u2 } from '../../core/gl/program';
import { IMG, N } from '../../graph/params';
import { P, inTex, pass, tgt } from '../../graph/evaluate';

export const glow: NodeDef = {
  key: 'parlama',
  cat: 'fx',
  ab: 'Pr',
  ins: IMG,
  out: 'img',
  ps: [N('esik', 0, 1, 0.45), N('rad', 2, 40, 14, 0.1), N('guc', 0, 4, 1.4)],
  fs: `uniform float u_guc;void main(){vec4 c=texture(t0,vUv),b=texture(t1,vUv);o=c+b*u_guc;o.a=clamp(o.a,0.,1.);}`,
  run(n, rt) {
    const src = inTex(n, 0);
    const a = tgt(rt, 'a');
    const b = tgt(rt, 'b');
    const o = tgt(rt, 'o');
    const bl = prog('_blur');
    const r = P(n, 'rad');
    pass(bl, a, null, [src], (pg) => {
      u2(pg, 'uDir', 1, 0);
      u1(pg, 'uR', r);
      u1(pg, 'uTh', P(n, 'esik'));
    });
    pass(bl, b, null, [a.tex], (pg) => {
      u2(pg, 'uDir', 0, 1);
      u1(pg, 'uR', r);
      u1(pg, 'uTh', -1);
    });
    pass(prog('parlama'), o, n, [src, b.tex]);
    rt.out = o.tex;
  },
};
