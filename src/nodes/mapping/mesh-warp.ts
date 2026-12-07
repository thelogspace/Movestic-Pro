import type { NodeDef, Runtime } from '../../core/types';
import { gl, EMPTY } from '../../core/gl/context';
import { progCustom, u1, ui } from '../../core/gl/program';
import { A, B, Grp, IMG, N, S, X } from '../../graph/params';
import { P, inTex, sel, tgt } from '../../graph/evaluate';
import { gridOf, gridPts, parsePts, ptsStr, resample, warpAt } from './warp-math';

/**
 * Izgara Bükme (mesh warp): görüntü 3×3 … 6×6 noktalı bir ızgaraya gerilir; noktalar önizlemede sürüklenir.
 * Kavisli duvar, kolon, kubbe gibi düz olmayan yüzeylere oturtmak için. Yumuşak bükmede yüzey noktalardan geçen
 * eğrilerle (Catmull–Rom) kurulur. Kenar harmanlama: iki projektör üst üste bindiğinde ortak bölgede ışık
 * toplamı sabit kalsın diye kenarlar gama düzeltmeli rampayla karartılır.
 */
export const WARP_N = [3, 4, 5, 6] as const;
const RES = 40;
const hide = () => false;

export const warpN = (p: Record<string, unknown>): number => WARP_N[Number(p.nok) | 0] ?? 3;

const VS = `#version 300 es
layout(location=0) in vec2 aP;layout(location=1) in vec2 aT;out vec2 vT;
void main(){vT=aT;gl_Position=vec4(aP*2.-1.,0,1);}`;
const FS = `#version 300 es
precision highp float;in vec2 vT;out vec4 o;uniform sampler2D t0;
uniform float uL,uR,uB,uT,uG,uGrid,uN;
float ramp(float x,float w){return w<=0.?1.:pow(smoothstep(0.,1.,clamp(x/w,0.,1.)),1./uG);}
void main(){vec4 c=texture(t0,vT);
 float k=ramp(vT.x,uL)*ramp(1.-vT.x,uR)*ramp(vT.y,uB)*ramp(1.-vT.y,uT);c.rgb*=k;
 if(uGrid>.5){vec2 g=abs(fract(vT*(uN-1.)+.5)-.5)/fwidth(vT*(uN-1.));float l=1.-clamp(min(g.x,g.y)-.5,0.,1.);
  vec2 s=abs(fract(vT*(uN-1.)*4.+.5)-.5)/fwidth(vT*(uN-1.)*4.);float l2=1.-clamp(min(s.x,s.y)-.5,0.,1.);
  c.rgb=mix(c.rgb,vec3(1,.48,.35),max(l,l2*.35));}
 o=c;}`;

interface WarpGpu {
  vao: WebGLVertexArrayObject;
  pos: WebGLBuffer;
  uv: WebGLBuffer;
  idx: WebGLBuffer;
  key: string;
}

function gpu(rt: Runtime): WarpGpu {
  let g = rt.s.warp as WarpGpu | undefined;
  if (g) return g;
  const vao = gl.createVertexArray();
  const pos = gl.createBuffer();
  const uv = gl.createBuffer();
  const idx = gl.createBuffer();
  if (!vao) throw new Error('GPU memory');
  gl.bindVertexArray(vao);
  const T: number[] = [];
  const I: number[] = [];
  for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) T.push(i / RES, j / RES);
  for (let j = 0; j < RES; j++)
    for (let i = 0; i < RES; i++) {
      const a = j * (RES + 1) + i;
      I.push(a, a + 1, a + RES + 1, a + 1, a + RES + 2, a + RES + 1);
    }
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(T.length), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, uv);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(T), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  g = { vao, pos, uv, idx, key: '' };
  rt.s.warp = g;
  return g;
}

export const meshWarp: NodeDef = {
  key: 'izgarab',
  cat: 'fx',
  ab: 'Ib',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('nok', WARP_N.length),
    B('yumusak', 1),
    B('izgara'),
    A('sifirla'),
    X('pts', '', hide),
    Grp('harman'),
    N('hsol', 0, 0.5, 0, 0.005),
    N('hsag', 0, 0.5, 0, 0.005),
    N('halt', 0, 0.5, 0, 0.005),
    N('hust', 0, 0.5, 0, 0.005),
    N('hgam', 1, 3, 2.2, 0.05),
  ],
  run(n, rt) {
    const tg = tgt(rt, 'o');
    const g = gpu(rt);
    const N0 = warpN(n.p);
    const smooth = !!sel(n, 'yumusak');
    const key = `${String(n.p.pts)}|${N0}|${smooth ? 1 : 0}`;
    if (g.key !== key) {
      const grid = gridOf(n.p.pts, N0);
      const pos = new Float32Array((RES + 1) * (RES + 1) * 2);
      let k = 0;
      for (let j = 0; j <= RES; j++)
        for (let i = 0; i <= RES; i++) {
          const p = warpAt(grid, N0, i / RES, j / RES, smooth);
          pos[k++] = p[0];
          pos[k++] = p[1];
        }
      gl.bindBuffer(gl.ARRAY_BUFFER, g.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
      g.key = key;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb);
    gl.viewport(0, 0, tg.w, tg.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pg = progCustom(
      '_warp',
      () => VS,
      () => FS,
    );
    gl.useProgram(pg.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, inTex(n, 0) ?? EMPTY);
    ui(pg, 't0', 0);
    u1(pg, 'uL', P(n, 'hsol'));
    u1(pg, 'uR', P(n, 'hsag'));
    u1(pg, 'uB', P(n, 'halt'));
    u1(pg, 'uT', P(n, 'hust'));
    u1(pg, 'uG', P(n, 'hgam'));
    u1(pg, 'uGrid', sel(n, 'izgara'));
    u1(pg, 'uN', N0);
    gl.bindVertexArray(g.vao);
    gl.drawElements(gl.TRIANGLES, RES * RES * 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    rt.out = tg.tex;
  },
  onParam(n, _rt, key) {
    if (key !== 'nok') return;
    // nokta sayısı değişti: yüzeyin biçimi korunarak yeniden örneklenir
    const old = parsePts(n.p.pts, 64);
    const m = warpN(n.p);
    const on = Math.round(Math.sqrt(old.length));
    n.p.pts = on >= 2 && on * on === old.length ? ptsStr(resample(old, on, m, !!Number(n.p.yumusak))) : '';
  },
  act(n, _rt, key) {
    if (key === 'sifirla') n.p.pts = ptsStr(gridPts(warpN(n.p)));
  },
  dispose(rt) {
    const g = rt.s.warp as WarpGpu | undefined;
    if (!g) return;
    [g.pos, g.uv, g.idx].forEach((b) => gl.deleteBuffer(b));
    gl.deleteVertexArray(g.vao);
  },
};
