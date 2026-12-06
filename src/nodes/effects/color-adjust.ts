import type { NodeDef } from '../../core/types';
import { B, IMG, N } from '../../graph/params';

export const colorAdjust: NodeDef = {
  key: 'renkayar',
  cat: 'col',
  ab: 'Ra',
  ins: IMG,
  out: 'img',
  ps: [
    N('par', -1, 1, 0),
    N('kon', 0, 3, 1),
    N('doy', 0, 3, 1),
    N('ton', -180, 180, 0, 1),
    N('gam', 0.2, 3, 1),
    B('ters'),
    N('opak', 0, 1, 1),
  ],
  fs: `uniform float u_par,u_kon,u_doy,u_ton,u_gam,u_ters,u_opak;
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);r=hue(r,radians(u_ton));r=mix(vec3(lum(r)),r,u_doy);r=(r-.5)*u_kon+.5+u_par;
 r=pow(max(r,0.),vec3(1./u_gam));if(u_ters>.5)r=1.-clamp(r,0.,1.);float a=c.a*u_opak;o=vec4(max(r,0.)*a,a);}`,
};
