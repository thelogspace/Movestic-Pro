import type { NodeDef, Params } from '../../core/types';
import { N, S } from '../../graph/params';

const julia = (p: Params) => Number(p.tip) === 0;

/** Fraktal: Julia (canlı) ya da Mandelbrot kümesi; yumuşak renk geçişi, üstel yakınlaşma. */
export const fractal: NodeDef = {
  key: 'fraktal',
  cat: 'src',
  ab: 'Fr',
  isNew: true,
  ins: [],
  out: 'img',
  ps: [
    S('tip', 2),
    N('zoom', 0, 14, 0, 0.01),
    N('px', -2, 1, 0, 0.0001),
    N('py', -1.5, 1.5, 0, 0.0001),
    N('jre', -1, 1, -0.75, 0.001, julia),
    N('jim', -1, 1, 0.12, 0.001, julia),
    N('hiz', 0, 2, 0.25, 0.01, julia),
    N('iter', 16, 256, 96, 1),
    N('ton', 0, 1, 0.6),
    N('tek', 0.5, 12, 3, 0.1),
    N('don', -180, 180, 0, 1),
  ],
  fs: `uniform float u_tip,u_zoom,u_px,u_py,u_jre,u_jim,u_hiz,u_iter,u_ton,u_tek,u_don;
void main(){vec2 p=rot(asp(vUv),radians(u_don))*2.6/exp2(u_zoom);vec2 z,c;float t=uTime*u_hiz;
 if(u_tip<.5){z=p+vec2(u_px,u_py);c=vec2(u_jre,u_jim)+.06*vec2(cos(t),sin(t*1.31));}else{z=vec2(0);c=p+vec2(u_px,u_py);}
 float n=0.,m=0.;int it=int(u_iter);
 for(int i=0;i<256;i++){if(i>=it)break;z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;m=dot(z,z);if(m>256.)break;n+=1.;}
 if(n>=float(it)){o=vec4(0,0,0,1);return;}
 float s=(n-log2(log2(m))+4.)/float(it);
 vec3 col=.5+.5*cos(6.2831*(s*u_tek+u_ton+vec3(0.,.33,.67)));o=vec4(col*smoothstep(0.,.04,s),1);}`,
};
