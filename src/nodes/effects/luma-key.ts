import type { NodeDef, Params } from '../../core/types';
import { B, C, IMG, N, S } from '../../graph/params';

const two = (p: Params) => Number(p.mod) === 2;

/** Eşik / luma anahtarı: seçilen kanala göre maske, siyah-beyaz ya da iki renkli çıktı. */
export const lumaKey: NodeDef = {
  key: 'esik',
  cat: 'fx',
  ab: 'Eş',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('mod', 3),
    S('kanal', 4),
    N('esik', 0, 1, 0.5),
    N('yum', 0, 0.5, 0.05),
    B('ters'),
    C('c1', '#120c1c', two),
    C('c2', '#ffb38a', two),
  ],
  fs: `uniform float u_mod,u_kanal,u_esik,u_yum,u_ters;uniform vec3 u_c1,u_c2;
void main(){vec4 c=texture(t0,vUv);vec3 rgb=c.a>0.?c.rgb/c.a:vec3(0);
 float v=u_kanal<.5?lum(rgb):u_kanal<1.5?rgb.r:u_kanal<2.5?rgb.g:rgb.b;
 float m=smoothstep(u_esik-u_yum,u_esik+u_yum+1e-4,v);if(u_ters>.5)m=1.-m;
 if(u_mod<.5)o=c*m;else if(u_mod<1.5)o=vec4(vec3(m),1.)*c.a;else o=vec4(mix(u_c1,u_c2,m),1.)*c.a;}`,
};
