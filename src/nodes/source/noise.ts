import type { NodeDef } from '../../core/types';
import { B, N, S } from '../../graph/params';

export const noise: NodeDef = {
  key: 'gurultu',
  cat: 'src',
  ab: 'Gü',
  ins: [],
  out: 'img',
  ps: [
    S('tip', 4),
    N('olc', 0.5, 20, 4, 0.1),
    N('spd', 0, 3, 0.25),
    N('okt', 1, 8, 5, 1),
    N('kon', 0.2, 4, 1.6),
    B('renk'),
    N('seed', 0, 100, 0, 0.1),
  ],
  fs: `uniform float u_tip,u_olc,u_spd,u_okt,u_kon,u_renk,u_seed;
float cell(vec3 q){vec2 p=q.xy,i=floor(p),f=fract(p);float d=8.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),h=vec2(hash12(i+g),hash12(i+g+19.7));vec2 r=g+.5+.42*sin(q.z+6.2831*h)-f;d=min(d,dot(r,r));}
 return clamp(sqrt(d),0.,1.);}
float nz(vec3 q){return u_tip<2.5?fbm(q,u_okt,u_tip):cell(q);}
void main(){vec3 q=vec3(asp(vUv)*u_olc,uTime*u_spd+u_seed);vec3 c=vec3(nz(q));
 if(u_renk>.5)c=vec3(c.x,nz(q+vec3(5.2,1.3,2.8)),nz(q+vec3(9.1,7.7,4.1)));
 o=vec4(clamp((c-.5)*u_kon+.5,0.,1.),1.);}`,
};
