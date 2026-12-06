import type { NodeDef } from '../../core/types';
import { B, C, I, N, S } from '../../graph/params';
import { MATERIALS_GLSL, MAT_COUNT } from '../../shared/materials';

/**
 * Materyal: görüntüyü (yazı, şekil, logo…) kabartıp seçilen yüzeyle kaplar: krom, altın, bakır, seramik, plastik,
 * yeşim, yanardöner, çizgi film, kadife, kil. Kenarlar "pah" genişliği kadar yuvarlanır; ışık açısı dönebilir.
 * 2. giriş verilirse yükseklik (ya da normal haritası) oradan okunur.
 */
export const material: NodeDef = {
  key: 'malzeme',
  cat: 'mat',
  ab: 'Mz',
  isNew: true,
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [
    S('mal', MAT_COUNT),
    C('renk', '#ff7a59'),
    N('pah', 1, 24, 6, 0.5),
    N('guc', 0, 20, 4, 0.1),
    N('ang', -180, 180, 35, 1),
    N('hiz', -90, 90, 0, 1),
    N('yuk', 0.1, 2, 0.8),
    C('isik', '#ffffff'),
    N('karis', 0, 1, 1),
    B('nharita'),
  ],
  fs: `uniform float u_mal,u_pah,u_guc,u_ang,u_hiz,u_yuk,u_karis,u_nharita;uniform vec3 u_renk,u_isik;
${MATERIALS_GLSL}
float H(vec2 u){vec4 c=h1>.5?texture(t1,u):texture(t0,u);return h1>.5?lum(c.rgb):c.a*.7+lum(c.rgb)*.3;}
/* 2B'de kamera z boyunca bakar; ortamı ~35° eğ: düz yüzey parlak göğü, kenarlar ufuk çizgisini yansıtır (klasik krom). */
vec3 RX(vec3 p){return vec3(p.x,p.y*.82+p.z*.57,-p.y*.57+p.z*.82);}
float B(vec2 u,float r){vec2 e=r/uRes;float s=H(u)*2.;for(int i=0;i<8;i++){float a=float(i)*.7854;s+=H(u+e*vec2(cos(a),sin(a)));}return s/10.;}
void main(){vec4 c=texture(t0,vUv);if(c.a<.002){o=vec4(0);return;}
 vec3 n;if(h1>.5&&u_nharita>.5)n=normalize(texture(t1,vUv).xyz*2.-1.);
 else{vec2 e=vec2(1.,0.)/uRes*max(u_pah*.5,1.);float r=u_pah;
  n=normalize(vec3((B(vUv-e.xy,r)-B(vUv+e.xy,r))*u_guc,(B(vUv-e.yx,r)-B(vUv+e.yx,r))*u_guc,1.));}
 float a=radians(u_ang+uTime*u_hiz);vec3 L=normalize(vec3(cos(a),sin(a),u_yuk));
 vec3 V=normalize(vec3((vUv-.5)*vec2(uRes.x/uRes.y,1.)*.8,1.));
 vec3 m=MAT(RX(n),RX(V),RX(L),u_mal,u_renk,u_isik);vec3 base=c.rgb/c.a;
 o=vec4(mix(base,m,u_karis)*c.a,c.a);}`,
};
