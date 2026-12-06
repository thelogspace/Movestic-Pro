import type { NodeDef } from '../../core/types';
import { B, C, N, S } from '../../graph/params';

const sides = (p: Record<string, number | string>) => Number(p.sek) >= 3;
const thick = (p: Record<string, number | string>) => Number(p.sek) === 2 || Number(p.cizgi) === 1;

export const shape: NodeDef = {
  key: 'sekil',
  cat: 'src',
  ab: 'Şk',
  ins: [],
  out: 'img',
  ps: [
    S('sek', 5),
    N('boy', 0, 1.5, 0.5),
    N('px', -1, 1, 0),
    N('py', -1, 1, 0),
    N('don', -180, 180, 0, 1),
    N('ken', 3, 12, 5, 1, sides),
    N('kal', 0.002, 0.3, 0.03, 0.001, thick),
    B('cizgi'),
    N('yum', 0, 0.3, 0.004, 0.001),
    C('renk', '#fff4e0'),
  ],
  fs: `uniform float u_sek,u_boy,u_px,u_py,u_don,u_ken,u_yum,u_kal,u_cizgi;uniform vec3 u_renk;
float sdStar(vec2 p,float r,float n,float m){float an=PI/n,en=PI/m;vec2 acs=vec2(cos(an),sin(an)),ecs=vec2(cos(en),sin(en));
 float bn=mod(atan(p.x,p.y),2.*an)-an;p=length(p)*vec2(cos(bn),abs(sin(bn)));p-=r*acs;p+=ecs*clamp(-dot(p,ecs),0.,r*acs.y/ecs.y);return length(p)*sign(p.x);}
void main(){vec2 p=asp(vUv)-vec2(u_px*.5*ASP,u_py*.5);p=rot(p,-radians(u_don));float r=u_boy*.5,d;
 if(u_sek<.5)d=length(p)-r;
 else if(u_sek<1.5){vec2 q=abs(p)-vec2(r);d=length(max(q,0.))+min(max(q.x,q.y),0.);}
 else if(u_sek<2.5)d=abs(length(p)-r)-u_kal;
 else if(u_sek<3.5){float a=atan(p.x,p.y)+PI,s=2.*PI/u_ken;d=cos(floor(.5+a/s)*s-a)*length(p)-r*cos(PI/u_ken);}
 else d=sdStar(p,r,u_ken,max(2.,u_ken*.42));
 if(u_cizgi>.5&&(u_sek<1.5||u_sek>2.5))d=abs(d)-u_kal;
 float aa=1.5/uRes.y,m=1.-smoothstep(-aa-u_yum,aa+u_yum,d);o=vec4(u_renk*m,m);}`,
};
