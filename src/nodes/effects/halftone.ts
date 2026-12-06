import type { NodeDef, Params } from '../../core/types';
import { B, C, IMG, N, S } from '../../graph/params';

const mono = (p: Params) => Number(p.renkli) === 0;

/** Yarım ton (raster baskı): döndürülmüş ızgarada nokta, çizgi ya da kare; boyut parlaklığa göre. */
export const halftone: NodeDef = {
  key: 'raster',
  cat: 'fx',
  ab: 'Ra',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('mod', 3),
    N('boy', 3, 60, 9, 1),
    N('ang', 0, 180, 45, 1),
    N('kon', 0.2, 3, 1.2),
    B('renkli'),
    B('ters'),
    C('c1', '#16121c', mono),
    C('c2', '#f3ead8'),
  ],
  fs: `uniform float u_mod,u_boy,u_ang,u_kon,u_renkli,u_ters;uniform vec3 u_c1,u_c2;
void main(){float a=radians(u_ang);vec2 q=rot(gl_FragCoord.xy,a)/u_boy;vec2 cell=floor(q)+.5;vec2 f=q-cell;
 vec2 cp=rot(cell*u_boy,-a);vec4 s=texture(t0,clamp(cp/uRes,0.,1.));vec3 rgb=s.a>0.?s.rgb/s.a:vec3(0);
 float l=clamp((lum(rgb)*s.a-.5)*u_kon+.5,0.,1.);float k=u_ters>.5?l:1.-l;float aa=1.2/u_boy;float ink;
 if(u_mod<.5){float r=sqrt(k)*.75;ink=1.-smoothstep(r-aa,r+aa,length(f));}
 else if(u_mod<1.5){float r=k*.5;ink=1.-smoothstep(r-aa,r+aa,abs(f.y));}
 else{float r=sqrt(k)*.5;ink=1.-smoothstep(r-aa,r+aa,max(abs(f.x),abs(f.y)));}
 vec3 inkc=u_renkli>.5?rgb:u_c1;o=vec4(mix(u_c2,inkc,ink),1.);}`,
};
