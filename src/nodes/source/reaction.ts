import type { NodeDef, Params, Runtime, Target } from '../../core/types';
import { gl, caps } from '../../core/gl/context';
import { prog, u1, u2 } from '../../core/gl/program';
import { killTarget, makeTargetEx } from '../../core/gl/target';
import { advancing, S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, B, C, I, N, S } from '../../graph/params';
import { P, inTex, pass, sel, tgt } from '../../graph/evaluate';

/** Gray–Scott tepkime-yayılım hazır ayarları: [besleme, öldürme]. Yayımlanmış klasik parametre bölgeleri. */
export const RD_PRESETS: readonly (readonly [number, number])[] = [
  [0.0545, 0.062], // mercan
  [0.029, 0.057], // labirent
  [0.0367, 0.0649], // hücre bölünmesi
  [0.078, 0.061], // solucanlar
  [0.026, 0.051], // dalgalar
];
const custom = (p: Params) => Number(p.hazir) === RD_PRESETS.length;
const SCALES = [0.25, 0.5, 1];

function stateTarget(rt: Runtime, name: string, w: number, h: number): Target {
  let tg = rt.tg[name];
  if (!tg || tg.w !== w || tg.h !== h) {
    if (tg) killTarget(tg);
    tg = rt.tg[name] = makeTargetEx(w, h, caps.stateInternal ?? caps.internal, caps.stateType, gl.NEAREST);
    rt.s.init = true;
  }
  return tg;
}

/**
 * Tepkime-Yayılım: iki maddenin kendiliğinden desen ürettiği simülasyon (mercan, labirent, hücre).
 * Girişe bağlanan görüntünün parlak bölgeleri tohum olur; önizlemede sürükleyerek de çizilir.
 */
export const reaction: NodeDef = {
  key: 'tepkime',
  cat: 'src',
  ab: 'Ty',
  isNew: true,
  ins: [I('img')],
  out: 'img',
  ps: [
    S('hazir', RD_PRESETS.length + 1),
    N('fb', 0.01, 0.1, 0.0545, 0.0005, custom),
    N('kb', 0.04, 0.075, 0.062, 0.0005, custom),
    N('adim', 1, 24, 10, 1),
    S('coz', 3, 1),
    N('besle', 0, 1, 0.5),
    B('firca', 1),
    C('c1', '#0b0816'),
    C('c2', '#ffd9a8'),
    N('kes', 0.05, 0.6, 0.25),
    A('sifirla'),
  ],
  progs: {
    _rd_init: `uniform float uSeed,uDots;
void main(){vec2 p=gl_FragCoord.xy/14.;float b=uDots*step(.93,hash12(floor(p)+uSeed))*step(length(fract(p)-.5),.35);o=vec4(1.,b,0,1);}`,
    _rd_step: `uniform float uF,uK,uFeed,uBrush;uniform vec2 uPx,uPtr;
vec2 T(vec2 o){return texture(t0,vUv+o*uPx).xy;}
void main(){vec2 c=T(vec2(0));vec2 l=-c+.2*(T(vec2(1,0))+T(vec2(-1,0))+T(vec2(0,1))+T(vec2(0,-1)))+.05*(T(vec2(1))+T(vec2(-1))+T(vec2(1,-1))+T(vec2(-1,1)));
 float a=c.x,b=c.y,r=a*b*b;a+=l.x-r+uF*(1.-a);b+=.5*l.y+r-(uK+uF)*b;
 if(h1>.5)b=max(b,smoothstep(.4,.7,lum(texture(t1,vUv).rgb))*uFeed*.5);
 if(uBrush>.5){vec2 d=(vUv-uPtr)*vec2(uPx.y/uPx.x,1.);b=max(b,.9*smoothstep(.025,.0,length(d)));}
 o=vec4(clamp(a,0.,1.),clamp(b,0.,1.),0,1);}`,
  },
  fs: `uniform sampler2D uSt;uniform vec2 uPx;uniform float u_kes;uniform vec3 u_c1,u_c2;
float B(vec2 uv){vec2 q=uv/uPx-.5,i=floor(q),f=fract(q);vec2 b=(i+.5)*uPx;
 return mix(mix(texture(uSt,b).y,texture(uSt,b+vec2(uPx.x,0)).y,f.x),mix(texture(uSt,b+vec2(0,uPx.y)).y,texture(uSt,b+uPx).y,f.x),f.y);}
void main(){float v=smoothstep(u_kes*.4,u_kes,B(vUv));float e=B(vUv+vec2(uPx.x,0))-B(vUv-vec2(uPx.x,0));
 vec3 col=mix(u_c1,u_c2,v)*(1.+e*1.5);o=vec4(max(col,0.),1);}`,
  run(n, rt) {
    const sc = SCALES[sel(n, 'coz')] ?? 0.5;
    const w = Math.max(16, Math.round(STATE.W * sc));
    const h = Math.max(16, Math.round(STATE.H * sc));
    const a = stateTarget(rt, 'a', w, h);
    const b = stateTarget(rt, 'b', w, h);
    if (rt.s.init) {
      rt.s.init = false;
      rt.s.flip = false;
      const seeded = !!inTex(n, 0); // giriş varsa desen yalnızca oradan büyür
      pass(prog('_rd_init'), a, null, [], (pg) => {
        u1(pg, 'uSeed', Math.random() * 100);
        u1(pg, 'uDots', seeded ? 0 : 1);
      });
    }
    const pre = RD_PRESETS[sel(n, 'hazir')];
    const f = pre ? pre[0] : P(n, 'fb');
    const k = pre ? pre[1] : P(n, 'kb');
    const input = inTex(n, 0);
    const brush = sel(n, 'firca') && STATE.ptr.down ? 1 : 0;
    const steps = advancing() ? Math.max(1, Math.round(P(n, 'adim'))) : 0;
    const step = prog('_rd_step');
    let flip = !!rt.s.flip;
    for (let i = 0; i < steps; i++) {
      const src = flip ? b : a;
      const dst = flip ? a : b;
      pass(step, dst, null, [src.tex, input], (pg) => {
        u1(pg, 'uF', f);
        u1(pg, 'uK', k);
        u1(pg, 'uFeed', P(n, 'besle'));
        u1(pg, 'uBrush', brush);
        u2(pg, 'uPx', 1 / w, 1 / h);
        u2(pg, 'uPtr', STATE.ptr.x, STATE.ptr.y);
      });
      flip = !flip;
    }
    rt.s.flip = flip;
    const cur = flip ? b : a;
    const tg = tgt(rt, 'o');
    pass(prog('tepkime'), tg, n, [], (pg) => {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, cur.tex);
      gl.uniform1i(pg.loc('uSt'), 3);
      gl.activeTexture(gl.TEXTURE0);
      u2(pg, 'uPx', 1 / w, 1 / h);
    });
    rt.out = tg.tex;
  },
  act(_n, rt) {
    rt.s.init = true;
    ui.toast(t('toast.feedback_reset'));
  },
};
