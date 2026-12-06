import type { NodeDef, Params } from '../../core/types';
import { I, N, S } from '../../graph/params';

const dirMode = (p: Params) => Number(p.mod) === 1;

/** Yer Değiştir: ikinci girişteki haritaya göre pikselleri kaydırır (harita yoksa canlı gürültü). */
export const displace: NodeDef = {
  key: 'kaydir',
  cat: 'fx',
  ab: 'Yd',
  isNew: true,
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [
    S('mod', 3),
    N('mik', 0, 1, 0.25),
    N('ang', 0, 360, 0, 1, dirMode),
    N('olc', 0.3, 12, 2.5, 0.1),
    N('hiz', 0, 3, 0.3),
    S('tek', 3, 2),
  ],
  fs: `uniform float u_mod,u_mik,u_ang,u_olc,u_hiz,u_tek;
float L(vec2 u){return lum(texture(t1,u).rgb);}
void main(){vec2 d;
 if(h1>.5){
  if(u_mod<.5)d=(texture(t1,vUv).rg-.5)*2.;
  else if(u_mod<1.5)d=vec2(cos(radians(u_ang)),sin(radians(u_ang)))*(L(vUv)-.5)*2.;
  else{vec2 e=2./uRes;d=vec2(L(vUv+vec2(e.x,0))-L(vUv-vec2(e.x,0)),L(vUv+vec2(0,e.y))-L(vUv-vec2(0,e.y)))*6.;}}
 else{vec3 q=vec3(asp(vUv)*u_olc,uTime*u_hiz);d=(vec2(fbm(q,4.,0.),fbm(q+vec3(5.2,1.3,2.),4.,0.))-.5)*2.;}
 vec2 uv=vUv+d*u_mik*.12;
 if(u_tek<.5)o=texture(t0,uv)*inb(uv);else if(u_tek<1.5)o=texture(t0,fract(uv));else o=texture(t0,mirr(uv));}`,
};
