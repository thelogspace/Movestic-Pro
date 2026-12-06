import type { GraphNode, NodeDef, Runtime } from '../../core/types';
import { clamp } from '../../core/math';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, F, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { audioCtx, onRewind, routeToOutput, setAnalyser, setLive, unroute } from '../../core/audio-bus';

interface AudioState {
  ac: AudioContext | null;
  an: AnalyserNode | null;
  buf: Uint8Array<ArrayBuffer> | null;
  au: HTMLAudioElement | null;
  url: string | null;
  msrc: MediaElementAudioSourceNode | null;
  src: MediaStreamAudioSourceNode | null;
  stream: MediaStream | null;
  live: boolean;
  v: number;
  off: (() => void) | null;
}
const st = (rt: Runtime) =>
  local<AudioState>(rt, () => ({
    ac: null,
    an: null,
    buf: null,
    au: null,
    url: null,
    msrc: null,
    src: null,
    stream: null,
    live: false,
    v: 0,
    off: null,
  }));

/** Frekans bantları (FFT kutu aralığı): genel, bas, orta, tiz */
const BANDS: readonly (readonly [number, number])[] = [
  [1, 300],
  [1, 6],
  [6, 60],
  [60, 300],
];

function stop(s: AudioState): void {
  s.live = false;
  setLive(s, false);
  setAnalyser(s, null);
  s.au?.pause();
  if (s.stream) s.stream.getTracks().forEach((tr) => tr.stop());
  s.stream = null;
}

async function start(n: GraphNode, rt: Runtime): Promise<void> {
  const s = st(rt);
  try {
    s.ac ??= audioCtx();
    if (!s.ac) throw new Error('no WebAudio');
    if (s.ac.state === 'suspended') await s.ac.resume();
    if (!s.an) {
      s.an = s.ac.createAnalyser();
      s.an.fftSize = 1024;
      s.an.smoothingTimeConstant = 0.6;
      s.buf = new Uint8Array(s.an.frequencyBinCount);
    }
    if (sel(n, 'kaynak') === 0) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('mic');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.src?.disconnect();
      s.stream = stream;
      s.src = s.ac.createMediaStreamSource(stream);
      s.src.connect(s.an);
    } else {
      if (!s.au?.src) {
        ui.toast(t('toast.pick_audio'));
        return;
      }
      if (!s.msrc) {
        s.msrc = s.ac.createMediaElementSource(s.au);
        s.msrc.connect(s.an);
        routeToOutput(s.msrc); // hoparlör + kayıt
      }
      await s.au.play();
      setLive(s, true);
    }
    s.live = true;
    setAnalyser(s, s.an);
    ui.renderPanel();
  } catch {
    ui.toast(t(sel(n, 'kaynak') === 0 ? 'toast.mic_fail' : 'toast.audio_fail'), null, null, 5200);
  }
}

export const audioLevel: NodeDef = {
  key: 'ses',
  cat: 'num',
  ab: 'Ss',
  ins: [],
  out: 'num',
  ps: [S('kaynak', 2), F('dosya', 'audio/*'), A('bas'), S('bant', 4), N('kaz', 0, 6, 2), N('yum', 0, 0.98, 0.7)],
  hint: 'hint.audio',
  num(n, rt) {
    const s = st(rt);
    let lv = 0;
    if (s.live && s.an && s.buf) {
      s.an.getByteFrequencyData(s.buf);
      const [a, b] = BANDS[sel(n, 'bant')] ?? [1, 300];
      let sum = 0;
      for (let i = a; i < b; i++) sum += s.buf[i] ?? 0;
      lv = clamp((sum / (b - a) / 255) * P(n, 'kaz'), 0, 1);
    }
    const k = P(n, 'yum');
    s.v = s.v * k + lv * (1 - k);
    return s.v;
  },
  act(n, rt) {
    const s = st(rt);
    if (s.live) {
      stop(s);
      ui.renderPanel();
    } else void start(n, rt);
  },
  actLabel: (_n, rt) => (st(rt).live ? 'nodes.ses.act_stop' : 'nodes.ses.act_start'),
  onFile(n, rt, f) {
    const s = st(rt);
    if (s.url) URL.revokeObjectURL(s.url);
    s.url = URL.createObjectURL(f);
    rt.fname = f.name;
    s.off ??= onRewind(() => {
      if (s.au && s.live) s.au.currentTime = 0;
    });
    const a = (s.au ??= new Audio());
    a.src = s.url;
    a.loop = true;
    n.p.kaynak = 1;
    void start(n, rt);
  },
  onParam(_n, rt, k) {
    const s = st(rt);
    if (k === 'kaynak' && s.live) {
      stop(s);
      ui.renderPanel();
    }
  },
  dispose(rt) {
    const s = st(rt);
    stop(s);
    if (s.url) URL.revokeObjectURL(s.url);
    s.off?.();
    s.off = null;
    if (s.msrc) unroute(s.msrc);
    s.src?.disconnect();
    s.an?.disconnect();
    s.msrc = null;
    s.ac = null; // ortak bağlam kapatılmaz
  },
};
