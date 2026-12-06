import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

/** Polar dönüşüm: düz görüntüyü daireye sarar ya da daireyi şeride açar. */
export const polar: NodeDef = {
  key: 'polar',
  cat: 'fx',
  ab: 'Po',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [S('yon', 2), N('don', -180, 180, 0, 1), N('tek', 1, 12, 1, 1), N('zoom', 0.2, 4, 1), N('hiz', -2, 2, 0)],
  fs: `uniform float u_yon,u_don,u_tek,u_zoom,u_hiz;
void main(){float sp=u_don/360.+uTime*u_hiz*.1;
 if(u_yon<.5){vec2 p=asp(vUv);float r=length(p)*2./u_zoom;float a=atan(p.y,p.x)/(2.*PI)+.5+sp;
  vec2 uv=vec2(fract(a*u_tek),r);o=texture(t0,uv)*step(r,1.);}
 else{float a=(fract(vUv.x*u_tek)-sp)*2.*PI;float r=vUv.y*.5*u_zoom;vec2 uv=unasp(vec2(cos(a),sin(a))*r);o=texture(t0,uv)*inb(uv);}}`,
};
