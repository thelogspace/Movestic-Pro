import type { NodeDef, Params } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

const centered = (p: Params) => Number(p.tip) < 2;

/** Hız bulanıklığı: merkeze doğru (zoom), merkez çevresinde dönen ya da tek yönlü. 32 örnek, titreşimli. */
export const motionBlur: NodeDef = {
  key: 'hizbul',
  cat: 'fx',
  ab: 'Hb',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('tip', 3),
    N('mik', 0, 1, 0.25),
    N('ang', 0, 360, 0, 1, (p) => Number(p.tip) === 2),
    N('cx', -1, 1, 0, 0.01, centered),
    N('cy', -1, 1, 0, 0.01, centered),
  ],
  fs: `uniform float u_tip,u_mik,u_ang,u_cx,u_cy;
void main(){vec2 c=vec2(.5+u_cx*.5,.5+u_cy*.5);vec4 s=vec4(0);float ws=0.;float j=hash12(gl_FragCoord.xy+fract(uTime)*17.);
 vec2 dir=vec2(cos(radians(u_ang)),sin(radians(u_ang)));dir.x/=ASP;
 for(int i=0;i<32;i++){float f=(float(i)+j)/32.;vec2 uv;
  if(u_tip<.5)uv=c+(vUv-c)*(1.-u_mik*.6*f);
  else if(u_tip<1.5){vec2 p=vUv-c;p.x*=ASP;p=rot(p,(f-.5)*u_mik*.8);p.x/=ASP;uv=c+p;}
  else uv=vUv+dir*(f-.5)*u_mik*.3;
  float w=1.-f*.4;s+=texture(t0,uv)*w;ws+=w;}
 o=s/ws;}`,
};
