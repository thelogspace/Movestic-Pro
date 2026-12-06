import type { NodeDef } from '../../core/types';
import { I, N, S } from '../../graph/params';

export const warp: NodeDef = {
  key: 'dalga',
  cat: 'fx',
  ab: 'Dl',
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [S('tip', 4), N('mik', 0, 1, 0.3), N('sik', 0.5, 30, 6, 0.1), N('hiz', 0, 5, 1)],
  fs: `uniform float u_tip,u_mik,u_sik,u_hiz;
void main(){vec2 uv=vUv,p=asp(vUv);float t=uTime*u_hiz;
 if(h1>.5)uv+=(texture(t1,vUv).rg-.5)*u_mik*.5;
 else if(u_tip<.5)uv+=vec2(sin(vUv.y*u_sik+t),sin(vUv.x*u_sik*.8+t*1.3))*u_mik*.08;
 else if(u_tip<1.5){vec3 q=vec3(p*u_sik*.4,t*.3);uv+=(vec2(fbm(q,4.,0.),fbm(q+vec3(7.3,1.1,3.),4.,0.))-.5)*u_mik*.5;}
 else if(u_tip<2.5){float r=length(p);uv=unasp(rot(p,u_mik*6.*(1.-smoothstep(0.,.7,r))*sin(t*.5+1.)));}
 else uv=unasp(p*pow(max(length(p)*2.,1e-4),u_mik*1.5));
 o=texture(t0,mirr(uv));}`,
};
