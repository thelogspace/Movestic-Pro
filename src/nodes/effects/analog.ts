import type { NodeDef } from '../../core/types';
import { IMG, N } from '../../graph/params';

/** Analog TV: tarama çizgileri, ekran eğriliği, iz kayması, parazit bandı, renk taşması, gren. */
export const analog: NodeDef = {
  key: 'analog',
  cat: 'fx',
  ab: 'At',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('tar', 0, 1, 0.45),
    N('egri', 0, 1, 0.3),
    N('titre', 0, 1, 0.25),
    N('bant', 0, 1, 0.4),
    N('kay', 0, 1, 0.35),
    N('gren', 0, 1, 0.2),
    N('vin', 0, 1, 0.4),
  ],
  fs: `uniform float u_tar,u_egri,u_titre,u_bant,u_kay,u_gren,u_vin;
void main(){vec2 cc=vUv*2.-1.;cc*=1.+u_egri*.22*dot(cc.yx,cc.yx);vec2 uv=cc*.5+.5;float t=uTime;
 float ln=floor(uv.y*uRes.y/2.);uv.x+=(hash12(vec2(ln,floor(t*24.)))-.5)*u_titre*.012;
 float bp=fract(t*.13);float band=smoothstep(.05,0.,abs(uv.y-bp))*u_bant;uv.x+=band*.04*(hash12(vec2(floor(uv.y*uRes.y),floor(t*30.)))-.5);
 float k=u_kay*.006;vec4 g=texture(t0,uv);
 vec3 c=vec3(texture(t0,uv-vec2(k,0)).r,g.g,texture(t0,uv+vec2(k,0)).b);
 c=mix(c,(texture(t0,uv+vec2(k*2.5,0)).rgb+texture(t0,uv-vec2(k*2.5,0)).rgb)*.5,u_kay*.35);
 c+=band*.3*hash12(gl_FragCoord.xy+fract(t)*91.);
 c*=1.-u_tar*.55*(.5-.5*cos(gl_FragCoord.y*PI));
 c+=(hash12(gl_FragCoord.xy+fract(t*7.)*137.)-.5)*u_gren*.3;
 c*=1.-u_vin*.4*dot(cc,cc);o=vec4(max(c,0.),1)*inb(uv);}`,
};
