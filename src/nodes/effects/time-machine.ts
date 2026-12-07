import type { NodeDef, Params, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u1 } from '../../core/gl/program';
import { COARSE } from '../../core/dom';
import { advancing, S as STATE } from '../../core/state';
import { I, N, S } from '../../graph/params';
import { inTex, pass, sel, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/** Bellekte tutulan kare sayısı (doku dizisi katmanı). */
const LAYERS = COARSE ? 24 : 48;

interface TmState {
  tex: WebGLTexture | null;
  fb: WebGLFramebuffer | null;
  w: number;
  h: number;
  head: number;
  count: number;
  /** son yazılan kare (aynı karede iki kez yazılmasın) */
  at: number;
}
const st = (rt: Runtime) => local<TmState>(rt, () => ({ tex: null, fb: null, w: 0, h: 0, head: 0, count: 0, at: -1 }));

function free(s: TmState): void {
  if (s.tex) gl.deleteTexture(s.tex);
  if (s.fb) gl.deleteFramebuffer(s.fb);
  s.tex = null;
  s.fb = null;
  s.count = 0;
}

function ensure(s: TmState, w: number, h: number): void {
  if (s.tex && s.w === w && s.h === h) return;
  free(s);
  s.tex = gl.createTexture();
  s.fb = gl.createFramebuffer();
  if (!s.tex || !s.fb) throw new Error('GPU memory');
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, LAYERS);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  s.w = w;
  s.h = h;
  s.head = 0;
  s.count = 0;
}

const is =
  (...v: number[]) =>
  (p: Params) =>
    v.includes(Number(p.mod));

/**
 * Zaman Tüneli: son karelerin halka belleği. Gecikme, yankı izi, yarık tarama (her satır farklı zamandan)
 * ya da ikinci girişteki harita ile zaman kaydırma.
 */
export const timeMachine: NodeDef = {
  key: 'gecikme',
  cat: 'fx',
  ab: 'Zt',
  isNew: true,
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [
    S('mod', 4, 1),
    N('gec', 1, LAYERS - 1, 12, 1, is(0)),
    N('yanki', 2, 12, 6, 1, is(1)),
    N('aralik', 1, 8, 3, 1, is(1)),
    N('son', 0.3, 1, 0.8, 0.01, is(1)),
    S('yon', 3, 0, is(2)),
    N('menzil', 2, LAYERS - 1, LAYERS - 1, 1, is(2, 3)),
    S('coz', 2),
  ],
  fs: `uniform highp sampler2DArray uA;uniform float uHead,uL,uN;
uniform float u_mod,u_gec,u_yanki,u_aralik,u_son,u_yon,u_menzil;
vec4 F(float k,vec2 uv){k=clamp(floor(k),0.,max(uN-1.,0.));return texture(uA,vec3(uv,mod(uHead-k+uL,uL)));}
vec4 FS(float k,vec2 uv){return mix(F(k,uv),F(k+1.,uv),fract(k));}
void main(){if(uN<.5){o=texture(t0,vUv);return;}
 if(u_mod<.5)o=F(u_gec,vUv);
 else if(u_mod<1.5){vec4 s=texture(t0,vUv);float a=1.;for(int i=1;i<12;i++){if(float(i)>=u_yanki)break;a*=u_son;s=max(s,F(float(i)*u_aralik,vUv)*a);}o=s;}
 else if(u_mod<2.5){float k=u_yon<.5?vUv.y:u_yon<1.5?vUv.x:clamp(length(asp(vUv))*1.6,0.,1.);o=FS(k*u_menzil,vUv);}
 else{float k=h1>.5?lum(texture(t1,vUv).rgb):vUv.y;o=FS(k*u_menzil,vUv);}}`,
  run(n, rt) {
    const s = st(rt);
    const half = sel(n, 'coz') === 0;
    const w = Math.max(16, Math.round(STATE.W * (half ? 0.5 : 1)));
    const h = Math.max(16, Math.round(STATE.H * (half ? 0.5 : 1)));
    ensure(s, w, h);
    const src = inTex(n, 0);
    if (s.at !== STATE.frame && (advancing() || s.count === 0) && src && s.fb && s.tex) {
      s.head = (s.head + 1) % LAYERS;
      s.count = Math.min(s.count + 1, LAYERS);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, s.tex, 0, s.head);
      pass(prog('_copy'), { tex: s.tex, fb: s.fb, rb: null, w, h }, null, [src]);
    }
    s.at = STATE.frame;
    const tg = tgt(rt, 'o');
    const arr = s.tex;
    pass(prog('gecikme'), tg, n, [src, inTex(n, 1)], (pg) => {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, arr);
      gl.uniform1i(pg.loc('uA'), 3);
      gl.activeTexture(gl.TEXTURE0);
      u1(pg, 'uHead', s.head);
      u1(pg, 'uL', LAYERS);
      u1(pg, 'uN', s.count);
    });
    rt.out = tg.tex;
  },
  dispose(rt) {
    free(st(rt));
  },
};
