import type { NodeDef } from '../../core/types';
import { IMG, N, S } from '../../graph/params';

export const edges: NodeDef = {
  key: 'kenar',
  cat: 'fx',
  ab: 'Kn',
  ins: IMG,
  out: 'img',
  ps: [N('guc', 0.5, 10, 3), S('mod', 3), N('esik', 0, 1, 0.1), N('karis', 0, 1, 0)],
  fs: `uniform float u_guc,u_mod,u_esik,u_karis;
float L(vec2 o2){return lum(texture(t0,vUv+o2/uRes).rgb);}
void main(){float tl=L(vec2(-1,1)),tc=L(vec2(0,1)),tr=L(vec2(1,1)),ml=L(vec2(-1,0)),mr=L(vec2(1,0)),bl=L(vec2(-1,-1)),bc=L(vec2(0,-1)),br=L(vec2(1,-1));
 vec2 g=vec2(tr+2.*mr+br-tl-2.*ml-bl,tl+2.*tc+tr-bl-2.*bc-br);float m=smoothstep(u_esik,u_esik+.15,length(g)*u_guc);vec4 c=texture(t0,vUv);vec3 col;
 if(u_mod<.5)col=vec3(1);else if(u_mod<1.5)col=c.rgb*1.8;else col=hsv2rgb(vec3(atan(g.y,g.x)/(2.*PI)+uTime*.05,.75,1.));
 o=vec4(col*m+c.rgb*u_karis,max(m,c.a*u_karis));}`,
};
