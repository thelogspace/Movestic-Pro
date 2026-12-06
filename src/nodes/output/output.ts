import type { NodeDef } from '../../core/types';
import { C, IMG } from '../../graph/params';

export const output: NodeDef = {
  key: 'cikis',
  cat: 'out',
  ab: 'Çk',
  ins: IMG,
  out: null,
  ps: [C('bg', '#000000')],
  fs: `uniform vec3 u_bg;void main(){vec4 c=texture(t0,vUv);o=vec4(c.rgb+u_bg*(1.-clamp(c.a,0.,1.)),1.);}`,
};
