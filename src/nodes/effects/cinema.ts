import type { NodeDef } from '../../core/types';
import { IMG, N } from '../../graph/params';

/** Sinematik bitiş: vinyet, film greni, sinema şeritleri, renk sıcaklığı, kromatik sapma, soluk siyahlar. */
export const cinema: NodeDef = {
  key: 'sinema',
  cat: 'fx',
  ab: 'Sn',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('vin', 0, 1, 0.35),
    N('gren', 0, 1, 0.12),
    N('serit', 0, 0.3, 0.12, 0.005),
    N('isi', -1, 1, 0.15),
    N('kroma', 0, 1, 0.15),
    N('sol', 0, 0.3, 0.03, 0.005),
    N('kon', 0.5, 1.6, 1.05),
    N('doy', 0, 2, 1),
  ],
  fs: `uniform float u_vin,u_gren,u_serit,u_isi,u_kroma,u_sol,u_kon,u_doy;
void main(){vec2 d=vUv-.5;float k=u_kroma*.012;vec4 c=texture(t0,vUv);
 vec3 rgb=vec3(texture(t0,vUv+d*k).r,c.g,texture(t0,vUv-d*k).b);
 float l=lum(rgb);rgb=mix(vec3(l),rgb,u_doy);rgb=(rgb-.5*c.a)*u_kon+.5*c.a;
 rgb*=vec3(1.+u_isi*.12,1.+u_isi*.02,1.-u_isi*.12);rgb=u_sol*c.a+rgb*(1.-u_sol);
 vec2 q=d;q.x*=ASP*.8;rgb*=1.-smoothstep(.25,.95,length(q))*u_vin;
 rgb+=(hash12(vUv*uRes+fract(uTime*13.)*91.)-.5)*u_gren*.35*c.a;
 float bar=step(u_serit,vUv.y)*step(vUv.y,1.-u_serit);
 o=vec4(clamp(rgb,0.,1.)*bar,mix(1.,c.a,bar));}`,
};
