import type { GraphNode, NodeDef, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u1 } from '../../core/gl/program';
import { uploadImage } from '../../core/gl/target';
import { invalidate } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, B, S } from '../../graph/params';
import { pass, sel, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

interface CamState {
  mtex: WebGLTexture | null;
  ma: number;
  vid: HTMLVideoElement | null;
  stream: MediaStream | null;
}
const cam = (rt: Runtime) => local<CamState>(rt, () => ({ mtex: null, ma: 16 / 9, vid: null, stream: null }));

function stop(c: CamState): void {
  if (c.stream) c.stream.getTracks().forEach((tr) => tr.stop());
  c.stream = null;
}

async function start(n: GraphNode, rt: Runtime): Promise<void> {
  const c = cam(rt);
  try {
    stop(c);
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no getUserMedia');
    const st = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: sel(n, 'yon') ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    const v = c.vid ?? (c.vid = document.createElement('video'));
    v.muted = true;
    v.playsInline = true;
    v.srcObject = st;
    c.stream = st;
    await v.play();
    ui.renderPanel();
  } catch {
    ui.toast(t('toast.cam_fail'), null, null, 5200);
  }
}

export const camera: NodeDef = {
  key: 'kamera',
  cat: 'src',
  ab: 'Km',
  ins: [],
  out: 'img',
  ps: [A('bas'), S('yon', 2), S('fit', 2), B('ayna', 1)],
  hint: 'hint.camera',
  run(n, rt) {
    const c = cam(rt);
    if (c.vid && c.stream && c.vid.readyState >= 2) {
      c.mtex = uploadImage(c.mtex, c.vid);
      c.ma = c.vid.videoWidth / c.vid.videoHeight || 16 / 9;
      invalidate();
    }
    if (!c.mtex) {
      rt.out = null;
      return;
    }
    const tg = tgt(rt, 'o');
    pass(prog('_media'), tg, n, [c.mtex], (pg) => u1(pg, 'uMA', c.ma));
    rt.out = tg.tex;
  },
  act(n, rt) {
    const c = cam(rt);
    if (c.stream) {
      stop(c);
      ui.renderPanel();
    } else void start(n, rt);
  },
  actLabel: (_n, rt) => (cam(rt).stream ? 'nodes.kamera.act_stop' : 'nodes.kamera.act_start'),
  onParam(n, rt, k) {
    if (k === 'yon' && cam(rt).stream) void start(n, rt);
  },
  dispose(rt) {
    const c = cam(rt);
    stop(c);
    if (c.vid) c.vid.srcObject = null;
    if (c.mtex) gl.deleteTexture(c.mtex);
    c.mtex = null;
  },
};
