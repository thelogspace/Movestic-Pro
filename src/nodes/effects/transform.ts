import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

export const transform: NodeDef = {
  key: 'donustur',
  cat: 'fx',
  ab: 'Dn',
  ins: IMG,
  out: 'img',
  ps: [
    N('px', -1, 1, 0),
    N('py', -1, 1, 0),
    N('olc', 0.1, 5, 1),
    N('don', -180, 180, 0, 1),
    N('dhiz', -180, 180, 0, 1),
    S('tek', 3),
  ],
  fs: `uniform float u_px,u_py,u_olc,u_don,u_dhiz,u_tek;
void main(){vec2 p=asp(vUv)-vec2(u_px*.5*ASP,u_py*.5);p=rot(p,-radians(u_don+uTime*u_dhiz))/u_olc;vec2 uv=unasp(p);
 if(u_tek<.5)o=texture(t0,uv)*inb(uv);else if(u_tek<1.5)o=texture(t0,fract(uv));else o=texture(t0,mirr(uv));}`,
};
