import type { NodeDef } from '../../core/types';
import { B, C, IMG, N } from '../../graph/params';

/**
 * Renk Anahtarı (yeşil perde): seçilen rengi saydam yapar. Tolerans ve yumuşaklık kenarı ayarlar,
 * taşma bastırma kenarlara sızan yeşili temizler. Arkasına Karıştır ile yeni arka plan konur.
 */
export const chromaKey: NodeDef = {
  key: 'renkanahtar',
  cat: 'col',
  ab: 'Rk',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [C('renk', '#00d25a'), N('tol', 0, 1, 0.3), N('yum', 0, 0.5, 0.1), N('tasma', 0, 1, 0.6), B('ters'), B('maske')],
  fs: `uniform vec3 u_renk;uniform float u_tol,u_yum,u_tasma,u_ters,u_maske;
vec2 cc(vec3 c){return vec2(dot(c,vec3(-.169,-.331,.5)),dot(c,vec3(.5,-.419,-.081)));}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);
 float d=distance(cc(r),cc(u_renk))*2.;float a=smoothstep(u_tol,u_tol+u_yum+1e-3,d);if(u_ters>.5)a=1.-a;a*=c.a;
 if(u_maske>.5){o=vec4(vec3(a),1.);return;}
 vec3 kc=u_renk/max(max(u_renk.r,max(u_renk.g,u_renk.b)),1e-3);vec3 s=r;
 float sp=max(dot(r,kc)-dot(r,1.-kc)*.5,0.)*u_tasma*(1.-a*.5);s=mix(s,vec3(lum(s)),clamp(sp*1.5,0.,1.));
 o=vec4(s*a,a);}`,
};
