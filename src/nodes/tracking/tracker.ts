import type { GraphNode, NodeDef, Runtime, Target } from '../../core/types';
import { gl, caps } from '../../core/gl/context';
import { prog, u1, u2 } from '../../core/gl/program';
import { clearTarget, killTarget, makeTargetEx } from '../../core/gl/target';
import { S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, C, IMG, N, S } from '../../graph/params';
import { P, inTex, pass, sel, tgt } from '../../graph/evaluate';
import { backProject, findBlobs, meanShift, regionHist, smoothBlob, type Blob, type Win } from './blobs';

/**
 * Takip: kameradaki (ya da herhangi bir görüntüdeki) kişi, el, renk ya da nesneyi izler.
 * Ağır iş GPU'da: görüntü 1/8 çözünürlüğe indirilip maske shader'da çıkarılır (hareket, arka plan farkı,
 * ten rengi, hedef renk), 3×3 çoğunluk süzgeciyle temizlenir; arka plan modeli de GPU'da güncellenir.
 * Küçük maske (ör. 160×90) karede bekletmeden (PBO + çit) okunur; lekeler işlemcide bulunur.
 * Sonuç Takip Verisi modülüyle sayıya çevrilip herhangi bir ayara bağlanır.
 * Hazır yapay zekâ modeli kullanılmaz: klasik görüntü işleme, kendi kodumuz.
 */
export const TRACK_MODES = 5;
export const MODE = { motion: 0, person: 1, skin: 2, color: 3, object: 4 } as const;
const LW = 160;
const MAX_BLOBS = 4;

export interface TrackOut {
  blobs: Blob[];
  /** maskenin toplam doluluğu (hareket miktarı gibi) */
  fill: number;
}

interface St {
  pbo: WebGLBuffer | null;
  sync: WebGLSync | null;
  buf: Uint8Array;
  bw: number;
  bh: number;
  flip: boolean;
  learn: number;
  lost: number;
  out: TrackOut;
  hist: Float32Array | null;
  histKey: string;
  win: Win | null;
  prob: Float32Array | null;
  selecting: boolean;
}

export function trackState(rt: Runtime): St {
  return ((rt.s.trk as St | undefined) ??= {
    pbo: null,
    sync: null,
    buf: new Uint8Array(0),
    bw: 0,
    bh: 0,
    flip: false,
    learn: 4,
    lost: 0,
    out: { blobs: [], fill: 0 },
    hist: null,
    histKey: '',
    win: null,
    prob: null,
    selecting: false,
  });
}
export const trackOut = (rt: Runtime | undefined): TrackOut | null => (rt?.s.trk as St | undefined)?.out ?? null;

function low(rt: Runtime, name: string, w: number, h: number, float: boolean): Target {
  let tg = rt.tg[name];
  if (!tg || tg.w !== w || tg.h !== h) {
    if (tg) killTarget(tg);
    tg = rt.tg[name] = float
      ? makeTargetEx(w, h, caps.internal, caps.type, gl.LINEAR)
      : makeTargetEx(w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR);
    clearTarget(tg);
  }
  return tg;
}

const isObj = (p: Record<string, unknown>) => Number(p.tip) === MODE.object;
const hide = () => false;

/** Ham lekeleri önceki karedekilerle eşleyip yumuşatır; kısa kayıplarda son konum birkaç kare tutulur. */
function settle(st: St, raw: Blob[], k: number, fill: number): void {
  const prev = st.out.blobs;
  if (!raw.length && prev.length && st.lost < 4) {
    st.lost++;
    return;
  }
  st.lost = 0;
  const used = new Set<number>();
  const next = raw.map((b) => {
    let bi = -1;
    let bd = 0.09;
    prev.forEach((p, i) => {
      const d = (p.x - b.x) ** 2 + (p.y - b.y) ** 2;
      if (!used.has(i) && d < bd) {
        bd = d;
        bi = i;
      }
    });
    if (bi < 0) return { b, i: Number.MAX_SAFE_INTEGER };
    used.add(bi);
    const p = prev[bi];
    return { b: p ? smoothBlob(p, b, k) : b, i: bi };
  });
  // eşleşenler eski sıralarında kalır (Takip Verisi "1. nesne" yer değiştirmesin)
  next.sort((a, b) => a.i - b.i);
  st.out = { blobs: next.map((x) => x.b), fill };
}

