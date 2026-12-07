import type { GraphNode, NodeDef, Runtime, Target } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u2 } from '../../core/gl/program';
import { clearTarget, killTarget, makeTargetEx } from '../../core/gl/target';
import { S as STATE } from '../../core/state';
import { bridgeEnsure, bridgeOk, bridgeSend, parseHost } from '../../live/bridge';
import { bridgeHelp } from '../../live/bridge-ui';
import { ARTNET_PORT, artDmx, dmxFromPixels, pixelOrder } from '../../live/artnet';
import { A, B, IMG, N, S, XL } from '../../graph/params';
import { P, inTex, pass, sel, tgt } from '../../graph/evaluate';

/** En çok bu kadar piksel (24 evren RGB): köprüye giden veri makul kalır. */
export const MAX_PIXELS = 4080;

interface St {
  pbo: WebGLBuffer | null;
  sync: WebGLSync | null;
  buf: Uint8Array;
  w: number;
  h: number;
  ready: boolean;
  seq: number;
  last: number;
  sent: number;
}
const state = (rt: Runtime): St =>
  ((rt.s.an as St | undefined) ??= {
    pbo: null,
    sync: null,
    buf: new Uint8Array(0),
    w: 0,
    h: 0,
    ready: false,
    seq: 0,
    last: 0,
    sent: 0,
  });

/** Izgara boyu: sütun × satır en çok MAX_PIXELS olacak biçimde küçültülür. Saf fonksiyon. */
export function gridSize(cols: number, rows: number): [number, number] {
  let c = Math.max(1, Math.round(cols));
  let r = Math.max(1, Math.round(rows));
  while (c * r > MAX_PIXELS) {
    if (c >= r) c--;
    else r--;
  }
  return [c, r];
}

function small(rt: Runtime, w: number, h: number): Target {
  let tg = rt.tg.led;
  if (!tg || tg.w !== w || tg.h !== h) {
    if (tg) killTarget(tg);
    tg = rt.tg.led = makeTargetEx(w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.NEAREST);
    clearTarget(tg);
  }
  return tg;
}

/** Küçük hedefi kareyi bekletmeden okur (PBO + çit); dışa aktarmada eşzamanlı. */
function readback(s: St, c: Target): void {
  const size = c.w * c.h * 4;
  if (STATE.offline) {
    if (s.buf.length !== size) s.buf = new Uint8Array(size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb);
    gl.readPixels(0, 0, c.w, c.h, gl.RGBA, gl.UNSIGNED_BYTE, s.buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    s.w = c.w;
    s.h = c.h;
    s.ready = true;
    return;
  }
  if (s.sync) {
    if (gl.clientWaitSync(s.sync, 0, 0) === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(s.sync);
    s.sync = null;
    if (s.buf.length === s.w * s.h * 4 && s.w) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, s.pbo);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, s.buf);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      s.ready = true;
    }
  }
  if (!s.pbo || s.buf.length !== size) {
    if (s.pbo) gl.deleteBuffer(s.pbo);
    s.pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, s.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    s.buf = new Uint8Array(size);
    s.ready = false;
  }
  s.w = c.w;
  s.h = c.h;
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, s.pbo);
  gl.readPixels(0, 0, c.w, c.h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  s.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
}

function send(n: GraphNode, s: St): void {
  if (!s.ready || !bridgeOk() || STATE.exporting) return;
  const now = performance.now();
  if (now - s.last < 1000 / P(n, 'hiz') - 2) return;
  const h = parseHost(String(n.p.hedef ?? ''), ARTNET_PORT);
  if (!h) return;
  s.last = now;
  const order = pixelOrder(s.w, s.h, Number(n.p.yilan) === 1, Number(n.p.alttan) === 1);
  const unis = dmxFromPixels(s.buf, s.w, s.h, order, sel(n, 'sira'), P(n, 'parlak'), Math.round(P(n, 'kanal')));
  s.seq = (s.seq % 255) + 1; // 0 = sıra kullanılmıyor; 1–255 döner
  const u0 = Math.round(P(n, 'evren'));
  unis.forEach((d, i) => bridgeSend(h.host, h.port, artDmx(u0 + i, s.seq, d)));
  s.sent++;
}

/**
 * Art-Net: görüntüyü LED ızgarasına (şerit, panel, matris) eşleyip DMX olarak ağa yollar. Görüntü sütun ×
 * satır piksele indirgenir, her LED kendi hücresinin ortalama rengini alır; yılan döşeme, alttan başlama,
 * renk sırası (RGB, GRB, BGR, RGBW) seçilir. Evrenler sırayla doldurulur (RGB: evren başına 170 LED).
 * Çıkış görüntüsü LED'lerin önizlemesidir. Paketler köprü (ilmek-kopru.mjs) üzerinden UDP 6454'e gider.
 */
export const artnetNode: NodeDef = {
  key: 'artnet',
  hint: 'hint.bridge',
  cat: 'out',
  ab: 'An',
  isNew: true,
  pull: true,
  ins: IMG,
  out: 'img',
  ps: [
    XL('hedef', '255.255.255.255'),
    N('evren', 0, 32767, 0, 1),
    N('kanal', 1, 512, 1, 1),
    N('sutun', 1, 170, 16, 1),
    N('satir', 1, 128, 8, 1),
    B('yilan', 1),
    B('alttan', 0),
    S('sira', 4),
    N('parlak', 0, 1, 0.5, 0.01),
    N('hiz', 1, 44, 30, 1),
    A('kopru'),
  ],
  progs: {
    // her LED hücresinin ortalaması (3×3 örnek)
    _an_d: `uniform vec2 uLow;void main(){vec2 c=1./uLow;vec3 s=vec3(0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=texture(t0,vUv+vec2(i,j)*c/3.).rgb;o=vec4(clamp(s/9.,0.,1.),1.);}`,
  },
  // önizleme: yuvarlak LED'ler
  fs: `uniform vec2 uLow;uniform float u_parlak;void main(){vec2 g=vUv*uLow;vec2 cell=uRes/uLow;
 vec2 px=(fract(g)-.5)*cell;float r=.38*min(cell.x,cell.y);float m=1.-smoothstep(r-1.2,r+.3,length(px));
 vec3 c=texture(t1,(floor(g)+.5)/uLow).rgb*u_parlak;float halo=exp(-dot(px,px)/(r*r*1.6))*.35;
 o=vec4(c*(m+halo*(1.-m))+vec3(.035)*(1.-m),1.);}`,
  run(n, rt) {
    bridgeEnsure();
    const tg = tgt(rt, 'o');
    const src = inTex(n, 0);
    const s = state(rt);
    const [w, h] = gridSize(P(n, 'sutun'), P(n, 'satir'));
    const led = small(rt, w, h);
    if (src) pass(prog('_an_d'), led, null, [src], (pg) => u2(pg, 'uLow', w, h));
    else clearTarget(led, 0, 0, 0, 1);
    readback(s, led);
    send(n, s);
    pass(prog('artnet'), tg, n, [null, led.tex], (pg) => u2(pg, 'uLow', w, h));
    rt.out = tg.tex;
  },
  act(_n, _rt, key) {
    if (key === 'kopru') bridgeHelp();
  },
  actLabel: (_n, _rt, key) => (key === 'kopru' && bridgeOk() ? 'nodes.osc.act_ok' : null),
  dispose(rt) {
    const s = rt.s.an as St | undefined;
    if (s?.pbo) gl.deleteBuffer(s.pbo);
    if (s?.sync) gl.deleteSync(s.sync);
  },
};
