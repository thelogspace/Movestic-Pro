import type { NodeDef } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog } from '../../core/gl/program';
import { paletteInto, rampInto } from '../../core/palettes';
import { C, IMG, N, S } from '../../graph/params';
import { inTex, pass, sel, str, tgt } from '../../graph/evaluate';

const PAL = new Float32Array(15);
const twoColor = (p: Record<string, number | string>) => Number(p.pal) === 5;

export const colorMap: NodeDef = {
  key: 'renkharita',
  cat: 'col',
  ab: 'Rh',
  ins: IMG,
  out: 'img',
  ps: [
    S('pal', 7),
    N('kay', 0, 1, 0),
    N('tek', 0.2, 6, 1, 0.1),
    N('hiz', -1, 1, 0),
    N('karis', 0, 1, 1),
    C('c1', '#16131b', twoColor),
    C('c2', '#ff7a59', twoColor),
  ],
  fs: `uniform float u_pal,u_kay,u_tek,u_hiz,u_karis;uniform vec3 uP[5];
void main(){vec4 c=texture(t0,vUv);vec3 r=c.a>0.?c.rgb/c.a:vec3(0);float x=lum(r)*u_tek+u_kay+uTime*u_hiz,t=1.-abs(1.-mod(x,2.));vec3 pc;
 if(u_pal>5.5)pc=hsv2rgb(vec3(x,.8,.95));else{float f=t*4.;int i=int(min(floor(f),3.));pc=mix(uP[i],uP[i+1],f-float(i));}
 r=mix(r,pc,u_karis);o=vec4(r*c.a,c.a);}`,
  run(n, rt) {
    const tg = tgt(rt, 'o');
    const pal = sel(n, 'pal');
    if (pal === 5) rampInto(PAL, str(n, 'c1'), str(n, 'c2'));
    else paletteInto(PAL, Math.min(pal, 4));
    pass(prog('renkharita'), tg, n, [inTex(n, 0)], (pg) => {
      const l = pg.loc('uP');
      if (l) gl.uniform3fv(l, PAL);
    });
    rt.out = tg.tex;
  },
};
