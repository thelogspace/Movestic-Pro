import type { NodeDef, Params, Runtime, Target } from '../../core/types';
import { prog, u1, u2 } from '../../core/gl/program';
import { caps, gl } from '../../core/gl/context';
import { clearTarget, killTarget, makeTargetEx } from '../../core/gl/target';
import { advancing, S as STATE } from '../../core/state';
import { IMG, N, S } from '../../graph/params';
import { P, inTex, pass, sel, tgt } from '../../graph/evaluate';

/** Tip: 0 yakınlaş, 1 döndür, 2 yön (sabit bulanıklıklar), 3 gerçek hareket (kareler arası ölçülen hız). */
export const REAL = 3;
const real = (p: Params) => Number(p.tip) === REAL;
const centered = (p: Params) => Number(p.tip) < 2;

/** Akış ±FMAX uv birimi / kare aralığında, 0,5 merkezli saklanır (yarım kayan nokta olmasa da çalışır). */
const FMAX = 0.25;
const CODEC = `const float FMAX=${FMAX.toFixed(2)};vec2 fdec(vec4 c){return (c.rg-.5)*2.*FMAX;}vec4 fenc(vec2 v){v=clamp(v,-FMAX,FMAX);return vec4(v/(2.*FMAX)+.5,0,1);}`;
/** Hareket ölçme katmanları: 1/4, 1/8, 1/16 çözünürlük (kabadan inceye). */
const LEVELS = [4, 8, 16] as const;
/** Deklanşör açısının ölçüldüğü kare hızı (sinema). */
const FILM_FPS = 24;

/**
 * Hız bulanıklığı.
 * Sabit tipler (yakınlaş, döndür, yön) bütün görüntüyü aynı biçimde bulandırır.
 * Gerçek hareket, kameranın deklanşörü gibi çalışır: her pikselin önceki kareden bu yana nereye gittiği
 * ölçülür (üç katmanlı Lucas–Kanade: kaba katmanda büyük hareket, ince katmanda ayrıntı), görüntü yalnız o
 * yönde ve o kadar bulandırılır. Duran yerler keskin kalır. Bulanıklık hareket eden nesnenin kenarından
 * dışarı da taşar (komşu en büyük hız + kapsama ağırlığı). Miktar deklanşör açısıdır (24 fps sinema kamerası gibi; 180° = 1/48 sn pozlama), kare hızından bağımsız.
 */
function lowT(rt: Runtime, name: string, div: number): Target {
  const w = Math.max(4, Math.round(STATE.W / div));
  const h = Math.max(4, Math.round(STATE.H / div));
  let t = rt.tg[name];
  if (!t || t.w !== w || t.h !== h) {
    if (t) killTarget(t);
    t = rt.tg[name] = makeTargetEx(w, h, caps.internal, caps.type, gl.LINEAR);
    clearTarget(t, 0.5, 0.5, 0, 1);
    rt.s.fresh = true; // boyut değişti: önceki kare yok sayılır
  }
  return t;
}

