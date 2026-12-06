import type { GraphNode, NodeDef, Params, Runtime } from '../../core/types';
import { gl, caps, QUAD, EMPTY } from '../../core/gl/context';
import { progCustom, u1, u3, u3v, ui, type Program } from '../../core/gl/program';
import { VSQ } from '../../core/gl/glsl-common';
import { setSampling } from '../../core/gl/target';
import { DEG, rgb } from '../../core/math';
import { COARSE } from '../../core/dom';
import { paletteInto } from '../../core/palettes';
import { S as STATE } from '../../core/state';
import { ui as bus } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, B, C, Grp, I, N, S } from '../../graph/params';
import { P, inTex, sel, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { cameraParams, drawSprites, setCamera } from '../../shared/sprites/sprite-draw';
import { RENDER_FS, RENDER_VS, UPDATE_FS } from './particle-shaders';

/** Durum dokusu kenarı: 64² = 4K … 512² = 262K parçacık. */
export const SIM_SIZES = [64, 128, 256, 512] as const;
const MAX_PRERUN_STEPS = 60;

interface Buffers {
  tex: WebGLTexture[];
  fb: WebGLFramebuffer;
}
interface Sim {
  size: number;
  buf: [Buffers, Buffers];
  cur: number;
  head: number;
  acc: number;
  time: number;
  nextBurst: number;
  fired: boolean;
  frame: number;
  prev: [number, number, number];
}
interface PState {
  sim: Sim | null;
  lastTime: number;
  reset: boolean;
}
const ps = (rt: Runtime) => local<PState>(rt, () => ({ sim: null, lastTime: 0, reset: false }));

function makeBuffers(size: number): Buffers {
  const internal = caps.stateInternal;
  if (internal === null) throw new Error(t('err.no_float'));
  const fb = gl.createFramebuffer();
  if (!fb) throw new Error('GPU memory');
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const tex: WebGLTexture[] = [];
  for (let i = 0; i < 3; i++) {
    const tx = gl.createTexture();
    if (!tx) throw new Error('GPU memory');
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, size, size, 0, gl.RGBA, caps.stateType, null);
    setSampling(gl.NEAREST, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tx, 0);
    tex.push(tx);
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error(t('err.no_float'));
  gl.viewport(0, 0, size, size);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fb };
}

function freeSim(s: Sim | null): void {
  if (!s) return;
  for (const b of s.buf) {
    b.tex.forEach((x) => gl.deleteTexture(x));
    gl.deleteFramebuffer(b.fb);
  }
}

function newSim(size: number, n: GraphNode): Sim {
  return {
    size,
    buf: [makeBuffers(size), makeBuffers(size)],
    cur: 0,
    head: 0,
    acc: 0,
    time: 0,
    nextBurst: 0,
    fired: false,
    frame: 0,
    prev: emitterPos(n),
  };
}

function emitterPos(n: GraphNode): [number, number, number] {
  return [P(n, 'ex'), P(n, 'ey'), P(n, 'ez')];
}

const updateProg = (): Program =>
  progCustom(
    '_pupdate',
    () => VSQ,
    () => UPDATE_FS,
  );
const renderProg = (): Program =>
  progCustom(
    '_prender',
    () => RENDER_VS,
    () => RENDER_FS,
  );

