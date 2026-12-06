import type { NodeDef, Params } from '../../core/types';
import { B, C, IMG, N } from '../../graph/params';

const mono = (p: Params) => Number(p.renkli) !== 1;

/**
 * Karakter (ASCII): görüntüyü parlaklığa göre seçilen karakterlerle yeniden çizer.
 * 10 karakterlik 5×5 bit eşlem projenin kendi çizimidir (yazı tipi kullanılmaz).
 */
export const ascii: NodeDef = {
  key: 'ascii',
  cat: 'fx',
  ab: 'As',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('boy', 4, 32, 10, 1),
    N('kon', 0.3, 3, 1.2),
    B('renkli', 1),
    B('ters'),
    C('c1', '#9dff9d', mono),
    C('c2', '#040805'),
  ],
  fs: `uniform float u_boy,u_kon,u_renkli,u_ters;uniform vec3 u_c1,u_c2;
const int G[10]=int[10](0,4,131200,14336,145536,459200,476718,27070835,11512810,22511061);
void main(){vec2 cell=floor(gl_FragCoord.xy/u_boy),f=fract(gl_FragCoord.xy/u_boy);vec4 s=texture(t0,(cell+.5)*u_boy/uRes);
 vec3 c=s.a>0.?s.rgb/s.a:vec3(0);float v=clamp((lum(c)*s.a-.5)*u_kon+.5,0.,.999);if(u_ters>.5)v=.999-v;
 int g=G[int(v*10.)];int gx=int(f.x*5.),gy=4-int(f.y*5.);float on=float((g>>(24-(gy*5+gx)))&1);
 vec3 fg=u_renkli>.5?clamp(c*1.4,0.,1.):u_c1;o=vec4(mix(u_c2,fg,on),1);}`,
};
