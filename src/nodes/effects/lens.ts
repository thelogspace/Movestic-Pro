import type { NodeDef } from '../../core/types';
import { IMG, N } from '../../graph/params';

/** Mercek: fıçı / iğne yastığı bozulması, renk sapması (kanal başına), yakınlaşma, kenar kararması. */
export const lens: NodeDef = {
  key: 'mercek',
  cat: 'fx',
  ab: 'Mr',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    N('boz', -1, 1, 0.35),
    N('kroma', 0, 1, 0.3),
    N('zoom', 0.5, 2, 1),
    N('vin', 0, 1, 0.25),
    N('cx', -1, 1, 0),
    N('cy', -1, 1, 0),
  ],
  fs: `uniform float u_boz,u_kroma,u_zoom,u_vin,u_cx,u_cy;
vec2 D(vec2 q,float k){float r2=dot(q,q);return q*(1.+k*r2+k*.4*r2*r2);}
void main(){vec2 c=vec2(u_cx*.5*ASP,u_cy*.5),q=(asp(vUv)-c)/u_zoom;
 vec2 ur=unasp(c+D(q,u_boz+u_kroma*.12)),ug=unasp(c+D(q,u_boz)),ub=unasp(c+D(q,u_boz-u_kroma*.12));
 vec4 g=texture(t0,ug)*inb(ug);vec4 col=vec4(texture(t0,ur).r*inb(ur),g.g,texture(t0,ub).b*inb(ub),g.a);
 col.a=max(col.a,max(col.r,col.b));col.rgb*=1.-u_vin*smoothstep(.2,1.2,length(asp(vUv))*1.4);o=col;}`,
};
