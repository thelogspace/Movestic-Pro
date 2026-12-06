import type { NodeDef, Params } from '../../core/types';
import { B, C, I, N, S } from '../../graph/params';

const point = (p: Params) => Number(p.tip) === 1;

/**
 * Işık (2.5B): görüntüyü bir yüzey gibi aydınlatır. Yükseklik parlaklıktan ya da 2. girişten (gri yükseklik ya da
 * normal haritası) gelir. Yön ya da nokta ışığı, parlama (yansıyan ışık), kenar ışığı, ortam ve yumuşak öz-gölge.
 * Işığın konumu bir LFO / dokunma ile canlandırılabilir.
 */
export const light2d: NodeDef = {
  key: 'isik',
  cat: 'mat',
  ab: 'Iş',
  isNew: true,
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [
    S('tip', 2),
    N('lx', -1.5, 1.5, -0.5),
    N('ly', -1.5, 1.5, 0.6),
    N('lz', 0.05, 2, 0.6),
    N('menzil', 0.2, 4, 1.4, 0.01, point),
    C('renk', '#fff1dc'),
    N('siddet', 0, 4, 1.4),
    N('ortam', 0, 1, 0.18),
    C('ortamrenk', '#5a6a9a'),
    N('parla', 0, 3, 0.8),
    N('sert', 2, 200, 40, 1),
    N('kenar', 0, 2, 0),
    N('guc', 0, 20, 6, 0.1),
    N('golge', 0, 1, 0.5),
    B('nharita'),
  ],
  fs: `uniform float u_tip,u_lx,u_ly,u_lz,u_menzil,u_siddet,u_ortam,u_parla,u_sert,u_kenar,u_guc,u_golge,u_nharita;uniform vec3 u_renk,u_ortamrenk;
float H(vec2 u){if(h1>.5){vec4 c=texture(t1,u);return lum(c.rgb);}vec4 c=texture(t0,u);return lum(c.rgb)*.85+c.a*.15;}
vec3 NRM(vec2 u){if(h1>.5&&u_nharita>.5)return normalize(texture(t1,u).xyz*2.-1.);vec2 e=1.5/uRes;
 return normalize(vec3((H(u-vec2(e.x,0))-H(u+vec2(e.x,0)))*u_guc,(H(u-vec2(0,e.y))-H(u+vec2(0,e.y)))*u_guc,1.));}
void main(){vec4 c=texture(t0,vUv);vec3 al=c.a>0.?c.rgb/c.a:vec3(0);vec3 n=NRM(vUv);
 vec2 p=asp(vUv);vec3 L;float att=1.;
 if(u_tip<.5)L=normalize(vec3(u_lx,u_ly,u_lz));
 else{vec3 d=vec3(vec2(u_lx*.5*ASP,u_ly*.5)-p,u_lz);float dl=length(d);L=d/dl;att=1./(1.+dl*dl/(u_menzil*u_menzil)*4.);}
 vec3 V=vec3(0,0,1);float nl=max(dot(n,L),0.);float sp=pow(max(dot(reflect(-L,n),V),0.),u_sert)*u_parla;
 float sh=1.;if(u_golge>0.){vec2 dir=normalize(L.xy+1e-4)/uRes*6.;float h0=H(vUv);float occ=0.;
  for(int i=1;i<=12;i++){float f=float(i);float hh=H(vUv+dir*f*f*.35);occ=max(occ,(hh-h0)*u_guc*.12-f*f*.35*L.z*.02);}
  sh=1.-clamp(occ*4.,0.,1.)*u_golge;}
 float rim=pow(1.-max(n.z,0.),2.)*u_kenar;
 vec3 lit=al*(u_ortamrenk*u_ortam+u_renk*nl*u_siddet*att*sh)+u_renk*(sp*att*sh+rim*.6);
 o=vec4(lit*c.a,c.a);}`,
};
