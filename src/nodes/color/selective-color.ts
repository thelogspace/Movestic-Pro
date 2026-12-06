import type { NodeDef } from '../../core/types';
import { B, IMG, N } from '../../graph/params';

/**
 * Seçici Renk: bir renk aralığını (ör. yalnızca kırmızılar) seçip tonunu, doygunluğunu, parlaklığını değiştirir.
 * "Yalnız bu renk" diğer her şeyi griye çeker (renk izolasyonu); "Maskeyi göster" seçimi beyaz gösterir.
 */
export const selectiveColor: NodeDef = {
  key: 'secicirenk',
  cat: 'col',
  ab: 'Sr',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('merkez', 0, 360, 0, 1),
    N('gen', 5, 180, 40, 1),
    N('yum', 0, 1, 0.5),
    N('kay', -180, 180, 0, 1),
    N('doy', 0, 3, 1),
    N('parl', -1, 1, 0),
    B('yalniz'),
    B('maske'),
  ],
  fs: `uniform float u_merkez,u_gen,u_yum,u_kay,u_doy,u_parl,u_yalniz,u_maske;
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
 vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-5)),d/(q.x+1e-5),q.x);}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);vec3 h=rgb2hsv(r);
 float dh=abs(fract(h.x-u_merkez/360.+.5)-.5)*360.;float w=u_gen*.5;
 float m=(1.-smoothstep(w*(1.-u_yum),w,dh))*smoothstep(.04,.18,h.y);
 if(u_maske>.5){o=vec4(vec3(m),1.)*c.a;return;}
 vec3 s=hsv2rgb(vec3(fract(h.x+u_kay/360.),clamp(h.y*u_doy,0.,1.),clamp(h.z+u_parl,0.,1.)));
 vec3 g=u_yalniz>.5?vec3(lum(r)):r;o=vec4(mix(g,s,m)*c.a,c.a);}`,
};