function analyze(n: GraphNode, st: St, w: number, h: number): void {
  const data = st.buf;
  const k = 1 - P(n, 'yum');
  const tip = sel(n, 'tip');
  if (tip !== MODE.object) {
    let on = 0;
    for (let i = 3; i < w * h * 4; i += 4) if ((data[i] ?? 0) > 127) on++;
    const raw = findBlobs(data, w, h, { minArea: P(n, 'minb'), max: Math.round(P(n, 'adet')) });
    settle(st, raw, k, on / (w * h));
    return;
  }
  const nw = P(n, 'nw');
  const nh = P(n, 'nh');
  if (nw <= 0 || nh <= 0) {
    st.out = { blobs: [], fill: 0 };
    return;
  }
  const key = [P(n, 'nx'), P(n, 'ny'), nw, nh, w, h].join(',');
  if (!st.hist || st.histKey !== key) {
    const win = { cx: P(n, 'nx') * w, cy: P(n, 'ny') * h, w: nw * w, h: nh * h };
    st.hist = regionHist(data, w, h, win);
    st.histKey = key;
    st.win = win;
  }
  st.prob = backProject(data, w, h, st.hist, st.prob && st.prob.length === w * h ? st.prob : undefined);
  const r = meanShift(st.prob, w, h, st.win ?? { cx: w / 2, cy: h / 2, w: w / 4, h: h / 4 });
  if (r.mass < 0.06) {
    // kayıp: pencere büyüyerek arar
    const ww = st.win ? Math.min(w, st.win.w * 1.25) : w / 2;
    const hh = st.win ? Math.min(h, st.win.h * 1.25) : h / 2;
    st.win = { cx: st.win?.cx ?? w / 2, cy: st.win?.cy ?? h / 2, w: ww, h: hh };
    settle(st, [], k, 0);
    return;
  }
  st.win = r;
  const x0 = (r.cx - r.w / 2) / w;
  const x1 = (r.cx + r.w / 2) / w;
  const y0 = (r.cy - r.h / 2) / h;
  const y1 = (r.cy + r.h / 2) / h;
  const cx = r.cx / w;
  const cy = r.cy / h;
  settle(
    st,
    [
      {
        x: cx,
        y: cy,
        area: (r.w * r.h) / (w * h),
        x0,
        y0,
        x1,
        y1,
        top: [cx, y1],
        bottom: [cx, y0],
        left: [x0, cy],
        right: [x1, cy],
      },
    ],
    k,
    r.mass,
  );
}

/** Önceki okumanın sonucu hazırsa alır, yenisini başlatır (GPU beklenmez). Dışa aktarmada eşzamanlı okur. */
function readback(n: GraphNode, st: St, c: Target): void {
  const size = c.w * c.h * 4;
  if (STATE.offline) {
    if (st.buf.length !== size) st.buf = new Uint8Array(size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb);
    gl.readPixels(0, 0, c.w, c.h, gl.RGBA, gl.UNSIGNED_BYTE, st.buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    analyze(n, st, c.w, c.h);
    return;
  }
  if (st.sync) {
    const s = gl.clientWaitSync(st.sync, 0, 0);
    if (s === gl.TIMEOUT_EXPIRED) return; // GPU henüz bitirmedi: sonraki karede bakılır
    gl.deleteSync(st.sync);
    st.sync = null;
    if (st.buf.length === st.bw * st.bh * 4 && st.bw) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, st.pbo);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, st.buf);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      analyze(n, st, st.bw, st.bh);
    }
  }
  if (!st.pbo || st.buf.length !== size) {
    if (st.pbo) gl.deleteBuffer(st.pbo);
    st.pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, st.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    st.buf = new Uint8Array(size);
  }
  st.bw = c.w;
  st.bh = c.h;
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, st.pbo);
  gl.readPixels(0, 0, c.w, c.h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  st.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
}

const DOWN = `vec3 down(vec2 uv){vec2 d=.25/uLow;
 return (texture(t0,uv+vec2(-d.x,-d.y)).rgb+texture(t0,uv+vec2(d.x,-d.y)).rgb+texture(t0,uv+vec2(-d.x,d.y)).rgb+texture(t0,uv+d).rgb)*.25;}`;

