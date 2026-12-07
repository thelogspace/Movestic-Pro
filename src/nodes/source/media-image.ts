import type { NodeDef, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u1 } from '../../core/gl/program';
import { uploadImage } from '../../core/gl/target';
import { invalidate } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { B, F, S } from '../../graph/params';
import { pass, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { sampleImage } from './sample-image';
import { audioCtx, onRewind, onTransport, routeToOutput, setLive, transportNow, unroute } from '../../core/audio-bus';
import { sel } from '../../graph/evaluate';
import { addClocked } from '../../core/media-clock';

interface MediaState {
  mtex: WebGLTexture | null;
  ma: number;
  vid: HTMLVideoElement | null;
  url: string | null;
  asrc: MediaElementAudioSourceNode | null;
  off: (() => void) | null;
  clk: (() => void) | null;
  /** oynat / duraklat, hız ve kare adımı bildirimi */
  tp: (() => void) | null;
  /** kare kare çizim sürüyor (video proje zamanına sarılır; oynatma bildirimi yok sayılır) */
  offOn: boolean;
  /** en son yüklenen video karesinin zamanı */
  vt: number;
}
const media = (rt: Runtime) =>
  local<MediaState>(rt, () => ({
    mtex: null,
    ma: 16 / 9,
    vid: null,
    url: null,
    asrc: null,
    off: null,
    clk: null,
    tp: null,
    offOn: false,
    vt: -1,
  }));

/** Videonun istenen ana sarılıp karenin hazır olmasını bekler (en çok 3 sn). */
function seekVideo(v: HTMLVideoElement, t: number): Promise<void> {
  if (Math.abs(v.currentTime - t) < 1 / 240 && v.readyState >= 2) return Promise.resolve();
  return new Promise((res) => {
    const done = () => {
      v.removeEventListener('seeked', done);
      clearTimeout(tm);
      res();
    };
    const tm = setTimeout(done, 3000);
    v.addEventListener('seeked', done);
    v.currentTime = t;
  });
}

/** Kare kare dışa aktarma: video duraklatılır ve her karede proje zamanına sarılır. */
function clocked(m: MediaState): () => void {
  let t0 = 0;
  let on = false;
  return addClocked({
    begin() {
      const v = m.vid;
      if (!v) return Promise.resolve();
      v.pause();
      t0 = v.currentTime;
      on = true;
      m.offOn = true;
      return Promise.resolve();
    },
    async seek(elapsed) {
      const v = m.vid;
      if (!v || !on) return;
      const d = v.duration;
      await seekVideo(v, d > 0 && Number.isFinite(d) ? (t0 + elapsed) % d : 0);
    },
    end() {
      if (!on) return;
      on = false;
      m.offOn = false;
      if (transportNow().playing) void m.vid?.play().catch(() => {});
    },
  });
}

/** Videonun sesi: açıkken ortak ses yoluna (hoparlör + kayıt) bağlanır. */
function applySound(m: MediaState, on: boolean): void {
  const v = m.vid;
  if (!v) return;
  if (on) {
    const c = audioCtx();
    if (c && !m.asrc) {
      try {
        m.asrc = c.createMediaElementSource(v);
        routeToOutput(m.asrc);
      } catch {
        m.asrc = null;
      }
    }
    if (c?.state === 'suspended') void c.resume();
    v.muted = false;
  } else v.muted = true;
  setLive(m, on);
}

function release(m: MediaState): void {
  setLive(m, false);
  if (m.asrc) unroute(m.asrc);
  m.asrc = null;
  if (m.vid) {
    m.vid.pause();
    m.vid.removeAttribute('src');
    m.vid.load();
    m.vid = null;
  }
  if (m.url) URL.revokeObjectURL(m.url);
  m.url = null;
}

export const mediaImage: NodeDef = {
  key: 'gorsel',
  cat: 'src',
  ab: 'Gv',
  ins: [],
  out: 'img',
  ps: [F('dosya', 'image/*,video/*'), S('fit', 2), B('ayna'), B('ses')],
  run(n, rt) {
    const m = media(rt);
    if (!m.mtex) {
      m.mtex = uploadImage(null, sampleImage());
      m.ma = 16 / 9;
    }
    const v = m.vid;
    // duran video (duraklatılmış proje) her karede yeniden yüklenmez; kare değişince (adım, sarma) bir kez
    if (v && v.readyState >= 2 && (!v.paused || v.currentTime !== m.vt)) {
      m.vt = v.currentTime;
      uploadImage(m.mtex, v);
      m.ma = v.videoWidth / v.videoHeight || m.ma;
      if (!v.paused) invalidate();
    }
    const tg = tgt(rt, 'o');
    pass(prog('_media'), tg, n, [m.mtex], (pg) => u1(pg, 'uMA', m.ma));
    rt.out = tg.tex;
  },
  onFile(n, rt, f) {
    const m = media(rt);
    release(m);
    m.off ??= onRewind(() => {
      if (m.vid) m.vid.currentTime = 0;
    });
    rt.fname = f.name;
    const url = (m.url = URL.createObjectURL(f));
    if (f.type.startsWith('video')) {
      const v = document.createElement('video');
      v.src = url;
      v.loop = true;
      v.muted = true;
      v.playsInline = true;
      v.addEventListener('seeked', () => invalidate()); // duraklatılmışken kare adımı / sarma görünsün
      v.addEventListener('loadeddata', () => invalidate());
      m.vid = v;
      m.vt = -1;
      m.clk ??= clocked(m);
      // proje duraklayınca video da durur, yavaş oynatmada yavaşlar, kare adımında bir kare ilerler
      m.tp ??= onTransport((tp) => {
        const vd = m.vid;
        if (!vd || m.offOn) return;
        vd.playbackRate = tp.rate;
        if (tp.step) {
          const d = vd.duration;
          if (d > 0 && Number.isFinite(d)) vd.currentTime = (((vd.currentTime + tp.step) % d) + d) % d;
        }
        if (tp.playing) void vd.play().catch(() => {});
        else vd.pause();
      });
      applySound(m, sel(n, 'ses') === 1);
      const tp = transportNow();
      v.playbackRate = tp.rate;
      if (tp.playing) v.play().catch(() => {});
    } else {
      const im = new Image();
      im.onload = () => {
        m.mtex = uploadImage(m.mtex, im);
        m.ma = im.naturalWidth / im.naturalHeight;
        invalidate();
      };
      im.onerror = () => ui.toast(t('toast.image_fail'));
      im.src = url;
    }
  },
  onParam(n, rt, k) {
    if (k === 'ses') applySound(media(rt), sel(n, 'ses') === 1);
  },
  dispose(rt) {
    const m = media(rt);
    release(m);
    m.off?.();
    m.off = null;
    m.clk?.();
    m.clk = null;
    m.tp?.();
    m.tp = null;
    if (m.mtex) gl.deleteTexture(m.mtex);
    m.mtex = null;
  },
};
