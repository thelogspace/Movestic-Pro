import type { NodeDef } from '../../core/types';
import { C, IMG, N } from '../../graph/params';

/**
 * Renk Tekerleri: gölge (lift), orta ton (gama) ve parlak (gain) bölgelerine ayrı renk tonu verir.
 * Sinema renk düzenlemesinin klasik üçlüsü; split toning de buradan yapılır (gölge mavi, parlak turuncu…).
 */
export const colorWheels: NodeDef = {
  key: 'renkteker',
  cat: 'col',
  ab: 'Rt',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    C('golge', '#2f6bff'),
    N('golgeg', 0, 1, 0.25),
    C('orta', '#ffffff'),
    N('ortag', 0, 1, 0),
    C('parlak', '#ffb070'),
    N('parlakg', 0, 1, 0.25),
    N('doy', 0, 2, 1),
    N('karis', 0, 1, 1),
  ],
  fs: `uniform vec3 u_golge,u_orta,u_parlak;uniform float u_golgeg,u_ortag,u_parlakg,u_doy,u_karis;
vec3 tint(vec3 t){return t-lum(t);}
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);float l=lum(r);
 vec3 lift=tint(u_golge)*u_golgeg*.5,gain=1.+tint(u_parlak)*u_parlakg,gm=1.-tint(u_orta)*u_ortag*.8;
 vec3 g=(r+lift*(1.-r))*gain;g=pow(max(g,0.),max(gm,vec3(.05)));g=mix(vec3(lum(g)),g,u_doy);
 o=vec4(mix(r,max(g,0.),u_karis)*c.a,c.a);}`,
};
