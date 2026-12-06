import type { NodeDef } from '../../core/types';
import { I, N, S } from '../../graph/params';

export const blendImages: NodeDef = {
  key: 'karistir',
  cat: 'fx',
  ab: 'Kr',
  ins: [I('img'), I('img'), I('img')],
  out: 'img',
  ps: [S('mod', 6), N('mik', 0, 1, 0.5)],
  fs: `uniform float u_mod,u_mik;
void main(){vec4 a=texture(t0,vUv),b=texture(t1,vUv),r;
 if(u_mod<.5)r=b;else if(u_mod<1.5)r=a+b;else if(u_mod<2.5)r=a*b;else if(u_mod<3.5)r=a+b-a*b;else if(u_mod<4.5)r=vec4(abs(a.rgb-b.rgb),max(a.a,b.a));else r=b+a*(1.-b.a);
 float k=u_mik;if(h2>.5)k*=lum(texture(t2,vUv).rgb);o=mix(a,r,k);}`,
};
