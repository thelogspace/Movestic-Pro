import type { NodeDef, Runtime, Target } from '../../core/types';
import { prog, u1, u2 } from '../../core/gl/program';
import { caps, gl } from '../../core/gl/context';
import { clearTarget, killTarget, makeTargetEx } from '../../core/gl/target';
import { advancing, S as STATE } from '../../core/state';
import { IMG, N, S } from '../../graph/params';
import { inTex, pass, tgt } from '../../graph/evaluate';

/**
 * Optik Akış: girişteki hareketin yönünü ve hızını piksel piksel ölçer (kamera, video).
 * Düşük çözünürlükte (1/4) parlaklık alınır; her pikselde 5×5 pencereli Lucas–Kanade çözümü
 * (gradyanlardan 2×2 denklem) akışı verir, zamanla yumuşatılır. Akış 0,5 merkezli RG olarak saklanır
 * (yarım kayan nokta yoksa da çalışır). Görünüm: akış rengi, vektör haritası (Yer Değiştir'e bağlanır),
 * hareket maskesi, hareketle iz (duman gibi akan iz) ya da girişi akışla bükme.
 */
const DIV = 4;
/** Saklanan akış ±FMAX uv birimi / kare aralığına sıkıştırılır. */
const FMAX = 0.05;
const DIR = { lum: '_ofl', flow: '_off' } as const;

const FLOW_DEC = `const float FMAX=${FMAX.toFixed(3)};vec2 fdec(vec4 c){return (c.rg-.5)*2.*FMAX;}`;

function low(rt: Runtime, name: string): Target {
  const w = Math.max(8, Math.round(STATE.W / DIV));
  const h = Math.max(8, Math.round(STATE.H / DIV));
  let t = rt.tg[name];
  if (!t || t.w !== w || t.h !== h) {
    if (t) killTarget(t);
    t = rt.tg[name] = makeTargetEx(w, h, caps.internal, caps.type, gl.LINEAR);
    clearTarget(t, 0.5, 0.5, 0, 1);
  }
  return t;
}

export const opticalFlow: NodeDef = {
  key: 'optik',
  cat: 'fx',
  ab: 'Oa',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('gor', 5),
    N('hass', 0.2, 10, 2, 0.1),
    N('esik', 0, 0.3, 0.02, 0.005),
    N('yum', 0, 0.95, 0.6, 0.01),
    N('son', 0.8, 0.995, 0.95, 0.001, (p) => Number(p.gor) === 3),
    N('iz', 0, 4, 1, 0.01, (p) => Number(p.gor) >= 3),
  ],
  progs: {
    // 1/4 çözünürlükte bulanık parlaklık
    [DIR.lum]: `void main(){vec2 d=1./uRes;float s=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=lum(texture(t0,vUv+vec2(i,j)*d*2.).rgb);o=vec4(s/9.,0,0,1);}`,
    // Lucas–Kanade (5×5), t0 şimdiki, t1 önceki parlaklık, t2 önceki akış
    [DIR.flow]: `uniform vec2 uLow;uniform float u_hass,u_esik,u_yum;${FLOW_DEC}
void main(){vec2 d=1./uLow;float a=0.,b=0.,c=0.,e=0.,f=0.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 u=vUv+vec2(i,j)*d;
  float ix=(texture(t0,u+vec2(d.x,0)).r-texture(t0,u-vec2(d.x,0)).r+texture(t1,u+vec2(d.x,0)).r-texture(t1,u-vec2(d.x,0)).r)*.25;
  float iy=(texture(t0,u+vec2(0,d.y)).r-texture(t0,u-vec2(0,d.y)).r+texture(t1,u+vec2(0,d.y)).r-texture(t1,u-vec2(0,d.y)).r)*.25;
  float it=texture(t0,u).r-texture(t1,u).r;
  a+=ix*ix;b+=ix*iy;c+=iy*iy;e+=ix*it;f+=iy*it;}
 float det=a*c-b*b+1e-5;vec2 v=-vec2(c*e-b*f,a*f-b*e)/det; // piksel / kare
 v*=d*u_hass;float m=length(v);
 v*=smoothstep(u_esik*.02,u_esik*.02+.002,m)*step(.0004,a+c); // düz yüzeyde ve eşik altında sıfır
 if(m>FMAX)v*=FMAX/m;
 v=mix(v,fdec(texture(t2,vUv)),u_yum);
 o=vec4(v/(2.*FMAX)+.5,0,1);}`,
  },
  fs: `uniform float u_gor,u_son,u_iz;${FLOW_DEC}
void main(){vec2 v=fdec(texture(t1,vUv));float m=clamp(length(v)/FMAX*3.,0.,1.);vec4 c=texture(t0,vUv);
 if(u_gor<.5){float h=atan(v.y,v.x)/(2.*PI);o=vec4(hsv2rgb(vec3(h,.85,1.))*m,1.);}
 else if(u_gor<1.5)o=vec4(v/(2.*FMAX)+.5,m,1.);
 else if(u_gor<2.5)o=vec4(vec3(m),m);
 else if(u_gor<3.5){vec2 uv=vUv-v*u_iz*4.;vec4 pr=texture(t2,uv)*inb(uv)*u_son;o=clamp(pr+c*m,0.,1.);}
 else{vec2 uv=vUv-v*u_iz*6.;o=texture(t0,uv);}}`,
  run(n, rt) {
    const src = inTex(n, 0);
    const tg = tgt(rt, 'o');
    if (!src) {
      clearTarget(tg);
      rt.out = tg.tex;
      return;
    }
    // durakken hareket yok: son kare olduğu gibi kalır (geri besleme gibi)
    if (!advancing() && rt.out) return;
    const flip = !!rt.s.flip;
    rt.s.flip = !flip;
    const lCur = low(rt, flip ? 'l1' : 'l0');
    const lPrev = low(rt, flip ? 'l0' : 'l1');
    const fCur = low(rt, flip ? 'f1' : 'f0');
    const fPrev = low(rt, flip ? 'f0' : 'f1');
    pass(prog(DIR.lum), lCur, null, [src]);
    pass(prog(DIR.flow), fCur, n, [lCur.tex, lPrev.tex, fPrev.tex], (pg) => u2(pg, 'uLow', lCur.w, lCur.h));
    const gor = Number(n.p.gor) | 0;
    if (gor === 3) {
      const a = tgt(rt, 'a');
      const b = tgt(rt, 'b');
      const prev = flip ? a : b;
      const next = flip ? b : a;
      pass(prog('optik'), next, n, [src, fCur.tex, prev.tex]);
      rt.out = next.tex;
      return;
    }
    pass(prog('optik'), tg, n, [src, fCur.tex, null], (pg) => u1(pg, 'u_gor', gor));
    rt.out = tg.tex;
  },
};
