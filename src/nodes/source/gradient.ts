import type { NodeDef } from '../../core/types';
import { C, N, S } from '../../graph/params';

export const gradient: NodeDef = {
  key: 'gradyan',
  cat: 'src',
  ab: 'Gr',
  ins: [],
  out: 'img',
  ps: [
    S('tip', 4),
    C('c1', '#1b1446'),
    C('c2', '#ff7a59'),
    N('ang', 0, 360, 90, 1),
    N('rep', 0.2, 8, 1, 0.1),
    N('spd', -2, 2, 0),
  ],
  fs: `uniform float u_tip,u_ang,u_rep,u_spd;uniform vec3 u_c1,u_c2;
void main(){vec2 p=asp(vUv);float a=radians(u_ang),t;
 if(u_tip<.5){vec2 d=vec2(cos(a),sin(a));float m=.5*(abs(d.x)*ASP+abs(d.y));t=dot(p,d)/m*.5+.5;}
 else if(u_tip<1.5)t=length(p)/(.5*length(vec2(ASP,1.)));
 else if(u_tip<2.5)t=abs(fract(atan(p.y,p.x)/(2.*PI)+u_ang/360.)*2.-1.);
 else{vec2 q=rot(p,a);t=(abs(q.x)+abs(q.y))*1.2;}
 t=t*u_rep-uTime*u_spd;t=1.-abs(1.-mod(t,2.));
 o=vec4(mix(u_c1,u_c2,smoothstep(0.,1.,t)),1.);}`,
};
