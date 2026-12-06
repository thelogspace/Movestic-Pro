import type { NodeDef } from '../../core/types';
import { B, IMG, N, S } from '../../graph/params';

/** Kabartma: parlaklığı yükseklik sayıp yüzey normali çıkarır; gri kabartma ya da ışıklı metal görünüm. */
export const emboss: NodeDef = {
  key: 'kabartma',
  cat: 'mat',
  ab: 'Kb',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('mod', 2, 1),
    N('guc', 0, 20, 6, 0.1),
    N('ang', 0, 360, 135, 1),
    N('yuk', 0.2, 3, 1),
    N('par', 0, 2, 0.7),
    N('gen', 0.5, 4, 1.5, 0.1),
    B('renkli', 1),
  ],
  fs: `uniform float u_mod,u_guc,u_ang,u_yuk,u_par,u_gen,u_renkli;
float H(vec2 u){vec4 c=texture(t0,u);return lum(c.rgb)+c.a*.2;}
void main(){vec2 e=u_gen/uRes;vec3 n=normalize(vec3((H(vUv-vec2(e.x,0))-H(vUv+vec2(e.x,0)))*u_guc,(H(vUv-vec2(0,e.y))-H(vUv+vec2(0,e.y)))*u_guc,1.));
 float a=radians(u_ang);vec3 L=normalize(vec3(cos(a),sin(a),u_yuk));vec4 c=texture(t0,vUv);
 if(u_mod<.5){o=vec4(vec3(.5+dot(n.xy,L.xy)*.6),1);return;}
 float df=max(dot(n,L),0.),sp=pow(max(reflect(-L,n).z,0.),24.)*u_par;
 vec3 base=u_renkli>.5?c.rgb:vec3(c.a*.75);o=vec4(base*(.2+df)+sp*c.a,c.a);}`,
};
