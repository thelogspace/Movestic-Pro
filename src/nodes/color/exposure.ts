import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

/**
 * Pozlama ve Ton: diyafram adımıyla pozlama, renk sıcaklığı ve yeşil-mor tonu, canlılık (doygun olmayanları
 * daha çok artırır) ve ton eşleme (parlak alanları patlatmadan sıkıştırır: Reinhard, Filmik, Sinema).
 */
export const exposure: NodeDef = {
  key: 'pozlama',
  cat: 'col',
  ab: 'Pz',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('poz', -4, 4, 0, 0.05),
    N('sic', -1, 1, 0),
    N('ton', -1, 1, 0),
    N('canli', -1, 1, 0),
    S('esle', 4),
    N('beyaz', 1, 8, 2.5, 0.1),
  ],
  fs: `uniform float u_poz,u_sic,u_ton,u_canli,u_esle,u_beyaz;
vec3 film(vec3 x){vec3 a=x*(x*.22+.03)+.002,b=x*(x*.22+.3)+.06;return a/b-.033;}
vec3 cine(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);
 r*=exp2(u_poz);r*=vec3(1.+u_sic*.3,1.-u_ton*.2,1.-u_sic*.3);
 float mx=max(r.r,max(r.g,r.b)),mn=min(r.r,min(r.g,r.b)),sat=mx-mn;r=mix(vec3(lum(r)),r,1.+u_canli*(1.-sat));
 r=max(r,0.);
 if(u_esle>2.5)r=cine(r*.8);
 else if(u_esle>1.5)r=film(r*2.)/film(vec3(u_beyaz));
 else if(u_esle>.5)r=r*(1.+r/(u_beyaz*u_beyaz))/(1.+r);
 o=vec4(r*c.a,c.a);}`,
};
