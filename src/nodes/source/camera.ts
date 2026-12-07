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
    const screen = sel(n, 'kaynak') === 1;
    const md = navigator.mediaDevices;
    if (screen && !md?.getDisplayMedia) {
      ui.toast(t('toast.screen_fail'), null, null, 5200);
      return;
    }
    if (!md?.getUserMedia) throw new Error('no getUserMedia');
    // ekran / pencere / sekme yakalama (kullanıcı tarayıcının kendi penceresinden seçer) ya da kamera
    const st = screen
      ? await md.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: false })
      : await md.getUserMedia({
          video: { facingMode: sel(n, 'yon') ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
    // paylaşım tarayıcıdan durdurulursa düğme yeniden "Başlat" olur
    st.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (c.stream === st) {
        stop(c);
        ui.renderPanel();
      }
    });
    const v = c.vid ?? (c.vid = document.createElement('video'));
    v.muted = true;
    v.playsInline = true;
    v.srcObject = st;
    c.stream = st;
    await v.play();
    ui.renderPanel();
  } catch {
    ui.toast(t(sel(n, 'kaynak') === 1 ? 'toast.screen_fail' : 'toast.cam_fail'), null, null, 5200);
  }
}

export const camera: NodeDef = {
  key: 'kamera',
  cat: 'src',
  ab: 'Km',
  ins: [],
  out: 'img',
  ps: [S('kaynak', 2), A('bas'), S('yon', 2, 0, (p) => Number(p.kaynak) === 0), S('fit', 2), B('ayna', 1)],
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
    if (k === 'kaynak') n.p.ayna = sel(n, 'kaynak') === 1 ? 0 : 1; // ekran yazısı aynalanmasın
    if ((k === 'yon' || k === 'kaynak') && cam(rt).stream) void start(n, rt);
  },
  dispose(rt) {
    const c = cam(rt);
    stop(c);
    if (c.vid) c.vid.srcObject = null;
    if (c.mtex) gl.deleteTexture(c.mtex);
    c.mtex = null;
  },
};
