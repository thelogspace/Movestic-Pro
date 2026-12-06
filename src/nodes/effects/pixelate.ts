import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

export const pixelate: NodeDef = {
  key: 'piksel',
  cat: 'fx',
  ab: 'Px',
  ins: IMG,
  out: 'img',
  ps: [N('boy', 2, 64, 10, 1), S('sek', 3), N('sev', 0, 16, 0, 1)],
  fs: `uniform float u_boy,u_sek,u_sev;
void main(){vec2 cs=vec2(u_boy)/uRes;vec4 c=texture(t0,(floor(vUv/cs)+.5)*cs);vec2 f=fract(vUv/cs)-.5;
 if(u_sek>.5&&u_sek<1.5)c*=1.-smoothstep(.38,.48,length(f));else if(u_sek>1.5)c*=1.-smoothstep(.22,.45,abs(f.y));
 if(u_sev>1.5)c.rgb=floor(c.rgb*u_sev+.5)/u_sev;o=c;}`,
};
