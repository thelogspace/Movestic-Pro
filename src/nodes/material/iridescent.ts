import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

/**
 * Yanardöner: sabun köpüğü, petrol lekesi, holografik folyo gibi ince film girişim renkleri.
 * Renk, parlaklığa ya da yüzey eğimine göre kayar; zamanla akar.
 */
export const iridescent: NodeDef = {
  key: 'yanardoner',
  cat: 'mat',
  ab: 'Yd',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('kaynak', 2),
    N('kal', 0.2, 4, 1.4),
    N('tek', 0.2, 6, 1.5),
    N('hiz', -2, 2, 0.15),
    N('guc', 0, 1, 0.75),
    N('par', 0, 2, 1),
  ],
  fs: `uniform float u_kaynak,u_kal,u_tek,u_hiz,u_guc,u_par;
vec3 film(float c,float d){vec3 w=vec3(1.,1.18,1.42);return .5+.5*cos(6.2831*(d*c*w*2.4+vec3(0.,.15,.3)));}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);float l=lum(r);float x;
 if(u_kaynak<.5)x=l;else{vec2 e=2./uRes;x=length(vec2(lum(texture(t0,vUv+vec2(e.x,0)).rgb)-lum(texture(t0,vUv-vec2(e.x,0)).rgb),lum(texture(t0,vUv+vec2(0,e.y)).rgb)-lum(texture(t0,vUv-vec2(0,e.y)).rgb)))*6.;}
 vec3 f=film(fract(x*u_tek+uTime*u_hiz),u_kal)*(.35+l*u_par);
 o=vec4(mix(r,mix(r*.6+f*.7,f,.5),u_guc)*c.a,c.a);}`,
};
