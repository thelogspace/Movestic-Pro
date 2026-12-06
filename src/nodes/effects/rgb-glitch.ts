import type { NodeDef } from '../../core/types';
import { B, IMG, N } from '../../graph/params';

export const rgbGlitch: NodeDef = {
  key: 'rgb',
  cat: 'fx',
  ab: 'Rg',
  ins: IMG,
  out: 'img',
  ps: [
    N('mik', 0, 0.05, 0.006, 0.0005),
    N('ang', 0, 360, 0, 1),
    B('rad'),
    N('gli', 0, 1, 0),
    N('tar', 0, 1, 0),
    N('gren', 0, 1, 0),
  ],
  fs: `uniform float u_mik,u_ang,u_rad,u_gli,u_tar,u_gren;
void main(){vec2 uv=vUv;
 if(u_gli>0.){float tt=floor(uTime*12.),band=floor(uv.y*28.);if(hash12(vec2(band,tt))<u_gli*.6)uv.x+=(hash12(vec2(tt,band+3.))-.5)*u_gli*.25;}
 vec2 d=u_rad>.5?(uv-.5)*2.:vec2(cos(radians(u_ang)),sin(radians(u_ang))),of=d*u_mik;
 vec4 a=texture(t0,uv+of),g=texture(t0,uv),b=texture(t0,uv-of);vec3 c=vec3(a.r,g.g,b.b);
 c*=1.-u_tar*.6*(.5+.5*sin(vUv.y*uRes.y*1.5708));c+=(hash12(vUv*uRes+fract(uTime*7.)*100.)-.5)*u_gren*.5;
 o=vec4(max(c,0.),max(g.a,max(a.a,b.a)));}`,
};