/** Bir simülasyon adımı: doğum sayısını hesaplar, güncelleme geçişini çalıştırır, tamponları değiştirir. */
function step(s: Sim, n: GraphNode, dt: number, img: WebGLTexture | null, target: WebGLTexture | null): void {
  const total = s.size * s.size;
  const mode = sel(n, 'emit');
  let spawn = 0;
  if (mode === 0) {
    s.acc += P(n, 'oran') * dt;
    spawn = Math.floor(s.acc);
    s.acc -= spawn;
  } else if (mode === 1) {
    const every = Math.max(P(n, 'aralik'), 0.05);
    while (s.time >= s.nextBurst) {
      spawn += Math.round(P(n, 'patlama'));
      s.nextBurst += every;
    }
  } else if (!s.fired) {
    spawn = Math.round(P(n, 'patlama'));
    s.fired = true;
  }
  spawn = Math.min(spawn, total);
  const src = s.buf[s.cur] as Buffers;
  const dst = s.buf[1 - s.cur] as Buffers;
  const pg = updateProg();
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
  gl.viewport(0, 0, s.size, s.size);
  gl.useProgram(pg.p);
  src.tex.forEach((tx, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, tx);
  });
  ui(pg, 'uA', 0);
  ui(pg, 'uB', 1);
  ui(pg, 'uC', 2);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, img ?? EMPTY);
  ui(pg, 'uImg', 3);
  u1(pg, 'uHasImg', img ? 1 : 0);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, target ?? EMPTY);
  ui(pg, 'uTgt', 4);
  u1(pg, 'uHasTgt', target ? 1 : 0);
  u1(pg, 'uTgtK', P(n, 'hedef'));
  u1(pg, 'uTgtSize', P(n, 'hboy'));
  u1(pg, 'uTgtTh', P(n, 'hesik'));
  u1(pg, 'uTgtSwirl', P(n, 'hgirdap'));
  ui(pg, 'uS', s.size);
  ui(pg, 'uTotal', total);
  ui(pg, 'uSpawnStart', s.head);
  ui(pg, 'uSpawnCount', spawn);
  const l = pg.loc('uSeed');
  if (l) gl.uniform1ui(l, (s.frame++ * 7919 + Math.round(P(n, 'tohum') * 1013)) >>> 0);
  u1(pg, 'uDt', dt);
  u1(pg, 'uTime', s.time);
  u1(pg, 'uImgTh', P(n, 'esik'));
  u1(pg, 'uAspect', STATE.W / STATE.H);
  const em = sel(n, 'yayici');
  ui(pg, 'uEmType', em === 5 && !img ? 1 : em);
  ui(pg, 'uDirType', sel(n, 'yon'));
  const cur = emitterPos(n);
  u3v(pg, 'uEmPos', cur);
  u3v(pg, 'uEmPrev', s.prev);
  s.prev = cur;
  const ya = P(n, 'yaci') * DEG;
  const ye = P(n, 'yegim') * DEG;
  u3(pg, 'uDir', Math.cos(ya) * Math.cos(ye), Math.sin(ya) * Math.cos(ye), Math.sin(ye));
  u1(pg, 'uEmSize', P(n, 'eboy'));
  u1(pg, 'uSpread', P(n, 'yayilim') * DEG);
  u1(pg, 'uSpeed', P(n, 'hiz'));
  u1(pg, 'uSpeedRand', P(n, 'hizrast'));
  u1(pg, 'uLife', P(n, 'omur'));
  u1(pg, 'uLifeRand', P(n, 'omurrast'));
  u3(pg, 'uGravity', 0, -P(n, 'yercek'), 0);
  u3(pg, 'uWind', P(n, 'ruzx'), P(n, 'ruzy'), 0);
  u1(pg, 'uDrag', P(n, 'surt'));
  u1(pg, 'uTurb', P(n, 'turb'));
  u1(pg, 'uTurbScale', P(n, 'turbolc'));
  u1(pg, 'uTurbSpeed', P(n, 'turbhiz'));
  u1(pg, 'uVortex', P(n, 'girdap'));
  u1(pg, 'uAttract', P(n, 'cekim'));
  u3(pg, 'uAttractPos', P(n, 'cx'), P(n, 'cy'), 0);
  u1(pg, 'uFloor', sel(n, 'zemin'));
  u1(pg, 'uFloorY', P(n, 'zeminy'));
  u1(pg, 'uBounce', P(n, 'sekme'));
  gl.bindVertexArray(QUAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  s.head = (s.head + spawn) % total;
  s.time += dt;
  s.cur = 1 - s.cur;
}

const PAL = new Float32Array(15);
const is =
  (k: string, ...v: number[]) =>
  (p: Params) =>
    v.includes(Number(p[k]));

