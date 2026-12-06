import type { NodeDef } from '../../core/types';
import { IMG, N } from '../../graph/params';

export const kaleidoscope: NodeDef = {
  key: 'kaleydo',
  cat: 'fx',
  ab: 'Kl',
  ins: IMG,
  out: 'img',
  ps: [N('dil', 2, 24, 6, 1), N('don', -180, 180, 0, 1), N('hiz', -2, 2, 0.1), N('zoom', 0.2, 4, 1)],
  fs: `uniform float u_dil,u_don,u_hiz,u_zoom;
void main(){vec2 p=asp(vUv);float r=length(p),a=atan(p.y,p.x)+radians(u_don)+uTime*u_hiz,s=2.*PI/u_dil;a=mod(a,s);a=abs(a-s*.5);
 o=texture(t0,mirr(unasp(vec2(cos(a),sin(a))*r/u_zoom)));}`,
};
