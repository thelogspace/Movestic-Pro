import type { NodeDef, Runtime } from '../../core/types';
import { gl } from '../../core/gl/context';
import { prog, u1 } from '../../core/gl/program';
import { uploadImage } from '../../core/gl/target';
import { invalidate } from '../../core/state';
import { ui } from '../../core/bus';
import { A, B, S } from '../../graph/params';
import { pass, tgt } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { Link } from '../../net/rtc-link';
import { openHostPair } from '../../net/rtc-ui';

/**
 * Uzak Görüntü: başka bir cihazın (telefon, tablet, başka bir bilgisayardaki ilmek) kamerasını ya da ilmek
 * çıkışını aynı yerel ağ üzerinden doğrudan alır (WebRTC, sunucusuz; eşleme QR kodla). Görüntü yalnız iki cihaz
 * arasında gider, hiçbir yere kaydedilmez.
 */
interface RemoteState {
  link: Link | null;
  vid: HTMLVideoElement | null;
  mtex: WebGLTexture | null;
  ma: number;
}
const st = (rt: Runtime) => local<RemoteState>(rt, () => ({ link: null, vid: null, mtex: null, ma: 16 / 9 }));

function attach(s: RemoteState, ms: MediaStream | null): void {
  if (!ms) {
    if (s.vid) s.vid.srcObject = null;
    invalidate();
    return;
  }
  const v = s.vid ?? (s.vid = document.createElement('video'));
  v.muted = true;
  v.playsInline = true;
  v.srcObject = ms;
  // ilk kare gelince (ve boyut değişince) çizim döngüsü uyansın; sonra her karede run kendisi ister
  v.onloadeddata = () => invalidate();
  v.onresize = () => invalidate();
  void v.play().then(invalidate, () => undefined);
  invalidate();
}

function stop(s: RemoteState): void {
  s.link?.close();
  s.link = null;
  attach(s, null);
}

export const remote: NodeDef = {
  key: 'uzak',
  cat: 'src',
  ab: 'Uz',
  ins: [],
  out: 'img',
  isNew: true,
  ps: [A('esle', undefined, 'phone'), S('fit', 2), B('ayna', 0)],
  hint: 'hint.remote',
  run(n, rt) {
    const s = st(rt);
    const v = s.vid;
    if (v && v.srcObject && v.readyState >= 2 && v.videoWidth) {
      s.mtex = uploadImage(s.mtex, v);
      s.ma = v.videoWidth / v.videoHeight || 16 / 9;
      invalidate();
    }
    if (!s.mtex) {
      rt.out = null;
      return;
    }
    const tg = tgt(rt, 'o');
    pass(prog('_media'), tg, n, [s.mtex], (pg) => u1(pg, 'uMA', s.ma));
    rt.out = tg.tex;
  },
  act(_n, rt) {
    const s = st(rt);
    if (s.link && (s.link.state === 'open' || s.link.state === 'connecting')) {
      stop(s);
      ui.renderPanel();
      return;
    }
    s.link?.close();
    const link = new Link('host');
    s.link = link;
    link.onStream = (ms) => attach(s, ms);
    void openHostPair(link, () => {
      // eşleme penceresi kapanınca: bağlanmadıysa yarım bağlantı bırakılmaz
      if (
        s.link === link &&
        link.state !== 'open' &&
        link.state !== 'connecting' &&
        !document.querySelector('#rtc:not([hidden])')
      ) {
        link.close(false);
        s.link = null;
      }
      ui.renderPanel();
    });
  },
  actLabel: (_n, rt) => {
    const l = st(rt).link;
    return l && (l.state === 'open' || l.state === 'connecting') ? 'nodes.uzak.act_stop' : 'nodes.uzak.act_start';
  },
  dispose(rt) {
    const s = st(rt);
    stop(s);
    if (s.mtex) gl.deleteTexture(s.mtex);
    s.mtex = null;
  },
};