export const particles: NodeDef = {
  key: 'parcacik',
  cat: 'pt',
  ab: 'Pc',
  isNew: true,
  ins: [I('img'), I('img'), I('img')],
  out: 'img',
  ps: [
    Grp('yayici'),
    S('yayici', 6),
    S('emit', 3),
    N('oran', 0, 20000, 1500, 10, is('emit', 0)),
    N('patlama', 10, 60000, 4000, 10, is('emit', 1, 2)),
    N('aralik', 0.1, 10, 1.6, 0.05, is('emit', 1)),
    N('ex', -2, 2, 0),
    N('ey', -2, 2, 0),
    N('ez', -2, 2, 0),
    N('eboy', 0, 3, 0.15),
    N('esik', 0, 1, 0.15, 0.01, is('yayici', 5)),
    Grp('hareket'),
    S('yon', 4),
    N('yaci', -180, 180, 90, 1, is('yon', 1)),
    N('yegim', -90, 90, 0, 1, is('yon', 1)),
    N('yayilim', 0, 180, 25, 1, is('yon', 1)),
    N('hiz', 0, 5, 0.45),
    N('hizrast', 0, 1, 0.6),
    Grp('parcacik'),
    N('omur', 0.1, 15, 3),
    N('omurrast', 0, 1, 0.4),
    S('sekil', 8, 1),
    N('boyut', 0.1, 30, 3, 0.05),
    N('boyutrast', 0, 1, 0.6),
    S('boyutomur', 5, 1),
    N('opak', 0, 1, 0.8),
    S('opakomur', 4, 2),
    S('renkmod', 6, 4),
    C('renk1', '#ffd39a', is('renkmod', 0, 1, 2)),
    C('renk2', '#ff4f8b', is('renkmod', 1, 2)),
    S('palet', 5, 0, is('renkmod', 3, 4)),
    S('karisim', 2),
    N('hb', 0, 1, 0),
    Grp('fizik'),
    N('yercek', -3, 3, 0),
    N('ruzx', -2, 2, 0),
    N('ruzy', -2, 2, 0),
    N('surt', 0, 5, 0.4),
    N('turb', 0, 5, 0.9),
    N('turbolc', 0.1, 8, 1.4),
    N('turbhiz', 0, 3, 0.3),
    N('girdap', -5, 5, 0),
    N('cekim', -5, 5, 0),
    N('cx', -2, 2, 0, 0.01, (p) => Number(p.cekim) !== 0),
    N('cy', -2, 2, 0, 0.01, (p) => Number(p.cekim) !== 0),
    B('zemin'),
    N('zeminy', -2, 1, -0.9, 0.01, is('zemin', 1)),
    N('sekme', 0, 1, 0.5, 0.01, is('zemin', 1)),
    Grp('sekilcek'),
    N('hedef', 0, 10, 0, 0.01),
    N('hboy', 0.1, 3, 1, 0.01, (p) => Number(p.hedef) > 0),
    N('hesik', 0, 1, 0.2, 0.01, (p) => Number(p.hedef) > 0),
    N('hgirdap', -3, 3, 0, 0.01, (p) => Number(p.hedef) > 0),
    Grp('sim', true),
    S('sayi', 4, COARSE ? 1 : 2),
    N('onisit', 0, 4, 1, 0.1),
    N('tohum', 0, 100, 0, 1),
    A('sifirla'),
    ...cameraParams(2.5),
  ],
  run(n, rt) {
    const st = ps(rt);
    const size = SIM_SIZES[sel(n, 'sayi')] ?? 128;
    const img = sel(n, 'yayici') === 5 ? inTex(n, 0) : null;
    const target = inTex(n, 2);
    if (STATE.time < st.lastTime - 1e-6) st.reset = true; // zaman başa sarıldı
    st.lastTime = STATE.time;
    if (!st.sim || st.sim.size !== size || st.reset) {
      freeSim(st.sim);
      st.sim = null;
      st.reset = false;
      const sim = newSim(size, n);
      st.sim = sim;
      const pre = Math.min(Math.round(P(n, 'onisit') * 30), MAX_PRERUN_STEPS);
      for (let i = 0; i < pre; i++) step(sim, n, 1 / 30, img, target);
    }
    const sim = st.sim;
    if (STATE.playing && STATE.dt > 0) step(sim, n, STATE.dt, img, target);

    const tg = tgt(rt, 'o');
    const pg = renderProg();
    gl.useProgram(pg.p);
    const cur = sim.buf[sim.cur] as Buffers;
    cur.tex.forEach((tx, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tx);
    });
    ui(pg, 'uA', 0);
    ui(pg, 'uB', 1);
    ui(pg, 'uC', 2);
    ui(pg, 'uS', sim.size);
    u1(pg, 'uSize', P(n, 'boyut') * 0.002);
    u1(pg, 'uSizeRand', P(n, 'boyutrast'));
    u1(pg, 'uOpacity', P(n, 'opak'));
    ui(pg, 'uSizeLife', sel(n, 'boyutomur'));
    ui(pg, 'uOpLife', sel(n, 'opakomur'));
    ui(pg, 'uColMode', sel(n, 'renkmod'));
    u3v(pg, 'uC1', rgb(n.p.renk1));
    u3v(pg, 'uC2', rgb(n.p.renk2));
    const pl = pg.loc('uPal');
    if (pl) gl.uniform3fv(pl, paletteInto(PAL, sel(n, 'palet')));
    setCamera(pg, n, tg, P(n, 'hb') * 0.08);
    drawSprites(pg, tg, sim.size * sim.size, sel(n, 'sekil'), sel(n, 'karisim') === 0, inTex(n, 1));
    rt.out = tg.tex;
  },
  act(_n, rt) {
    ps(rt).reset = true;
    bus.toast(t('toast.sim_reset'));
  },
  dispose(rt) {
    const st = ps(rt);
    freeSim(st.sim);
    st.sim = null;
  },
};
