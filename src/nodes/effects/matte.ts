import type { NodeDef } from '../../core/types';
import { B, I, N, S } from '../../graph/params';

/** Maskele: maskenin açık yerinde A, koyu yerinde B görünür (B yoksa saydam). Yazıdan görüntü göstermek için. */
export const matte: NodeDef = {
  key: 'maske',
  cat: 'fx',
  ab: 'Mk',
  isNew: true,
  ins: [I('img'), I('img'), I('img')],
  out: 'img',
  ps: [S('mod', 3), N('esik', 0, 1, 0.5), N('yum', 0, 0.5, 0.1), B('ters')],
  fs: `uniform float u_mod,u_esik,u_yum,u_ters;
void main(){vec4 a=texture(t0,vUv),b=texture(t1,vUv),m=texture(t2,vUv);
 float k=u_mod<.5?lum(m.rgb):u_mod<1.5?m.a:max(m.r,max(m.g,m.b));
 k=smoothstep(u_esik-u_yum,u_esik+u_yum+1e-4,k);if(u_ters>.5)k=1.-k;if(h2<.5)k=1.;o=mix(b,a,k);}`,
};
