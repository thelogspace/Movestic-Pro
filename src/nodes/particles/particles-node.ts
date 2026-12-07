import type { Geo, GraphNode, NodeDef, Params, Runtime, Target } from '../../core/types';
import { gl, caps, QUAD, EMPTY } from '../../core/gl/context';
import { progCustom, u1, u3, u3v, ui, type Program } from '../../core/gl/program';
import { VSQ } from '../../core/gl/glsl-common';
import { blend, killTarget, makeTarget, makeTargetEx, setSampling } from '../../core/gl/target';
import { DEG, rgb } from '../../core/math';
import { COARSE } from '../../core/dom';
import { paletteInto } from '../../core/palettes';
import { IDX, RT, S as STATE } from '../../core/state';
import { ui as bus } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, B, C, Grp, I, K, N, S, curveVals } from '../../graph/params';
import { P, inTex, sel, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { cameraParams, drawSprites, setCamera, viewToWorld } from '../../shared/sprites/sprite-draw';
import { commit } from '../../graph/history';
import { PRESETS, presetParams } from './presets';
import { MODEL_N, uploadModel } from './model-emit';
import {
  FLOCK_H,
  FLOCK_SPLAT_FS,
  FLOCK_SPLAT_VS,
  FLOCK_W,
  RENDER_FS,
  RENDER_VS,
  SHADOW_FS,
  SHADOW_VS,
  SUB_FS,
  TRAIL_REC_FS,
  TRAIL_VS,
  UPDATE_FS,
} from './particle-shaders';

/** Durum dokusu kenarı: 64² = 4K … 512² = 262K parçacık. */
export const SIM_SIZES = [64, 128, 256, 512] as const;
/** Ana parçacık başına alt parçacık yuvası: kenar (1, 2, 4, 8, 12) → 1, 4, 16, 64, 144. */
export const SUB_EDGES = [1, 2, 4, 8, 12] as const;
const MAX_PRERUN_STEPS = 60;
/** Seçicideki şekil sırası → çizim şekli (8 Nokta Bulutu çizgisine ayrılmış). */
export const SHAPES = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11] as const;
const shapeOf = (n: GraphNode): number => SHAPES[sel(n, 'sekil')] ?? 1;
/** Ömür eğrilerinin varsayılanları (8 nokta). */
const SIZE_CURVE = '0.3,0.85,1,1,0.9,0.7,0.4,0';
const OP_CURVE = '0,1,1,1,0.85,0.6,0.3,0';

/** Alt doku kenarı: ana kenar × alt kenar, cihaz sınırına kırpılır. Saf fonksiyon. */
export function subEdge(size: number, want: number, max: number): number {
  return Math.max(1, Math.min(want, Math.floor(max / size)));
}

interface Buffers {
  tex: WebGLTexture[];
  fb: WebGLFramebuffer;
}
interface Sub {
  k: number;
  size: number;
  buf: [Buffers, Buffers];
  cur: number;
}
interface Trail {
  tex: WebGLTexture;
  fb: WebGLFramebuffer;
  layers: number;
  head: number;
  filled: number;
  tick: number;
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
  sub: Sub | null;
  trail: Trail | null;
}
interface PState {
  sim: Sim | null;
  lastTime: number;
  reset: boolean;
  /** 3B model yayıcı dokusu (bağlı Geometri'nin yüzey örnekleri) */
  model: WebGLTexture | null;
  /** parçacık gölgesi haritası */
  shadow: Target | null;
  /** sürü ızgarası (yarım kayan nokta gerekir) */
  flock: Target | null;
}
const ps = (rt: Runtime) =>
  local<PState>(rt, () => ({ sim: null, lastTime: 0, reset: false, model: null, shadow: null, flock: null }));
/** Gölge haritası kenarı ve ışık kutusunun yarı genişliği (dünya birimi). */
const SHADOW_SIZE = COARSE ? 128 : 256;
const SHADOW_EXT = 3;

/** 4. girişe bağlı Geometri (yoksa null). */
function inGeo(n: GraphNode): Geo | null {
  const w = IDX.inWire.get(n.id + '|3');
  return (w && RT.get(w.a)?.geo) || null;
}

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

