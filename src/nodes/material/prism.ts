import type { NodeDef } from '../../core/types';
import { B, IMG, N } from '../../graph/params';

/**
 * Prizma: ışığı tayfına ayırır. RGB kaymasından farklı olarak 9 dalga boyunu ayrı ayrı örnekler;
 * yumuşak gökkuşağı saçakları verir. Yönlü ya da merkezden dışa (mercek gibi).
 */
export const prism: NodeDef = {
  key: 'prizma',
  cat: 'mat',
  ab: 'Pr',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [N('mik', 0, 0.08, 0.015, 0.001), N('ang', 0, 360, 0, 1), B('rad', 1), N('egri', 0, 3, 1)],
  fs: `uniform float u_mik,u_ang,u_rad,u_egri;
vec3 spec(float t){return clamp(vec3(1.5-abs(t*4.-3.2),1.5-abs(t*4.-2.),1.5-abs(t*4.-.8)),0.,1.);}
void main(){vec2 d;if(u_rad>.5){vec2 p=vUv-.5;d=p*pow(length(p)*2.,u_egri);}else{float a=radians(u_ang);d=vec2(cos(a),sin(a))*.5;}
 vec4 acc=vec4(0);vec3 w=vec3(0);
 for(int i=0;i<9;i++){float t=float(i)/8.;vec3 s=spec(t);vec4 c=texture(t0,vUv-d*u_mik*(t-.5)*2.);acc.rgb+=c.rgb*s;acc.a+=c.a;w+=s;}
 o=vec4(acc.rgb/w,acc.a/9.);}`,
};