export const tracker: NodeDef = {
  key: 'takip',
  cat: 'trk',
  ab: 'Tk',
  isNew: true,
  ins: IMG,
  out: 'img',
  ps: [
    S('tip', TRACK_MODES),
    S('gor', 3),
    N('esik', 0.03, 0.6, 0.14, 0.005, (p) => Number(p.tip) <= MODE.person),
    N('tol', 0.05, 0.6, 0.22, 0.005, (p) => Number(p.tip) === MODE.skin || Number(p.tip) === MODE.color),
    C('hedef', '#ff3355', (p) => Number(p.tip) === MODE.color),
    N('uyum', 0, 0.05, 0.003, 0.001, (p) => Number(p.tip) === MODE.person),
    A('ogren', (p) => Number(p.tip) === MODE.person),
    A('sec', isObj),
    N('adet', 1, MAX_BLOBS, 1, 1, (p) => !isObj(p)),
    N('minb', 0.001, 0.1, 0.01, 0.001, (p) => !isObj(p)),
    N('yum', 0, 0.95, 0.5, 0.01),
    N('nx', 0, 1, 0.5, 0.001, hide),
    N('ny', 0, 1, 0.5, 0.001, hide),
    N('nw', 0, 1, 0, 0.001, hide),
    N('nh', 0, 1, 0, 0.001, hide),
  ],
  progs: {
    // maske: rgb = küçültülmüş renk, a = maske
    _trk_m: `uniform vec2 uLow;uniform float u_tip,u_esik,u_tol;uniform vec3 u_hedef;${DOWN}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
 vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x);}
void main(){vec3 c=down(vUv);vec3 b=texture(t2,vUv).rgb;float m=0.;
 if(u_tip<1.5){vec3 d=c-b;float lum2=abs(dot(d,vec3(.299,.587,.114)));float chr=length(d-dot(d,vec3(.333)));
  float k=u_tip<.5?length(d):max(chr*1.6,lum2*.8); // kişi: gölgeler (yalnız parlaklık farkı) daha az sayılır
  m=step(u_esik,k);}
 else if(u_tip<2.5){vec3 y=vec3(dot(c,vec3(.299,.587,.114)),.5+dot(c,vec3(.5,-.4187,-.0813)),.5+dot(c,vec3(-.1687,-.3313,.5)));
  float w=u_tol*.35;m=step(.522-w,y.y)*step(y.y,.678+w)*step(.302-w,y.z)*step(y.z,.498+w)*step(.12,y.x);}
 else if(u_tip<3.5){vec3 a=rgb2hsv(c),t=rgb2hsv(u_hedef);float dh=abs(a.x-t.x);dh=min(dh,1.-dh);
  float d=t.y<.15?length(c-u_hedef):dh*2.+abs(a.y-t.y)*.6+abs(a.z-t.z)*.4;m=step(d,u_tol)*step(.08,a.z);}
 o=vec4(c,m);}`,
    // 3×3 çoğunluk süzgeci: tek piksellik gürültü gider, delikler kapanır
    // temizlik: 3×3 çoğunluk; hareket modunda 7×7 genişletme (kenar hilallerini tek lekede birleştirir)
    _trk_c: `uniform vec2 uLow;uniform float uDil;void main(){vec2 d=1./uLow;float s=0.,g=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=step(.5,texture(t0,vUv+vec2(i,j)*d).a);
 if(uDil>.5){for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++)g+=step(.5,texture(t0,vUv+vec2(i,j)*d).a);}
 o=vec4(texture(t0,vUv).rgb,uDil>.5?step(2.5,g):step(4.5,s));}`,
    // arka plan modeli: hareket için hızlı, kişi için yavaş uyum
    _trk_b: `uniform float uRate;void main(){o=vec4(mix(texture(t1,vUv).rgb,texture(t0,vUv).rgb,uRate),1.);}`,
  },
  fs: `uniform float u_gor,u_tip,uN;uniform vec4 uB[4],uC[4];uniform vec2 uT,uL,uR;
float ring(vec2 p,vec2 c,float r){return 1.-smoothstep(1.,2.5,abs(length(p-c)-r));}
float rect(vec2 p,vec4 b){vec2 lo=b.xy*uRes,hi=b.zw*uRes;vec2 q=max(lo-p,p-hi);float out_=max(q.x,q.y);
 float in_=min(min(p.x-lo.x,hi.x-p.x),min(p.y-lo.y,hi.y-p.y));return out_>2.?0.:(out_>0.?1.-out_/2.:1.-smoothstep(1.,2.5,in_));}
void main(){vec2 p=vUv*uRes;vec3 cam=texture(t0,vUv).rgb;float m=texture(t1,vUv).a;
 vec3 col=u_gor<.5?mix(cam,cam*.6+vec3(.15,.45,1.)*.5,m*.45):u_gor<1.5?vec3(m):cam*.25+vec3(.15,.45,1.)*m*.5;
 vec3 pal[4];pal[0]=vec3(1.,.48,.35);pal[1]=vec3(.3,.85,1.);pal[2]=vec3(.6,1.,.4);pal[3]=vec3(1.,.8,.25);
 for(int i=0;i<4;i++){if(float(i)>=uN)break;vec3 c=pal[i];
  col=mix(col,c,rect(p,uB[i])*.9);vec2 ce=uC[i].xy*uRes;
  col=mix(col,c,max(ring(p,ce,9.),1.-smoothstep(2.,3.5,length(p-ce))));}
 if(uN>.5&&u_tip>.5&&u_tip<1.5){col=mix(col,vec3(1.),1.-smoothstep(4.,6.,length(p-uT*uRes)));
  col=mix(col,vec3(1.,.3,.6),1.-smoothstep(4.,6.,length(p-uL*uRes)));col=mix(col,vec3(1.,.3,.6),1.-smoothstep(4.,6.,length(p-uR*uRes)));}
 o=vec4(col,1.);}`,
  run(n, rt) {
    const src = inTex(n, 0);
    const tg = tgt(rt, 'o');
    const st = trackState(rt);
    if (!src) {
      clearTarget(tg, 0, 0, 0, 1);
      st.out = { blobs: [], fill: 0 };
      rt.out = tg.tex;
      return;
    }
    const lw = LW;
    const lh = Math.max(16, Math.round((LW * STATE.H) / STATE.W));
    const tip = sel(n, 'tip');
    const m = low(rt, 'm', lw, lh, false);
    const c = low(rt, 'c', lw, lh, false);
    const bPrev = low(rt, st.flip ? 'b1' : 'b0', lw, lh, true);
    const bNext = low(rt, st.flip ? 'b0' : 'b1', lw, lh, true);
    st.flip = !st.flip;
    pass(prog('_trk_m'), m, n, [src, null, bPrev.tex], (pg) => u2(pg, 'uLow', lw, lh));
    pass(prog('_trk_c'), c, null, [m.tex], (pg) => {
      u2(pg, 'uLow', lw, lh);
      u1(pg, 'uDil', tip === MODE.motion ? 1 : 0);
    });
    const rate = tip === MODE.motion ? 0.3 : tip === MODE.person ? (st.learn > 0 ? 1 : P(n, 'uyum')) : 1;
    if (st.learn > 0) st.learn--;
    pass(prog('_trk_b'), bNext, null, [m.tex, bPrev.tex], (pg) => u1(pg, 'uRate', rate));
    readback(n, st, c);
    const bl = st.out.blobs;
    pass(prog('takip'), tg, n, [src, c.tex], (pg) => {
      u1(pg, 'uN', bl.length);
      const B = new Float32Array(16);
      const Cc = new Float32Array(16);
      bl.slice(0, MAX_BLOBS).forEach((b, i) => {
        B.set([b.x0, b.y0, b.x1, b.y1], i * 4);
        Cc.set([b.x, b.y, b.area, 0], i * 4);
      });
      const lb = pg.loc('uB[0]') ?? pg.loc('uB');
      const lc = pg.loc('uC[0]') ?? pg.loc('uC');
      if (lb) gl.uniform4fv(lb, B);
      if (lc) gl.uniform4fv(lc, Cc);
      const b0 = bl[0];
      u2(pg, 'uT', b0?.top[0] ?? -1, b0?.top[1] ?? -1);
      u2(pg, 'uL', b0?.left[0] ?? -1, b0?.left[1] ?? -1);
      u2(pg, 'uR', b0?.right[0] ?? -1, b0?.right[1] ?? -1);
    });
    rt.out = tg.tex;
  },
  act(n, rt, key) {
    const st = trackState(rt);
    if (key === 'ogren') {
      st.learn = 3;
      st.out = { blobs: [], fill: 0 };
      ui.toast(t('nodes.takip.learned'));
    } else if (key === 'sec') {
      st.selecting = !st.selecting;
      if (st.selecting) ui.toast(t('nodes.takip.select_hint'), null, null, 5000);
      ui.renderPanel();
    }
  },
  actLabel(_n, rt, key) {
    return key === 'sec' && trackState(rt).selecting ? 'nodes.takip.act.sec_cancel' : null;
  },
  onParam(_n, rt, key) {
    if (key === 'tip') {
      const st = trackState(rt);
      st.learn = 4;
      st.out = { blobs: [], fill: 0 };
      st.hist = null;
    }
  },
  dispose(rt) {
    const st = rt.s.trk as St | undefined;
    if (!st) return;
    if (st.sync) gl.deleteSync(st.sync);
    if (st.pbo) gl.deleteBuffer(st.pbo);
    st.sync = null;
    st.pbo = null;
  },
};