function freeBuffers(b: Buffers): void {
  b.tex.forEach((x) => gl.deleteTexture(x));
  gl.deleteFramebuffer(b.fb);
}

function freeSub(s: Sim): void {
  if (s.sub) s.sub.buf.forEach(freeBuffers);
  s.sub = null;
}

function freeTrail(s: Sim): void {
  if (s.trail) {
    gl.deleteTexture(s.trail.tex);
    gl.deleteFramebuffer(s.trail.fb);
  }
  s.trail = null;
}

function freeSim(s: Sim | null): void {
  if (!s) return;
  s.buf.forEach(freeBuffers);
  freeSub(s);
  freeTrail(s);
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
    sub: null,
    trail: null,
  };
}

function makeTrail(size: number, layers: number): Trail {
  const internal = caps.stateInternal;
  const tex = gl.createTexture();
  const fb = gl.createFramebuffer();
  if (internal === null || !tex || !fb) throw new Error(t('err.no_float'));
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, internal, size, size, layers, 0, gl.RGBA, caps.stateType, null);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  return { tex, fb, layers, head: layers - 1, filled: 0, tick: 0 };
}

/** Alt doku kenarı üst sınırı (cihaz; mobilde düşük). */
let maxSub = 0;

/** İz ve alt yayıcı ayarlarına göre ek tamponları kurar / bırakır. */
function syncExtras(s: Sim, n: GraphNode): void {
  const layers = sel(n, 'iz') ? Math.round(P(n, 'izuzun')) - 1 : 0;
  if (!layers || (s.trail && s.trail.layers !== layers)) freeTrail(s);
  if (layers > 0 && !s.trail) s.trail = makeTrail(s.size, layers);
  const mode = sel(n, 'altmod');
  maxSub ||= Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, COARSE ? 512 : 1024);
  const k = mode ? subEdge(s.size, SUB_EDGES[sel(n, 'altadet')] ?? 4, maxSub) : 0;
  if (!k || (s.sub && s.sub.k !== k)) freeSub(s);
  if (k && !s.sub) s.sub = { k, size: s.size * k, buf: [makeBuffers(s.size * k), makeBuffers(s.size * k)], cur: 0 };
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
const subProg = (): Program =>
  progCustom(
    '_psub',
    () => VSQ,
    () => SUB_FS,
  );
const recProg = (): Program =>
  progCustom(
    '_ptrec',
    () => VSQ,
    () => TRAIL_REC_FS,
  );
const renderProg = (): Program =>
  progCustom(
    '_prender',
    () => RENDER_VS,
    () => RENDER_FS,
  );
const splatProg = (): Program =>
  progCustom(
    '_pflock',
    () => FLOCK_SPLAT_VS,
    () => FLOCK_SPLAT_FS,
  );
let EMPTY_VAO: WebGLVertexArrayObject | null = null;

/** Sürü ızgarası: canlı parçacıkların hızları hücrelere toplanır (her adımdan önce). */
function splatFlock(st: PState, s: Sim): Target | null {
  if (!caps.half) return null;
  const fg = (st.flock ??= makeTargetEx(FLOCK_W, FLOCK_H, gl.RGBA16F, gl.HALF_FLOAT, gl.NEAREST));
  const pg = splatProg();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fg.fb);
  gl.viewport(0, 0, FLOCK_W, FLOCK_H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(pg.p);
  const cur = s.buf[s.cur] as Buffers;
  bindTex(0, cur.tex[0]);
  bindTex(1, cur.tex[1]);
  ui(pg, 'uA', 0);
  ui(pg, 'uB', 1);
  ui(pg, 'uS', s.size);
  blend('add');
  gl.bindVertexArray((EMPTY_VAO ??= gl.createVertexArray()));
  gl.drawArrays(gl.POINTS, 0, s.size * s.size);
  gl.bindVertexArray(null);
  blend('off');
  return fg;
}

const shadowProg = (): Program =>
  progCustom(
    '_pshadow',
    () => SHADOW_VS,
    () => SHADOW_FS,
  );
const trailProg = (): Program =>
  progCustom(
    '_ptrail',
    () => TRAIL_VS,
    () => RENDER_FS,
  );

function bindTex(unit: number, tex: WebGLTexture | null | undefined, target: number = gl.TEXTURE_2D): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(target, tex ?? null);
}

