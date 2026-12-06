import type { NodeDef } from '../../core/types';
import { I, N } from '../../graph/params';

/**
 * Anahtar: üç görüntü girişinden birini seçer. "Seçim" 0–2 arası bir sayıdır; kesirli değerlerde geçiş yumuşaklığına
 * göre iki giriş harmanlanır. Otomatik hız verilirse girişler sırayla döner. Seçimi Ritim, MIDI ya da Klavye sürebilir.
 */
export const switchNode: NodeDef = {
  key: 'anahtar',
  cat: 'fx',
  ab: 'An',
  isNew: true,
  ins: [I('img'), I('img'), I('img')],
  out: 'img',
  ps: [N('secim', 0, 2, 0, 0.01), N('gecis', 0, 1, 0.3), N('oto', 0, 2, 0, 0.01)],
  fs: `uniform float u_secim,u_gecis,u_oto;
vec4 T(int i){return i==0?texture(t0,vUv):i==1?texture(t1,vUv):texture(t2,vUv);}
void main(){float cnt=h2>.5?3.:h1>.5?2.:1.;float s=mod(u_secim+uTime*u_oto,cnt);int a=int(floor(s)),b=int(mod(floor(s)+1.,cnt));
 float f=fract(s);float g=max(u_gecis,.001);float k=smoothstep(.5-g*.5,.5+g*.5,f);if(u_oto<=0.&&cnt<3.&&a>=int(cnt)-1)k=0.;
 o=mix(T(a),T(b),k);}`,
};
