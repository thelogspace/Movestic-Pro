import type { NodeDef, Runtime } from '../../core/types';
import { S as STATE, invalidate } from '../../core/state';
import { COARSE } from '../../core/dom';
import { t } from '../../core/i18n';
import { gl } from '../../core/gl/context';
import { clearTarget, uploadImage } from '../../core/gl/target';
import {
  BUF,
  TEX,
  canvasFormat,
  deviceEpoch,
  deviceNow,
  getDevice,
  webgpuAvailable,
  type WBindGroup,
  type WBuffer,
  type WDevice,
  type WPipeline,
  type WTexture,
} from '../../core/gpu/webgpu';
import { A, C, N, S } from '../../graph/params';
import { P, sel, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { rgb } from '../../core/math';

/**
 * Milyon Parçacık (WebGPU): parçacıklar WebGPU compute gölgelendiricisinde hesaplanır (256 bin – 4 milyon),
 * kendi WebGPU tuvalinde toplamalı çizilir ve her karede WebGL zincirine doku olarak geçer; çıkışı her efekte
 * bağlanır. WebGPU olmayan tarayıcıda modül ne yapılacağını söyler. Gölgelendiriciler (WGSL) kendi kodumuz.
 */
const COUNTS = [262144, 524288, 1048576, 2097152, 4194304];
const UNI_BYTES = 96;

const WGSL_COMMON = /* wgsl */ `
struct Part { p: vec4f, v: vec4f };
struct U { a: vec4f, b: vec4f, c: vec4f, c1: vec4f, c2: vec4f, d: vec4f };
@group(0) @binding(1) var<uniform> u: U;
`;

const WGSL_SIM = /* wgsl */ `${WGSL_COMMON}
@group(0) @binding(0) var<storage, read_write> ps: array<Part>;

fn hash(x: u32) -> u32 {
  let v = x * 747796405u + 2891336453u;
  let w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}
fn rnd(s: ptr<function, u32>) -> f32 { *s = hash(*s); return f32(*s) / 4294967295.0; }

// akan girdap alanı: sinüslerden kurulmuş vektör potansiyelin rotasyoneli (ıraksamasız, ucuz)
fn curl1(p: vec3f, t: f32) -> vec3f {
  return vec3f(
    -1.2 * sin(p.y * 1.2) - 1.1 * cos(p.z * 1.1 + t),
    -1.7 * sin(p.z * 1.7) - 1.5 * cos(p.x * 1.5 + t),
    -1.9 * sin(p.x * 1.9) - 1.3 * cos(p.y * 1.3 + t));
}
fn curl(p: vec3f, t: f32) -> vec3f { return curl1(p, t) + 0.5 * curl1(p * 2.13 + vec3f(3.1, 1.7, 5.3), t * 1.31); }

fn spawn(i: u32, mode: i32) -> Part {
  var s = hash(i * 9781u + 17u);
  var o: Part;
  if (mode == 1) {
    let r = pow(rnd(&s), 0.6) * 2.2;
    let arm = floor(rnd(&s) * 3.0);
    let a = arm * 2.0944 + r * 2.2 + (rnd(&s) - 0.5) * 0.7;
    o.p = vec4f(cos(a) * r, (rnd(&s) - 0.5) * 0.1 * (2.5 - r), sin(a) * r, rnd(&s));
    o.v = vec4f(0.0, 0.0, 0.0, r);
    return o;
  } else {
    let z = rnd(&s) * 2.0 - 1.0;
    let a = rnd(&s) * 6.2831853;
    let r = pow(rnd(&s), 0.3333) * 1.5;
    let q = sqrt(1.0 - z * z);
    o.p = vec4f(vec3f(q * cos(a), z, q * sin(a)) * r, rnd(&s));
  }
  o.v = vec4f(0.0);
  return o;
}

@compute @workgroup_size(256)
fn sim(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  let n = u32(u.c2.w);
  if (i >= n) { return; }
  let mode = i32(u.b.y);
  if (u.c1.w > 0.5) { ps[i] = spawn(i, mode); return; }
  var P = ps[i];
  var p = P.p.xyz;
  var v = P.v.xyz;
  let dt = u.a.x * u.a.z;
  let t = u.a.y;
  let cf = curl(p * u.b.x, t * 0.3) * u.a.w;
  if (mode == 0) {
    v += cf * dt * 1.6 - p * 0.18 * dt;
    v *= exp(-1.1 * dt);
  } else if (mode == 1) {
    // galaksi: her parçacık kendi yarıçapında (v.w) diske paralel döner; iç kısım daha hızlı
    let r = max(length(p.xz), 0.05);
    let w = 0.75 / (r + 0.35);
    let ang = w * dt;
    let ca = cos(ang); let sa = sin(ang);
    var q = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);
    q += vec3f(q.x, 0.0, q.z) / r * (P.v.w - r) * 1.5 * dt;
    q.y -= q.y * 1.5 * dt;
    q += cf * 0.06 * dt;
    v = (q - p) / max(dt, 1e-5);
    ps[i] = Part(vec4f(q, P.p.w), vec4f(v, P.v.w));
    return;
  } else if (mode == 2) {
    let R = 1.25 + 0.35 * sin(t * 2.0) + 0.12 * sin(t * 5.3 + P.p.w * 6.28);
    let l = max(length(p), 1e-4);
    v += p / l * (R - l) * 5.0 * dt + cf * 0.5 * dt;
    v *= exp(-2.2 * dt);
  } else {
    for (var k = 0; k < 3; k++) {
      let fk = f32(k);
      let at = vec3f(sin(t * 0.7 + fk * 2.1), cos(t * 0.5 + fk * 1.3) * 0.6, cos(t * 0.6 + fk * 2.1)) * 1.4;
      let d = at - p;
      v += normalize(d) * 1.3 / (dot(d, d) + 0.12) * dt;
    }
    v += cf * 0.2 * dt;
    v *= exp(-0.5 * dt);
  }
  p += v * dt;
  if (length(p) > 9.0 || p.x != p.x) { ps[i] = spawn(i + u32(t * 997.0), mode); return; }
  ps[i] = Part(vec4f(p, P.p.w), vec4f(v, 0.0));
}
`;

const WGSL_DRAW = /* wgsl */ `${WGSL_COMMON}
@group(0) @binding(0) var<storage, read> ps: array<Part>;

struct VO { @builtin(position) pos: vec4f, @location(0) col: vec3f, @location(1) uv: vec2f };

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
                                 vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let P = ps[ii];
  let ca = cos(u.c.x); let sa = sin(u.c.x);
  var q = vec3f(ca * P.p.x + sa * P.p.z, P.p.y, -sa * P.p.x + ca * P.p.z);
  let ct = cos(0.38); let st = sin(0.38);
  q = vec3f(q.x, ct * q.y - st * q.z, st * q.y + ct * q.z);
  let w = q.z + u.d.y;
  var o: VO;
  if (w < 0.05) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let f = 1.0 / tan(0.42);
  let c = corners[vi];
  o.pos = vec4f(q.x * f / u.c.y + c.x * u.b.z / u.c.z * w, q.y * f + c.y * u.b.z / u.c.w * w, 0.0, w);
  let sp = length(P.v.xyz);
  o.col = mix(u.c1.rgb, u.c2.rgb, clamp(sp * select(0.55, 1.5, i32(u.b.y) == 1), 0.0, 1.0)) * u.b.w * (0.6 + 0.8 * P.p.w);
  o.uv = c;
  return o;
}

@fragment fn fs(i: VO) -> @location(0) vec4f {
  let a = max(0.0, 1.0 - dot(i.uv, i.uv));
  return vec4f(i.col * a * a, 0.0);
}
`;

const WGSL_FULL = /* wgsl */ `
struct FO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vfull(@builtin(vertex_index) vi: u32) -> FO {
  let x = f32((vi << 1u) & 2u); let y = f32(vi & 2u);
  var o: FO;
  o.pos = vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);
  o.uv = vec2f(x, y);
  return o;
}
@fragment fn ffade() -> @location(0) vec4f { return vec4f(0.0); }
@group(0) @binding(0) var acc: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fblit(i: FO) -> @location(0) vec4f {
  let c = textureSample(acc, smp, i.uv).rgb;
  // ton eşleme parlaklık üzerinden: yoğun yerler beyaza değil rengin parlağına gider
  let l = max(c.r, max(c.g, c.b));
  let k = (1.0 - exp(-l * 1.6)) / max(l, 1e-4);
  let m = c * k + vec3f(max(l - 2.5, 0.0) * 0.08);
  let a = clamp(max(m.r, max(m.g, m.b)), 0.0, 1.0);
  return vec4f(min(m, vec3f(a)), a);
}
`;

interface G {
  status: 'init' | 'ready' | 'fail';
  epoch: number;
  dev: WDevice | null;
  canvas: OffscreenCanvas | null;
  ctx: { configure(d: object): void; getCurrentTexture(): WTexture } | null;
  sim: WPipeline | null;
  draw: WPipeline | null;
  fade: WPipeline | null;
  blit: WPipeline | null;
  parts: WBuffer | null;
  uni: WBuffer | null;
  count: number;
  acc: WTexture | null;
  w: number;
  h: number;
  bSim: WBindGroup | null;
  bDraw: WBindGroup | null;
  bBlit: WBindGroup | null;
  reset: boolean;
  lastTime: number;
  ang: number;
  tex: WebGLTexture | null;
}
const st = (rt: Runtime) =>
  local<G>(rt, () => ({
    status: 'init',
    epoch: -1,
    dev: null,
    canvas: null,
    ctx: null,
    sim: null,
    draw: null,
    fade: null,
    blit: null,
    parts: null,
    uni: null,
    count: 0,
    acc: null,
    w: 0,
    h: 0,
    bSim: null,
    bDraw: null,
    bBlit: null,
    reset: true,
    lastTime: 0,
    ang: 0,
    tex: null,
  }));

function freeSized(g: G): void {
  g.parts?.destroy();
  g.acc?.destroy();
  g.parts = null;
  g.acc = null;
  g.bSim = g.bDraw = g.bBlit = null;
  g.count = 0;
  g.w = g.h = 0;
}

async function setup(g: G): Promise<void> {
  const dev = await getDevice();
  if (!dev) {
    g.status = 'fail';
    return;
  }
  g.dev = dev;
  g.epoch = deviceEpoch;
  const fmt = canvasFormat();
  const mod = (code: string) => dev.createShaderModule({ code });
  const simM = mod(WGSL_SIM);
  const drawM = mod(WGSL_DRAW);
  const fullM = mod(WGSL_FULL);
  // gölgelendirici derlenmezse sessizce siyah kalmasın: hatayı göster
  for (const m of [simM, drawM, fullM]) {
    const bad = (await m.getCompilationInfo()).messages.find((x) => x.type === 'error');
    if (bad) {
      console.warn('ilmek WGSL', bad.lineNum, bad.message);
      g.status = 'fail';
      return;
    }
  }
  g.sim = dev.createComputePipeline({ layout: 'auto', compute: { module: simM, entryPoint: 'sim' } });
  const add = { operation: 'add', srcFactor: 'one', dstFactor: 'one' };
  g.draw = dev.createRenderPipeline({
    layout: 'auto',
    vertex: { module: drawM, entryPoint: 'vs' },
    fragment: {
      module: drawM,
      entryPoint: 'fs',
      targets: [{ format: 'rgba16float', blend: { color: add, alpha: add } }],
    },
    primitive: { topology: 'triangle-list' },
  });
  const keep = { operation: 'add', srcFactor: 'zero', dstFactor: 'constant' };
  g.fade = dev.createRenderPipeline({
    layout: 'auto',
    vertex: { module: fullM, entryPoint: 'vfull' },
    fragment: {
      module: fullM,
      entryPoint: 'ffade',
      targets: [{ format: 'rgba16float', blend: { color: keep, alpha: keep } }],
    },
  });
  g.blit = dev.createRenderPipeline({
    layout: 'auto',
    vertex: { module: fullM, entryPoint: 'vfull' },
    fragment: { module: fullM, entryPoint: 'fblit', targets: [{ format: fmt }] },
  });
  g.uni = dev.createBuffer({ size: UNI_BYTES, usage: BUF.UNIFORM | BUF.COPY_DST });
  g.canvas = new OffscreenCanvas(16, 16);
  g.ctx = g.canvas.getContext('webgpu') as unknown as G['ctx'];
  g.ctx?.configure({ device: dev, format: fmt, alphaMode: 'premultiplied' });
  freeSized(g);
  g.reset = true;
  g.status = 'ready';
}

function ensureSized(g: G, dev: WDevice, count: number, w: number, h: number): void {
  if (g.count === count && g.w === w && g.h === h && g.parts && g.acc) return;
  if (g.count !== count || !g.parts) {
    g.parts?.destroy();
    g.parts = dev.createBuffer({ size: count * 32, usage: BUF.STORAGE });
    g.count = count;
    g.reset = true;
  }
  if (g.w !== w || g.h !== h || !g.acc) {
    g.acc?.destroy();
    g.acc = dev.createTexture({
      size: [w, h],
      format: 'rgba16float',
      usage: TEX.RENDER_ATTACHMENT | TEX.TEXTURE_BINDING,
    });
    g.w = w;
    g.h = h;
    if (g.canvas) {
      g.canvas.width = w;
      g.canvas.height = h;
    }
  }
  const uni = g.uni as WBuffer;
  g.bSim = dev.createBindGroup({
    layout: (g.sim as WPipeline).getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: g.parts } },
      { binding: 1, resource: { buffer: uni } },
    ],
  });
  g.bDraw = dev.createBindGroup({
    layout: (g.draw as WPipeline).getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: g.parts } },
      { binding: 1, resource: { buffer: uni } },
    ],
  });
  g.bBlit = dev.createBindGroup({
    layout: (g.blit as WPipeline).getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: g.acc.createView() },
      { binding: 1, resource: dev.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
    ],
  });
}