export const motionBlur: NodeDef = {
  key: 'hizbul',
  cat: 'fx',
  ab: 'Hb',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('tip', 4, REAL),
    N('aci', 0, 720, 180, 1, real),
    N('hass', 0.5, 3, 1, 0.05, real),
    N('mik', 0, 1, 0.25, 0.01, (p) => !real(p)),
    N('ang', 0, 360, 0, 1, (p) => Number(p.tip) === 2),
    N('cx', -1, 1, 0, 0.01, centered),
    N('cy', -1, 1, 0, 0.01, centered),
  ],
  progs: {
    // parlaklık: ilk katman görüntüden (3×3 ortalama), sonrakiler bir önceki katmandan
    _hb_l: `uniform vec2 uSrc;uniform float uIsL;void main(){vec2 d=1./uSrc;float s=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec4 c=texture(t0,vUv+vec2(i,j)*d);s+=uIsL>.5?c.r:lum(c.rgb);}
 o=vec4(s/9.,0,0,1);}`,
    // Lucas–Kanade adımı: t0 şimdiki, t1 önceki parlaklık (bu katman), t2 başlangıç akışı (kaba katman ya da önceki adım)
    _hb_f: `uniform vec2 uLow;uniform float uHas;${CODEC}
void main(){vec2 d=1./uLow;vec2 v0=uHas>.5?fdec(texture(t2,vUv)):vec2(0);float a=0.,b=0.,c=0.,e=0.,f=0.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 u=vUv+vec2(i,j)*d;vec2 w=u-v0;
  float ix=(texture(t0,u+vec2(d.x,0)).r-texture(t0,u-vec2(d.x,0)).r+texture(t1,w+vec2(d.x,0)).r-texture(t1,w-vec2(d.x,0)).r)*.25;
  float iy=(texture(t0,u+vec2(0,d.y)).r-texture(t0,u-vec2(0,d.y)).r+texture(t1,w+vec2(0,d.y)).r-texture(t1,w-vec2(0,d.y)).r)*.25;
  float it=texture(t0,u).r-texture(t1,w).r;
  a+=ix*ix;b+=ix*iy;c+=iy*iy;e+=ix*it;f+=iy*it;}
 float det=a*c-b*b;vec2 dv=vec2(0);
 if(det>1e-7&&a+c>2e-4){dv=-vec2(c*e-b*f,a*f-b*e)/det;float m=length(dv);if(m>2.)dv*=2./m;} // bir adımda en çok 2 piksel
 o=fenc(v0+dv*d);}`,
    // komşu en büyük hız (1/16 çözünürlükte): bulanıklığın nesne kenarından dışarı taşması için
    _hb_m: `uniform vec2 uLow;${CODEC}
void main(){vec2 d=1./uLow;vec2 best=vec2(0);float bl=0.;
 for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){vec2 v=fdec(texture(t0,vUv+vec2(i,j)*d*2.));float l=dot(v,v);if(l>bl){bl=l;best=v;}}
 o=fenc(best);}`,
  },
  fs: `uniform float u_tip,u_mik,u_ang,u_cx,u_cy,uK,uN;${CODEC}
float cone(float d,float l){return clamp(1.-d/max(l,1e-3),0.,1.);}
void main(){float j=hash12(gl_FragCoord.xy+fract(uTime)*17.);
 if(u_tip>2.5){vec2 vn=fdec(texture(t2,vUv))*uK;vec4 c0=texture(t0,vUv);
  if(length(vn*uRes)<.75){o=c0;return;}
  vec2 vx=fdec(texture(t1,vUv))*uK;float lx=length(vx*uRes)*.5;
  float w0=1./max(lx,1.);vec4 s=c0*w0;float ws=w0;
  for(int i=0;i<40;i++){if(float(i)>=uN)break;float t=mix(-.5,.5,(float(i)+j)/uN);vec2 y=vUv+vn*t;
   float dist=length((y-vUv)*uRes);float ly=length(fdec(texture(t1,y))*uK*uRes)*.5;
   float w=(cone(dist,ly)+cone(dist,lx))*inb(y);s+=texture(t0,y)*w;ws+=w;}
  o=s/ws;return;}
 vec2 c=vec2(.5+u_cx*.5,.5+u_cy*.5);vec4 s=vec4(0);float ws=0.;
 vec2 dir=vec2(cos(radians(u_ang)),sin(radians(u_ang)));dir.x/=ASP;
 for(int i=0;i<32;i++){float f=(float(i)+j)/32.;vec2 uv;
  if(u_tip<.5)uv=c+(vUv-c)*(1.-u_mik*.6*f);
  else if(u_tip<1.5){vec2 p=vUv-c;p.x*=ASP;p=rot(p,(f-.5)*u_mik*.8);p.x/=ASP;uv=c+p;}
  else uv=vUv+dir*(f-.5)*u_mik*.3;
  float w=1.-f*.4;s+=texture(t0,uv)*w;ws+=w;}
 o=s/ws;}`,
  run(n, rt) {
    const src = inTex(n, 0);
    const tg = tgt(rt, 'o');
    if (!src) {
      clearTarget(tg);
      rt.out = tg.tex;
      return;
    }
    if (sel(n, 'tip') !== REAL) {
      pass(prog('hizbul'), tg, n, [src, null, null]);
      rt.out = tg.tex;
      return;
    }
    const flip = !!rt.s.flip;
    const cur = (k: number) => lowT(rt, `${flip ? 'a' : 'b'}${k}`, LEVELS[k] ?? 4);
    const prev = (k: number) => lowT(rt, `${flip ? 'b' : 'a'}${k}`, LEVELS[k] ?? 4);
    const flow = (k: number, x = '') => lowT(rt, `f${k}${x}`, LEVELS[k] ?? 4);
    const nmax = lowT(rt, 'nm', 16);
    // durakken ya da aynı kare yeniden çizilirken hareket yeniden ölçülmez: son ölçüm kullanılır
    const step = advancing() || STATE.offline || !rt.s.measured;
    if (step) {
      rt.s.flip = !flip;
      // bütün hedefler önce kurulur: yeni kurulan varsa (ilk kare, boyut değişimi) önceki kare yok sayılır
      for (let k = 0; k < LEVELS.length; k++) {
        cur(k);
        prev(k);
        flow(k);
      }
      flow(LEVELS.length - 1, 'x');
      // parlaklık piramidi
      for (let k = 0; k < LEVELS.length; k++) {
        const from = k === 0 ? null : cur(k - 1);
        pass(prog('_hb_l'), cur(k), null, [from ? from.tex : src], (pg) => {
          u2(pg, 'uSrc', from ? from.w : STATE.W, from ? from.h : STATE.H);
          u1(pg, 'uIsL', from ? 1 : 0);
        });
      }
      if (rt.s.fresh) {
        // önceki kare yok: hareket sıfır, bu kare önceki olarak kalır
        rt.s.fresh = false;
        for (let k = 0; k < LEVELS.length; k++) clearTarget(flow(k), 0.5, 0.5, 0, 1);
        clearTarget(nmax, 0.5, 0.5, 0, 1);
      } else {
        // kabadan inceye: en kaba katmanda iki, ötekilerde birer adım
        const lk = (k: number, out: Target, init: Target | null) => {
          const c = cur(k);
          pass(prog('_hb_f'), out, null, [c.tex, prev(k).tex, init ? init.tex : null], (pg) => {
            u2(pg, 'uLow', c.w, c.h);
            u1(pg, 'uHas', init ? 1 : 0);
          });
        };
        const top = LEVELS.length - 1;
        lk(top, flow(top, 'x'), null);
        lk(top, flow(top), flow(top, 'x'));
        lk(top, flow(top, 'x'), flow(top));
        lk(top, flow(top), flow(top, 'x'));
        for (let k = top - 1; k >= 0; k--) lk(k, flow(k), flow(k + 1));
        pass(prog('_hb_m'), nmax, null, [flow(0).tex], (pg) => u2(pg, 'uLow', flow(0).w, flow(0).h));
      }
      rt.s.measured = true;
      // ölçülen hareket iki ölçüm arasındaki süreye aittir (kare hızı düşerse uzun)
      if (STATE.dt > 0) rt.s.dt = Math.min(Math.max(STATE.dt, 1 / 240), 0.25);
    }
    // gerçek kamera gibi: pozlama süresi = açı / 360 × (1 / 24 sn). Hız (uv / sn) × pozlama = iz boyu; böylece
    // görünüm cihazın kare hızından bağımsızdır (telefon, bilgisayar ve dışa aktarma aynı)
    const dt = typeof rt.s.dt === 'number' ? rt.s.dt : 1 / 60;
    const k = ((P(n, 'aci') / 360) * (1 / FILM_FPS) * P(n, 'hass')) / dt;
    pass(prog('hizbul'), tg, n, [src, flow(0).tex, nmax.tex], (pg) => {
      u1(pg, 'uK', k);
      u1(pg, 'uN', caps.gpuKind === 'soft' ? 12 : 28);
    });
    rt.out = tg.tex;
  },
};
