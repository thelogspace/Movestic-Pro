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
import { audioCtx, onRewind, routeToOutput, setLive, unroute } from '../../core/audio-bus';
import { sel } from '../../graph/evaluate';

interface MediaState {
  mtex: WebGLTexture | null;
  ma: number;
  vid: HTMLVideoElement | null;
  url: string | null;
  asrc: MediaElementAudioSourceNode | null;
  off: (() => void) | null;
}
const media = (rt: Runtime) =>
  local<MediaState>(rt, () => ({ mtex: null, ma: 16 / 9, vid: null, url: null, asrc: null, off: null }));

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
    if (m.vid && m.vid.readyState >= 2) {
      uploadImage(m.mtex, m.vid);
      m.ma = m.vid.videoWidth / m.vid.videoHeight || m.ma;
      invalidate();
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
      m.vid = v;
      applySound(m, sel(n, 'ses') === 1);
      v.play().catch(() => {});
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
    if (m.mtex) gl.deleteTexture(m.mtex);
    m.mtex = null;
  },
};
