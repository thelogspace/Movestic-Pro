import type { NodeDef, Params } from '../../core/types';
import { C, IMG, N, S } from '../../graph/params';

const two = (p: Params) => Number(p.renk) === 2;

/** Dither: sıralı (Bayer), gürültü ya da çizgi eşiğiyle az renge indirger; retro / 1-bit görünüm. */
export const dither: NodeDef = {
  key: 'dither',
  cat: 'fx',
  ab: 'Dt',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('mod', 3),
    N('sev', 2, 8, 2, 1),
    N('boy', 1, 8, 2, 1),
    S('renk', 3, 2),
    N('kon', 0.3, 3, 1.1),
    N('par', -0.5, 0.5, 0),
    C('c1', '#1a1424', two),
    C('c2', '#f4ead5', two),
  ],
  fs: `uniform float u_mod,u_sev,u_boy,u_renk,u_kon,u_par;uniform vec3 u_c1,u_c2;
float b2(vec2 a){a=floor(mod(a,2.));return a.x<.5?(a.y<.5?0.:3.):(a.y<.5?2.:1.);}
float bayer(vec2 p){p=floor(mod(p,8.));return (16.*b2(p)+4.*b2(floor(p/2.))+b2(floor(p/4.))+.5)/64.;}
void main(){vec2 cell=floor(gl_FragCoord.xy/u_boy);vec4 s=texture(t0,(cell+.5)*u_boy/uRes);vec3 c=s.a>0.?s.rgb/s.a:vec3(0);
 c=(c-.5)*u_kon+.5+u_par;float th=u_mod<.5?bayer(cell):u_mod<1.5?hash12(cell):fract(cell.y/4.+.125);
 float n=u_sev-1.;vec3 q;
 if(u_renk<.5)q=floor(clamp(c,0.,1.)*n+th)/n;
 else{float l=floor(clamp(lum(c),0.,1.)*n+th)/n;q=u_renk<1.5?vec3(l):mix(u_c1,u_c2,l);}
 o=u_renk>1.5?vec4(q,1):vec4(q*s.a,s.a);}`,
};