export const gpuParticles: NodeDef = {
  key: 'gpuparca',
  cat: 'pt',
  ab: 'Mp',
  isNew: true,
  ins: [],
  out: 'img',
  ps: [
    S('sayi', 5, 2),
    S('bicim', 4),
    N('hiz', 0, 3, 1),
    N('turb', 0, 3, 1),
    N('olcek', 0.2, 4, 1),
    N('boy', 0.5, 4, 1.2, 0.1),
    N('parlak', 0.02, 2, 0.55),
    C('renk1', '#ff7a59'),
    C('renk2', '#4fc1c9'),
    N('don', -1, 1, 0.12),
    N('uzak', 2.5, 9, 4.5, 0.1),
    N('iz', 0, 0.97, 0),
    A('sifirla'),
  ],
  run(n, rt) {
    const out = tgt(rt, 'o');
    rt.out = out.tex;
    const g = st(rt);
    if (!webgpuAvailable()) {
      throw new Error(t('nodes.gpuparca.no_gpu')); // modülün üstünde ve panelde gösterilir
    }
    if (g.status === 'ready' && (g.epoch !== deviceEpoch || !deviceNow())) g.status = 'init'; // aygıt kayboldu
    if (g.status === 'init') {
      if (g.epoch !== -2) {
        g.epoch = -2; // kuruluyor
        void setup(g).then(invalidate);
      }
      clearTarget(out, 0, 0, 0, 0);
      return;
    }
    if (g.status === 'fail') {
      throw new Error(t('nodes.gpuparca.no_gpu')); // modülün üstünde ve panelde gösterilir
    }
    const dev = g.dev as WDevice;
    let count = COUNTS[sel(n, 'sayi')] ?? COUNTS[2] ?? 1048576;
    if (COARSE) count = Math.min(count, COUNTS[2] ?? count); // telefon / tablet: en çok 1 milyon
    ensureSized(g, dev, count, out.w, out.h);
    if (STATE.time < g.lastTime - 1e-6) g.reset = true; // zaman başa sarıldı
    g.lastTime = STATE.time;
    const dt = Math.min(STATE.dt, 1 / 20);
    g.ang += dt * P(n, 'don');
    const [r1, g1, b1] = rgb(n.p.renk1);
    const [r2, g2, b2] = rgb(n.p.renk2);
    const fade = P(n, 'iz');
    const U = new Float32Array([
      dt, STATE.time, P(n, 'hiz'), P(n, 'turb'),
      P(n, 'olcek'), sel(n, 'bicim'), P(n, 'boy'), (P(n, 'parlak') * (1 - fade * 0.85) * 0.3 * 1048576) / count,
      g.ang, out.w / out.h, out.w, out.h,
      r1, g1, b1, g.reset ? 1 : 0,
      r2, g2, b2, count,
      fade, P(n, 'uzak'), 0, 0,
    ]); // prettier-ignore
    dev.queue.writeBuffer(g.uni as WBuffer, 0, U);
    g.reset = false;
    const enc = dev.createCommandEncoder();
    if (dt > 0 || U[15]) {
      const cp = enc.beginComputePass();
      cp.setPipeline(g.sim as WPipeline);
      cp.setBindGroup(0, g.bSim as WBindGroup);
      cp.dispatchWorkgroups(Math.ceil(count / 256));
      cp.end();
    }
    const accView = (g.acc as WTexture).createView();
    if (fade > 0) {
      const fp = enc.beginRenderPass({ colorAttachments: [{ view: accView, loadOp: 'load', storeOp: 'store' }] });
      fp.setPipeline(g.fade as WPipeline);
      fp.setBlendConstant([fade, fade, fade, fade]);
      fp.draw(3);
      fp.end();
    }
    const rp = enc.beginRenderPass({
      colorAttachments: [
        { view: accView, loadOp: fade > 0 ? 'load' : 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' },
      ],
    });
    rp.setPipeline(g.draw as WPipeline);
    rp.setBindGroup(0, g.bDraw as WBindGroup);
    rp.draw(6, count);
    rp.end();
    const ctx = g.ctx;
    if (!ctx || !g.canvas) return;
    const bp = enc.beginRenderPass({
      colorAttachments: [
        { view: ctx.getCurrentTexture().createView(), loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' },
      ],
    });
    bp.setPipeline(g.blit as WPipeline);
    bp.setBindGroup(0, g.bBlit as WBindGroup);
    bp.draw(3);
    bp.end();
    dev.queue.submit([enc.finish()]);
    // WebGPU tuvalinin bu karesi WebGL'e doku olarak geçer (tarayıcı içinde ekran kartından ekran kartına)
    const bmp = g.canvas.transferToImageBitmap();
    g.tex = uploadImage(g.tex, bmp);
    bmp.close();
    rt.out = g.tex;
  },
  act(_n, rt, key) {
    if (key === 'sifirla') st(rt).reset = true;
  },
  dispose(rt) {
    if (!rt.s.__ready) return;
    const g = rt.s as unknown as G;
    freeSized(g);
    g.uni?.destroy();
    if (g.tex) gl.deleteTexture(g.tex);
  },
};
