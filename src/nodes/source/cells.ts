import type { NodeDef, Params } from '../../core/types';
import { B, C, N, S } from '../../graph/params';

const notFlat = (p: Params) => Number(p.mod) !== 0;

/** Hücre (Voronoi) deseni: düz hücreler, kenarlar, çatlak, uzaklık ışıması. Noktalar zamanla salınır. */
export const cells: NodeDef = {
  key: 'hucre',
  cat: 'src',
  ab: 'Hc',
  isNew: true,
  ins: [],
  out: 'img',
  ps: [
    S('mod', 4),
    N('olc', 1, 40, 6, 0.1),
    N('hiz', 0, 4, 0.6),
    N('jit', 0, 1, 0.9),
    N('kal', 0.005, 0.5, 0.06, 0.005, notFlat),
    B('renkli', 1),
    C('c1', '#0d0a14'),
    C('c2', '#ff7a59'),
  ],
  fs: `uniform float u_mod,u_olc,u_hiz,u_jit,u_kal,u_renkli;uniform vec3 u_c1,u_c2;
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
void main(){vec2 p=asp(vUv)*u_olc,i=floor(p),f=fract(p),id=vec2(0);float d1=8.,d2=8.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),h=h22(i+g);
  vec2 r=g+.5+.5*u_jit*sin(uTime*u_hiz+6.2831*h)-f;float d=dot(r,r);
  if(d<d1){d2=d1;d1=d;id=i+g;}else if(d<d2)d2=d;}
 d1=sqrt(d1);d2=sqrt(d2);float e=d2-d1,hc=hash12(id*1.37+.5);
 vec3 cc=u_renkli>.5?hsv2rgb(vec3(hc,.65,.95)):u_c2;vec3 col;
 if(u_mod<.5)col=(u_renkli>.5?cc:mix(u_c1,u_c2,hc))*smoothstep(0.,.08,e);
 else if(u_mod<1.5)col=mix(u_c1,cc,1.-smoothstep(0.,u_kal,e));
 else if(u_mod<2.5)col=mix(u_c1,cc,pow(clamp(e/(u_kal*8.),0.,1.),.6));
 else col=mix(u_c1,cc,pow(clamp(1.-d1,0.,1.),2.)+.4*(1.-smoothstep(0.,u_kal,e)));
 o=vec4(col,1);}`,
};
