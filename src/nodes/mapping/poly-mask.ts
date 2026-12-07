import type { NodeDef } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u1 } from '../../core/gl/program';
import { A, B, IMG, N, S, X } from '../../graph/params';
import { inTex, pass, tgt } from '../../graph/evaluate';
import { DEFAULT_MASK, MASK_MAX, parsePts, ptsStr } from './warp-math';

/**
 * Çokgen Maske: önizlemede noktalarla çizilen maske (en çok 32 nokta). Yüzeyin dışına taşan ışığı keser,
 * pencere / kapı / sütun gibi bölgeleri ayırır. Kenarı yumuşatılabilir, ters çevrilebilir.
 * Noktalar modül seçiliyken önizlemede sürüklenir; kenarın ortasındaki küçük noktaya dokununca yeni nokta eklenir,
 * bir noktaya çift dokununca silinir.
 */
const hide = () => false;
const BUF = new Float32Array(MASK_MAX * 2);

export const maskPoints = (s: unknown): [number, number][] => {
  const p = parsePts(s, MASK_MAX);
  return p.length >= 3 ? p : DEFAULT_MASK.map((x) => [...x] as [number, number]);
};

export const polyMask: NodeDef = {
  key: 'cokmaske',
  cat: 'fx',
  ab: 'Cm',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [S('kip', 2), N('yum', 0, 0.2, 0.004, 0.001), B('ters'), A('sifirla'), X('pts', '', hide)],
  fs: `uniform vec2 uP[${MASK_MAX}];uniform float uC,u_kip,u_yum,u_ters;
void main(){vec2 p=vUv*uRes;bool in_=false;float d=1e9;int n=int(uC);
 for(int i=0;i<${MASK_MAX};i++){if(i>=n)break;int j=i==0?n-1:i-1;vec2 a=uP[i]*uRes,b=uP[j]*uRes;
  if((a.y>p.y)!=(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)in_=!in_;
  vec2 pa=p-a,ba=b-a;d=min(d,length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)));}
 float f=max(u_yum*uRes.y,.75);float m=smoothstep(-f,f,in_?d:-d);if(u_ters>.5)m=1.-m;
 vec4 c=texture(t0,vUv);o=u_kip<.5?vec4(c.rgb*m,1.):vec4(vec3(m),1.);}`,
  run(n, rt) {
    const tg = tgt(rt, 'o');
    const pts = maskPoints(n.p.pts);
    BUF.fill(0);
    pts.forEach((p, i) => BUF.set(p, i * 2));
    pass(prog('cokmaske'), tg, n, [inTex(n, 0)], (pg) => {
      const l = pg.loc('uP[0]') ?? pg.loc('uP');
      if (l) gl.uniform2fv(l, BUF);
      u1(pg, 'uC', pts.length);
    });
    rt.out = tg.tex;
  },
  act(n, _rt, key) {
    if (key === 'sifirla') n.p.pts = ptsStr(DEFAULT_MASK);
  },
};
