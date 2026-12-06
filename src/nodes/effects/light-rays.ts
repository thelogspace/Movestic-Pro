import type { NodeDef } from '../../core/types';
import { C, IMG, N } from '../../graph/params';

/** Işık Hüzmesi: parlak bölgelerden bir merkeze doğru uzanan ışık huzmeleri (hacimsel ışık görünümü). */
export const lightRays: NodeDef = {
  key: 'huzme',
  cat: 'fx',
  ab: 'Hz',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('esik', 0, 1, 0.4),
    N('guc', 0, 4, 1.2),
    N('uzun', 0.05, 1, 0.45),
    N('cx', -1, 1, 0),
    N('cy', -1, 1, 0.2),
    C('renk', '#ffe2b8'),
    N('karis', 0, 1, 1),
  ],
  fs: `uniform float u_esik,u_guc,u_uzun,u_cx,u_cy,u_karis;uniform vec3 u_renk;
void main(){vec2 c=vec2(.5+u_cx*.5,.5+u_cy*.5),d=(vUv-c)*u_uzun/40.;vec2 uv=vUv-d*hash12(gl_FragCoord.xy);
 vec3 s=vec3(0);float w=1.;
 for(int i=0;i<40;i++){uv-=d;vec3 x=texture(t0,uv).rgb;s+=x*smoothstep(u_esik,u_esik+.25,lum(x))*w;w*=.96;}
 s*=u_guc*u_renk*(4./40.);vec4 b=texture(t0,vUv);o=vec4(b.rgb*u_karis+s,clamp(max(b.a*u_karis,lum(s)),0.,1.));}`,
};