/** Ana ve alt parçacıkların ortak kuvvet uniform'ları. */
function setPhysics(pg: Program, n: GraphNode, dt: number, time: number): void {
  u1(pg, 'uDt', dt);
  u1(pg, 'uTime', time);
  u3v(pg, 'uEmPos', emitterPos(n));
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
  const sph = P(n, 'kure');
  u1(pg, 'uSph', sph);
  u1(pg, 'uSphR', P(n, 'kureyar'));
  u3(pg, 'uSphPos', P(n, 'kurex'), P(n, 'kurey'), 0);
  const w = sel(n, 'duvar') ? P(n, 'duvarboy') : 0;
  u3(pg, 'uWallB', w * (STATE.W / STATE.H), w, w);
  u1(pg, 'uBuoy', P(n, 'kaldirma'));
  u1(pg, 'uFlow', P(n, 'akis'));
  u1(pg, 'uFlowV', P(n, 'akishiz'));
}

function seed(pg: Program, v: number): void {
  const l = pg.loc('uSeed');
  if (l) gl.uniform1ui(l, v >>> 0);
}

/** Bir simülasyon adımı: doğum sayısını hesaplar, güncelleme geçişini çalıştırır, tamponları değiştirir. */
function step(
  st: PState,
  s: Sim,
  n: GraphNode,
  dt: number,
  img: WebGLTexture | null,
  target: WebGLTexture | null,
  model: WebGLTexture | null,
): void {
  const total = s.size * s.size;
  const fg = P(n, 'suru') > 0 ? splatFlock(st, s) : null;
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
  src.tex.forEach((tx, i) => bindTex(i, tx));
  ui(pg, 'uA', 0);
  ui(pg, 'uB', 1);
  ui(pg, 'uC', 2);
  bindTex(3, img ?? EMPTY);
  ui(pg, 'uImg', 3);
  u1(pg, 'uHasImg', img ? 1 : 0);
  bindTex(4, target ?? EMPTY);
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
  seed(pg, s.frame++ * 7919 + Math.round(P(n, 'tohum') * 1013));
  setPhysics(pg, n, dt, s.time);
  u1(pg, 'uImgTh', P(n, 'esik'));
  u1(pg, 'uAspect', STATE.W / STATE.H);
  const em = sel(n, 'yayici');
  ui(pg, 'uEmType', (em === 5 && !img) || (em === 9 && !model) ? 1 : em);
  bindTex(5, model ?? EMPTY);
  ui(pg, 'uModel', 5);
  ui(pg, 'uModelN', model ? MODEL_N : 0);
  u1(pg, 'uModelK', P(n, 'modelboy'));
  u1(pg, 'uFlock', P(n, 'suru'));
  u1(pg, 'uFlockR', P(n, 'suruyar'));
  u1(pg, 'uFlockSep', P(n, 'surudag'));
  bindTex(6, fg?.tex ?? EMPTY);
  ui(pg, 'uFG', 6);
  u1(pg, 'uHasFG', fg ? 1 : 0);
  u1(pg, 'uCrowd', Math.max(3, (total / 13824) * 40));
  ui(pg, 'uDirType', sel(n, 'yon'));
  ui(pg, 'uGrid', Math.round(P(n, 'izgara')));
  ui(pg, 'uGridZ', Math.round(P(n, 'izgaraz')));
  const cur = emitterPos(n);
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
  gl.bindVertexArray(QUAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  s.head = (s.head + spawn) % total;
  s.time += dt;
  s.cur = 1 - s.cur;
  if (s.sub) subStep(s, s.sub, n, dt);
  if (s.trail && s.trail.tick++ % Math.max(1, Math.round(P(n, 'izaralik'))) === 0) recordTrail(s, s.trail);
}

/** Alt parçacıklar: ana durumun yeni ve önceki hâline bakarak doğar, aynı kuvvetlerle hareket eder. */
function subStep(s: Sim, sub: Sub, n: GraphNode, dt: number): void {
  const src = sub.buf[sub.cur] as Buffers;
  const dst = sub.buf[1 - sub.cur] as Buffers;
  const par = s.buf[s.cur] as Buffers;
  const prv = s.buf[1 - s.cur] as Buffers;
  const pg = subProg();
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
  gl.viewport(0, 0, sub.size, sub.size);
  gl.useProgram(pg.p);
  src.tex.forEach((tx, i) => bindTex(i, tx));
  par.tex.forEach((tx, i) => bindTex(3 + i, tx));
  bindTex(6, prv.tex[0]);
  bindTex(7, prv.tex[1]);
  ['uA', 'uB', 'uC', 'uPA', 'uPB', 'uPC', 'uQA', 'uQB'].forEach((k, i) => ui(pg, k, i));
  ui(pg, 'uK', sub.k);
  ui(pg, 'uMode', sel(n, 'altmod'));
  seed(pg, s.frame * 2654435761 + 97);
  setPhysics(pg, n, dt, s.time);
  u1(pg, 'uRate', P(n, 'altoran'));
  u1(pg, 'uSubSpeed', P(n, 'althiz'));
  u1(pg, 'uInherit', P(n, 'altmiras'));
  u1(pg, 'uSubLife', P(n, 'altomur'));
  u1(pg, 'uColSeed', sel(n, 'altrenkmod') === 0 ? 1 : 0);
  gl.bindVertexArray(QUAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  sub.cur = 1 - sub.cur;
}

/** Şimdiki konumları iz halka tamponunun sıradaki katmanına yazar. */
function recordTrail(s: Sim, tr: Trail): void {
  tr.head = (tr.head + 1) % tr.layers;
  const pg = recProg();
  gl.bindFramebuffer(gl.FRAMEBUFFER, tr.fb);
  gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tr.tex, 0, tr.head);
  gl.viewport(0, 0, s.size, s.size);
  gl.useProgram(pg.p);
  const cur = s.buf[s.cur] as Buffers;
  bindTex(0, cur.tex[0]);
  bindTex(1, cur.tex[1]);
  ui(pg, 'uA', 0);
  ui(pg, 'uB', 1);
  u1(pg, 'uSimTime', s.time);
  gl.bindVertexArray(QUAD);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  tr.filled = Math.min(tr.filled + 1, tr.layers);
}

const PAL = new Float32Array(15);
const SZC = new Float32Array(8);
const OPC = new Float32Array(8);
const is =
  (k: string, ...v: number[]) =>
  (p: Params) =>
    v.includes(Number(p[k]));
const on = (k: string) => (p: Params) => Number(p[k]) > 0;

/** getParticle için görünüm uniform'ları (ana ya da alt durum). */
function setLook(pg: Program, n: GraphNode, buf: Buffers, size: number, sizeMul: number, solid: string | null): void {
  buf.tex.forEach((tx, i) => bindTex(i, tx));
  ui(pg, 'uA', 0);
  ui(pg, 'uB', 1);
  ui(pg, 'uC', 2);
  ui(pg, 'uS', size);
  u1(pg, 'uSize', P(n, 'boyut') * 0.002 * sizeMul);
  u1(pg, 'uSizeRand', P(n, 'boyutrast'));
  u1(pg, 'uOpacity', P(n, 'opak'));
  u1(pg, 'uSpin', P(n, 'donme') * DEG);
  u1(pg, 'uSpinRand', P(n, 'donmerast'));
  ui(pg, 'uSizeLife', sel(n, 'boyutomur'));
  ui(pg, 'uOpLife', sel(n, 'opakomur'));
  ui(pg, 'uColMode', solid ? 0 : sel(n, 'renkmod'));
  u3v(pg, 'uC1', rgb(solid ?? n.p.renk1));
  u3v(pg, 'uC2', rgb(n.p.renk2));
  u3v(pg, 'uC3', rgb(n.p.renk3 ?? '#3a1cff'));
  u1(pg, 'uCMid', P(n, 'renkorta'));
  SZC.set(curveVals(n.p.boyutegri, SIZE_CURVE));
  OPC.set(curveVals(n.p.opakegri, OP_CURVE));
  const sc = pg.loc('uSzC');
  if (sc) gl.uniform1fv(sc, SZC);
  const oc = pg.loc('uOpC');
  if (oc) gl.uniform1fv(oc, OPC);
  const pl = pg.loc('uPal');
  if (pl) gl.uniform3fv(pl, paletteInto(PAL, sel(n, 'palet')));
}

/** Işık yönü (kamera uzayında: x sağ, y yukarı, z kameraya doğru). */
function lightDir(n: GraphNode): [number, number, number] {
  const a = P(n, 'isikaci') * DEG;
  const e = P(n, 'isikyuk') * DEG;
  return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
}

/** Işık uzayı eksenleri (dünya): Z ışığa doğru, X/Y gölge haritasının düzlemi. setCamera'dan sonra. */
function setLightBasis(pg: Program, n: GraphNode): void {
  const [lx, ly, lz] = lightDir(n);
  const z = viewToWorld(lx, ly, lz);
  const ref: [number, number, number] = Math.abs(z[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const x = [ref[1] * z[2] - ref[2] * z[1], ref[2] * z[0] - ref[0] * z[2], ref[0] * z[1] - ref[1] * z[0]];
  const xl = Math.hypot(x[0] ?? 0, x[1] ?? 0, x[2] ?? 0) || 1;
  const X: [number, number, number] = [(x[0] ?? 0) / xl, (x[1] ?? 0) / xl, (x[2] ?? 0) / xl];
  u3v(pg, 'uLZ', z);
  u3v(pg, 'uLX', X);
  u3(pg, 'uLY', z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]);
  u1(pg, 'uLExt', SHADOW_EXT);
}

/** Gölge haritası: ana parçacıklar ışığın düzlemine 4 derinlik katmanıyla toplanır. */
function renderShadow(st: PState, s: Sim, n: GraphNode, tg: Target): Target {
  const sh = (st.shadow ??= makeTarget(SHADOW_SIZE, SHADOW_SIZE));
  const pg = shadowProg();
  gl.useProgram(pg.p);
  setLook(pg, n, s.buf[s.cur] as Buffers, s.size, 1, null);
  setCamera(pg, n, tg, 0);
  setLightBasis(pg, n);
  u1(pg, 'uLTex', SHADOW_SIZE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sh.fb);
  gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  blend('add');
  drawSprites(pg, sh, s.size * s.size, 0, true, null, false);
  blend('off');
  return sh;
}

/** Görünürlük ve ışık uniform'ları (yakın / uzak solma, sis, gölgeleme, parçacık gölgesi). */
function setVisibility(pg: Program, n: GraphNode, shadow: Target | null = null): void {
  u1(pg, 'uNearF', P(n, 'yakin'));
  u1(pg, 'uFarF', P(n, 'uzak'));
  u1(pg, 'uFog', P(n, 'sis'));
  u3v(pg, 'uFogC', rgb(n.p.sisrenk ?? '#0b0a10'));
  u1(pg, 'uShade', P(n, 'golgele'));
  u3v(pg, 'uLightV', lightDir(n));
  u1(pg, 'uPSh', shadow ? P(n, 'pgolge') : 0);
  if (shadow) {
    setLightBasis(pg, n);
    u1(pg, 'uPShK', P(n, 'pgolgeyog') * 0.6);
    bindTex(6, shadow.tex);
    ui(pg, 'uShMap', 6);
  } else ui(pg, 'uShMap', 6);
}

/** Katmanlar: izler → alt parçacıklar → ana parçacıklar (ilk çizim hedefi temizler). */
function render(st: PState, s: Sim, n: GraphNode, tg: Target, sprite: WebGLTexture | null): void {
  const additive = sel(n, 'karisim') === 0;
  const shadow = P(n, 'pgolge') > 0 ? renderShadow(st, s, n, tg) : null;
  const mb = P(n, 'hb') * 0.08;
  const cur = s.buf[s.cur] as Buffers;
  let clear = true;
  const tr = s.trail;
  if (tr && tr.filled > 0) {
    const pg = trailProg();
    gl.useProgram(pg.p);
    setLook(pg, n, cur, s.size, 1, null);
    setCamera(pg, n, tg, 0);
    setVisibility(pg, n);
    bindTex(5, tr.tex, gl.TEXTURE_2D_ARRAY);
    ui(pg, 'uH', 5);
    ui(pg, 'uSeg', tr.layers);
    ui(pg, 'uHead', tr.head);
    ui(pg, 'uFilled', tr.filled);
    ui(pg, 'uLayers', tr.layers);
    u1(pg, 'uSimTime', s.time);
    u1(pg, 'uTrailW', P(n, 'izkal'));
    u1(pg, 'uFade', P(n, 'izsol'));
    u1(pg, 'uTaper', P(n, 'izsiv'));
    drawSprites(pg, tg, s.size * s.size * tr.layers, 8, additive, null, clear);
    bindTex(5, null, gl.TEXTURE_2D_ARRAY);
    clear = false;
  }
  const pg = renderProg();
  gl.useProgram(pg.p);
  const sub = s.sub;
  if (sub) {
    setLook(
      pg,
      n,
      sub.buf[sub.cur] as Buffers,
      sub.size,
      P(n, 'altboyut'),
      sel(n, 'altrenkmod') === 2 ? String(n.p.altrenk ?? '#ffffff') : null,
    );
    setCamera(pg, n, tg, mb);
    setVisibility(pg, n, shadow);
    drawSprites(pg, tg, sub.size * sub.size, shapeOf(n), additive, sprite, clear);
    clear = false;
  }
  setLook(pg, n, cur, s.size, 1, null);
  setCamera(pg, n, tg, mb);
  setVisibility(pg, n, shadow);
  drawSprites(pg, tg, s.size * s.size, shapeOf(n), additive, sprite, clear);
  bindTex(6, null);
}

export const particles: NodeDef = {
  key: 'parcacik',
  cat: 'pt',
  ab: 'Pc',
  isNew: true,
  ins: [I('img'), I('img'), I('img'), I('geo')],
  out: 'img',
  ps: [
    S('hazir', PRESETS.length + 1),
    Grp('yayici'),
    S('yayici', 10),
    S('emit', 3),
    N('oran', 0, 20000, 1500, 10, is('emit', 0)),
    N('patlama', 10, 60000, 4000, 10, is('emit', 1, 2)),
    N('aralik', 0.1, 10, 1.6, 0.05, is('emit', 1)),
    N('ex', -2, 2, 0),
    N('ey', -2, 2, 0),
    N('ez', -2, 2, 0),
    N('eboy', 0, 3, 0.15),
    N('esik', 0, 1, 0.15, 0.01, is('yayici', 5)),
    N('izgara', 2, 40, 8, 1, is('yayici', 6)),
    N('izgaraz', 1, 20, 1, 1, is('yayici', 6)),
    N('modelboy', 0.1, 4, 1, 0.01, is('yayici', 9)),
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
    S('sekil', SHAPES.length, 1),
    N('boyut', 0.1, 30, 3, 0.05),
    N('boyutrast', 0, 1, 0.6),
    S('boyutomur', 6, 1),
    K('boyutegri', SIZE_CURVE, is('boyutomur', 5)),
    N('opak', 0, 1, 0.8),
    S('opakomur', 5, 2),
    K('opakegri', OP_CURVE, is('opakomur', 4)),
    N('donme', -720, 720, 0, 1),
    N('donmerast', 0, 1, 0),
    S('renkmod', 7, 4),
    C('renk1', '#ffd39a', is('renkmod', 0, 1, 2, 6)),
    C('renk2', '#ff4f8b', is('renkmod', 1, 2, 6)),
    C('renk3', '#3a1cff', is('renkmod', 6)),
    N('renkorta', 0.05, 0.95, 0.4, 0.01, is('renkmod', 6)),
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
    N('kure', -5, 5, 0),
    N('kurex', -2, 2, 0, 0.01, (p) => Number(p.kure) !== 0),
    N('kurey', -2, 2, 0, 0.01, (p) => Number(p.kure) !== 0),
    N('kureyar', 0.05, 3, 0.6, 0.01, (p) => Number(p.kure) !== 0),
    B('zemin'),
    N('zeminy', -2, 1, -0.9, 0.01, is('zemin', 1)),
    B('duvar'),
    N('duvarboy', 0.2, 3, 1.2, 0.01, is('duvar', 1)),
    N('sekme', 0, 1, 0.5, 0.01, (p) => Number(p.zemin) > 0 || Number(p.duvar) > 0),
    N('kaldirma', -3, 3, 0),
    N('akis', 0, 5, 0),
    N('akishiz', 0, 3, 0.8, 0.01, on('akis')),
    Grp('suru', true),
    N('suru', 0, 5, 0),
    N('suruyar', 0.05, 1, 0.3, 0.01, on('suru')),
    N('surudag', 0, 3, 1, 0.01, on('suru')),
    Grp('sekilcek'),
    N('hedef', 0, 10, 0, 0.01),
    N('hboy', 0.1, 3, 1, 0.01, (p) => Number(p.hedef) > 0),
    N('hesik', 0, 1, 0.2, 0.01, (p) => Number(p.hedef) > 0),
    N('hgirdap', -3, 3, 0, 0.01, (p) => Number(p.hedef) > 0),
    Grp('gorunurluk', true),
    N('yakin', 0, 3, 0),
    N('uzak', 0, 20, 0, 0.1),
    N('sis', 0, 2, 0),
    C('sisrenk', '#0b0a10', on('sis')),
    N('golgele', 0, 1, 0),
    N('pgolge', 0, 1, 0),
    N('pgolgeyog', 0.1, 5, 1, 0.01, on('pgolge')),
    N('isikaci', -180, 180, 40, 1, (p) => Number(p.golgele) > 0 || Number(p.pgolge) > 0),
    N('isikyuk', -80, 80, 35, 1, (p) => Number(p.golgele) > 0 || Number(p.pgolge) > 0),
    Grp('iz'),
    B('iz'),
    N('izuzun', 3, COARSE ? 16 : 32, 12, 1, on('iz')),
    N('izaralik', 1, 6, 1, 1, on('iz')),
    N('izkal', 0.1, 3, 0.7, 0.05, on('iz')),
    N('izsol', 0, 1, 1, 0.01, on('iz')),
    N('izsiv', 0, 1, 0.8, 0.01, on('iz')),
    Grp('alt'),
    S('altmod', 4),
    S('altadet', SUB_EDGES.length, 2, on('altmod')),
    N('altoran', 0, 60, 12, 0.5, is('altmod', 1)),
    N('althiz', 0, 5, 0.6, 0.01, on('altmod')),
    N('altmiras', 0, 1, 0.25, 0.01, on('altmod')),
    N('altomur', 0.1, 8, 1.2, 0.05, on('altmod')),
    N('altboyut', 0.05, 3, 0.5, 0.01, on('altmod')),
    S('altrenkmod', 3, 0, on('altmod')),
    C('altrenk', '#ffffff', (p) => Number(p.altmod) > 0 && Number(p.altrenkmod) === 2),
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
    const geo = sel(n, 'yayici') === 9 ? inGeo(n) : null;
    if (geo) st.model = uploadModel(st.model, geo);
    const model = geo ? st.model : null;
    if (STATE.time < st.lastTime - 1e-6) st.reset = true; // zaman başa sarıldı
    st.lastTime = STATE.time;
    if (!st.sim || st.sim.size !== size || st.reset) {
      freeSim(st.sim);
      st.sim = null;
      st.reset = false;
      const sim = newSim(size, n);
      st.sim = sim;
      syncExtras(sim, n);
      const pre = Math.min(Math.round(P(n, 'onisit') * 30), MAX_PRERUN_STEPS);
      for (let i = 0; i < pre; i++) step(st, sim, n, 1 / 30, img, target, model);
    }
    const sim = st.sim;
    syncExtras(sim, n);
    if (STATE.playing && STATE.dt > 0) step(st, sim, n, STATE.dt, img, target, model);
    const tg = tgt(rt, 'o');
    render(st, sim, n, tg, inTex(n, 1));
    rt.out = tg.tex;
  },
  act(_n, rt) {
    ps(rt).reset = true;
    bus.toast(t('toast.sim_reset'));
  },
  onParam(n, rt, k) {
    if (k !== 'hazir') return;
    const next = presetParams(particles.ps, n.p, sel(n, 'hazir'));
    if (!next) return;
    n.p = next;
    ps(rt).reset = true;
    commit();
    bus.renderPanel();
  },
  dispose(rt) {
    const st = ps(rt);
    freeSim(st.sim);
    st.sim = null;
    if (st.model) gl.deleteTexture(st.model);
    st.model = null;
    if (st.shadow) killTarget(st.shadow);
    st.shadow = null;
    if (st.flock) killTarget(st.flock);
    st.flock = null;
  },
};
