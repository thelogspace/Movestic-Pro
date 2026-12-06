import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

/**
 * Seviyeler: giriş siyah / beyaz noktası, orta ton (gama), çıkış aralığı ve S eğrisi; tüm kanallara ya da tek kanala.
 * Renk düzenlemenin temeli: soluk görüntüyü açar, kontrastı yumuşakça artırır.
 */
export const levels: NodeDef = {
  key: 'seviye',
  cat: 'col',
  ab: 'Sv',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('kanal', 4),
    N('gsiyah', 0, 1, 0, 0.005),
    N('gbeyaz', 0, 1, 1, 0.005),
    N('gam', 0.2, 4, 1),
    N('csiyah', 0, 1, 0, 0.005),
    N('cbeyaz', 0, 1, 1, 0.005),
    N('egri', -1, 1, 0),
  ],
  fs: `uniform float u_kanal,u_gsiyah,u_gbeyaz,u_gam,u_csiyah,u_cbeyaz,u_egri;
vec3 lv(vec3 x){x=clamp((x-u_gsiyah)/max(u_gbeyaz-u_gsiyah,.001),0.,1.);x=pow(x,vec3(1./u_gam));
 vec3 s=x*x*(3.-2.*x);x=u_egri>0.?mix(x,s,u_egri):mix(x,x+(x-s),-u_egri);return mix(vec3(u_csiyah),vec3(u_cbeyaz),clamp(x,0.,1.));}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);vec3 m=lv(r);
 if(u_kanal>.5){vec3 k=vec3(step(abs(u_kanal-1.),.1),step(abs(u_kanal-2.),.1),step(abs(u_kanal-3.),.1));m=mix(r,m,k);}
 o=vec4(m*c.a,c.a);}`,
};
