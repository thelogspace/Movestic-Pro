import type { NodeDef } from '../../core/types';
import { C, N, S } from '../../graph/params';

/**
 * Işın Sahnesi: uzaklık alanıyla (SDF) çizilen sonsuz 3B sahneler; kamera ileri uçar.
 * Tünel, küre alanı, gyroid, simit alanı, kutu ızgarası.
 */
export const raymarch: NodeDef = {
  key: 'isinsahne',
  cat: 'src',
  ab: 'Is',
  isNew: true,
  ins: [],
  out: 'img',
  ps: [
    S('sek', 5),
    N('hiz', 0, 6, 1.2),
    N('don', -2, 2, 0.2),
    N('olc', 0.3, 2, 1),
    N('sis', 0, 3, 1),
    N('isik', 0, 2, 0.8),
    N('ton', -2, 2, 0.4),
    N('parla', 0, 2, 0.4),
    C('c1', '#ff7a59'),
    C('c2', '#07050c'),
  ],
  fs: `uniform float u_sek,u_hiz,u_don,u_olc,u_sis,u_isik,u_ton,u_parla;uniform vec3 u_c1,u_c2;
float map(vec3 p){
 if(u_sek<.5){vec2 q=rot(p.xy,p.z*.15);float a=atan(q.y,q.x);return 1.3*u_olc-length(q)+.12*sin(a*6.+p.z*2.)*sin(p.z*.7);}
 if(u_sek<1.5){vec3 q=mod(p+2.,4.)-2.;return length(q)-.8*u_olc;}
 if(u_sek<2.5){vec3 q=p*1.6/u_olc;return abs(dot(sin(q),cos(q.yzx)))/(1.6/u_olc)*.55-.06;}
 if(u_sek<3.5){vec3 q=mod(p+2.,4.)-2.;q.xy=rot(q.xy,uTime*.5);q.yz=rot(q.yz,uTime*.3);return length(vec2(length(q.xz)-.9*u_olc,q.y))-.22*u_olc;}
 vec3 q=mod(p+1.5,3.)-1.5,d=abs(q)-vec3(.5*u_olc);return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-.04;}
vec3 nor(vec3 p){vec2 e=vec2(.002,-.002);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
void main(){vec2 uv=asp(vUv)*2.;vec3 ro=vec3(0,0,uTime*u_hiz);if(u_sek>.5&&u_sek<2.5)ro.xy=vec2(.0,.3);
 if(u_sek>3.5)ro.xy=vec2(1.5);
 vec3 rd=normalize(vec3(rot(uv,uTime*u_don),1.6));float t=0.,g=0.;bool hit=false;
 for(int i=0;i<90;i++){float d=map(ro+rd*t);g+=.012/(.02+d*d);if(d<.001*t+.001){hit=true;break;}t+=d*.8;if(t>40.)break;}
 float fog=1.-exp(-t*u_sis*.09);vec3 col=u_c2;
 if(hit){vec3 p=ro+rd*t,n=nor(p),l=normalize(vec3(.4,.6,-1.));float df=max(dot(n,-rd),0.)*.7+max(dot(n,l),0.)*.3;
  float sp=pow(max(dot(reflect(rd,n),l),0.),24.)*u_isik;vec3 base=hue(u_c1,p.z*u_ton*.25);
  col=mix(base*(.15+df)+sp,u_c2,fog);}
 col+=hue(u_c1,ro.z*u_ton*.25)*g*u_parla*.02*(1.-fog*.5);o=vec4(col,1);}`,
};
