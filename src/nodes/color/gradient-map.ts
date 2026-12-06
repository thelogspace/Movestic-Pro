import type { NodeDef, Params } from '../../core/types';
import { C, IMG, N, S } from '../../graph/params';

const three = (p: Params) => Number(p.adet) >= 1;
const four = (p: Params) => Number(p.adet) >= 2;

/**
 * Gradyan Haritası: parlaklığı seçtiğin 2–4 renklik geçişe çevirir (duotone, tritone, termal görünüm…).
 * Kaydır ve tekrar ile renkler akar; karışım orijinale geri harmanlar.
 */
export const gradientMap: NodeDef = {
  key: 'gradharita',
  cat: 'col',
  ab: 'Gh',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('adet', 3, 1),
    C('c1', '#120a24'),
    C('c2', '#d6336c'),
    C('c3', '#ffd39a', three),
    C('c4', '#ffffff', four),
    N('orta', 0.05, 0.95, 0.5, 0.01, three),
    N('kay', 0, 1, 0),
    N('tek', 0.2, 6, 1),
    N('hiz', -1, 1, 0),
    N('karis', 0, 1, 1),
  ],
  fs: `uniform vec3 u_c1,u_c2,u_c3,u_c4;uniform float u_adet,u_orta,u_kay,u_tek,u_hiz,u_karis;
vec3 G(float t){if(u_adet<.5)return mix(u_c1,u_c2,t);
 if(u_adet<1.5)return t<u_orta?mix(u_c1,u_c2,t/u_orta):mix(u_c2,u_c3,(t-u_orta)/(1.-u_orta));
 float a=u_orta*.66,b=u_orta+(1.-u_orta)*.5;return t<a?mix(u_c1,u_c2,t/a):t<b?mix(u_c2,u_c3,(t-a)/(b-a)):mix(u_c3,u_c4,(t-b)/(1.-b));}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);float t=lum(r)*u_tek+u_kay+uTime*u_hiz;
 t=u_tek>1.001||abs(u_hiz)>0.?abs(fract(t*.5)*2.-1.):clamp(t,0.,1.);
 o=vec4(mix(r,G(t),u_karis)*c.a,c.a);}`,
};
