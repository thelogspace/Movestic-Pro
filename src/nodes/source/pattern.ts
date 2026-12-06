import type { NodeDef } from '../../core/types';
import { C, N, S } from '../../graph/params';

export const pattern: NodeDef = {
  key: 'desen',
  cat: 'src',
  ab: 'Ds',
  ins: [],
  out: 'img',
  ps: [
    S('tip', 5),
    N('sik', 1, 60, 10, 0.1),
    N('ang', 0, 180, 0, 1),
    N('kal', 0.02, 1, 0.5),
    N('spd', -2, 2, 0),
    C('c1', '#f4c542'),
    C('c2', '#16131b'),
  ],
  fs: `uniform float u_tip,u_sik,u_ang,u_kal,u_spd;uniform vec3 u_c1,u_c2;
void main(){vec2 p=rot(asp(vUv),radians(u_ang))*u_sik;p.x+=uTime*u_spd;float w=u_sik*2./uRes.y,m;
 if(u_tip<.5){float d=abs(fract(p.x)-.5)*2.;m=1.-smoothstep(u_kal-w,u_kal+w,d);}
 else if(u_tip<1.5){vec2 q=step(.5,fract(p*.5));m=abs(q.x-q.y);}
 else if(u_tip<2.5){float d=length(fract(p)-.5)*2.;m=1.-smoothstep(u_kal-w,u_kal+w,d);}
 else if(u_tip<3.5){vec2 q=abs(fract(p+.5)-.5)*2.;m=1.-smoothstep(u_kal*.5-w,u_kal*.5+w,min(q.x,q.y));}
 else{float y=p.y+.35*sin(p.x*1.7);float d=abs(fract(y)-.5)*2.;m=1.-smoothstep(u_kal-w,u_kal+w,d);}
 o=vec4(mix(u_c2,u_c1,m),1.);}`,
};
