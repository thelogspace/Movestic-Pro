import type { NodeDef } from '../../core/types';
import { B, IMG, N, S } from '../../graph/params';

/**
 * Normal Haritası: görüntünün parlaklığını (ya da saydamlığını) yükseklik sayıp yüzey normali çıkarır.
 * Çıkışı Işık / Materyal modüllerine "normal haritası" olarak bağlanır ya da gri yükseklik olarak kullanılır.
 */
export const normalMap: NodeDef = {
  key: 'normalharita',
  cat: 'mat',
  ab: 'Nh',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [S('kaynak', 2), S('cikti', 2), N('guc', 0, 20, 5, 0.1), N('yay', 0.5, 12, 2, 0.1), B('ters')],
  fs: `uniform float u_kaynak,u_cikti,u_guc,u_yay,u_ters;
float H(vec2 u){vec4 c=texture(t0,u);float h=u_kaynak<.5?lum(c.rgb)+c.a*.15:c.a;return u_ters>.5?1.-h:h;}
float Hs(vec2 u,vec2 e){return (H(u)*4.+H(u+vec2(e.x,0))+H(u-vec2(e.x,0))+H(u+vec2(0,e.y))+H(u-vec2(0,e.y)))/8.;}
void main(){vec2 e=u_yay/uRes;float hx=Hs(vUv+vec2(e.x,0),e)-Hs(vUv-vec2(e.x,0),e),hy=Hs(vUv+vec2(0,e.y),e)-Hs(vUv-vec2(0,e.y),e);
 vec3 n=normalize(vec3(-hx*u_guc,-hy*u_guc,1.));
 if(u_cikti>.5){float h=Hs(vUv,e);o=vec4(vec3(h),1.);return;}
 o=vec4(n*.5+.5,1.);}`,
};
