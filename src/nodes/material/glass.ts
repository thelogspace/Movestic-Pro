import type { NodeDef } from '../../core/types';
import { C, I, N } from '../../graph/params';

/**
 * Cam: 2. girişteki şekli (yazı, logo, damla…) cam gibi arka plana (1. giriş) koyar. Kenarlar ışığı kırar,
 * buzlu cam bulanıklaştırır, renk saçılır, parlak bir yansıma çizgisi geçer. Şekil yoksa arka planın kendi
 * parlaklığı cam yüzeyi olur.
 */
export const glass: NodeDef = {
  key: 'cam',
  cat: 'mat',
  ab: 'Cm',
  isNew: true,
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [
    N('kir', 0, 0.3, 0.08, 0.002),
    N('pah', 1, 30, 10, 0.5),
    N('buz', 0, 12, 2, 0.1),
    N('kroma', 0, 1, 0.35),
    N('parla', 0, 2, 0.8),
    C('renk', '#dff6ff'),
    N('renkg', 0, 1, 0.15),
  ],
  fs: `uniform float u_kir,u_pah,u_buz,u_kroma,u_parla,u_renkg;uniform vec3 u_renk;
float M(vec2 u){return h1>.5?texture(t1,u).a:lum(texture(t0,u).rgb);}
float B(vec2 u){vec2 e=u_pah/uRes;float s=M(u)*2.;for(int i=0;i<8;i++){float a=float(i)*.7854;s+=M(u+e*vec2(cos(a),sin(a)));}return s/10.;}
vec4 bg(vec2 u){if(u_buz<.01)return texture(t0,u);vec4 s=vec4(0);vec2 e=u_buz/uRes;
 for(int i=0;i<12;i++){float a=float(i)*2.39996,r=sqrt(float(i)+.5)/3.5;s+=texture(t0,u+e*r*vec2(cos(a),sin(a))*3.);}return s/12.;}
void main(){float m=M(vUv);vec4 base=texture(t0,vUv);if(m<.003&&h1>.5){o=base;return;}
 vec2 e=vec2(max(u_pah*.4,1.),0.)/uRes;vec2 g=vec2(B(vUv+e.xy)-B(vUv-e.xy),B(vUv+e.yx)-B(vUv-e.yx));
 vec2 off=g*u_kir*4.;vec4 c;
 c.r=bg(vUv-off*(1.+u_kroma*.25)).r;c.g=bg(vUv-off).g;c.b=bg(vUv-off*(1.-u_kroma*.25)).b;c.a=1.;
 vec3 n=normalize(vec3(-g*12.,1.));float sp=pow(max(dot(reflect(normalize(vec3(-.4,.5,-1.)),n),vec3(0,0,1)),0.),30.)*u_parla;
 float edge=clamp(length(g)*8.,0.,1.);vec3 col=mix(c.rgb,c.rgb*u_renk,u_renkg)+sp+edge*.08;
 float k=h1>.5?smoothstep(.0,.08,m):1.;o=vec4(mix(base.rgb,col,k),max(base.a,k));}`,
};
