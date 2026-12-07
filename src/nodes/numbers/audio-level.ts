import type { GraphNode, NodeDef, Runtime } from '../../core/types';
import { clamp } from '../../core/math';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, F, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import {
  audioCtx,
  onRewind,
  onTransport,
  overrideAnalyser,
  readFreq,
  routeToOutput,
  setLive,
  setNodeAnalyser,
  transportNow,
  unroute,
} from '../../core/audio-bus';
import { addClocked } from '../../core/media-clock';
import { OfflineAnalyser, windowAt } from '../../core/fft';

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
  /** kare kare çizim: çözülmüş ses, başlangıç saniyesi, şimdiki saniye */
  pcm: { url: string; buf: AudioBuffer } | null;
  clk: (() => void) | null;
  /** oynat / duraklat ve hız bildirimi */
  tp: (() => void) | null;
  offT0: number;
  offT: number;
  offOn: boolean;
  /** modül kimliği (düğüm başına çözümleyici kaydı) */
  nid: string;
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
    pcm: null,
    clk: null,
    tp: null,
    offT0: 0,
    offT: 0,
    offOn: false,
    nid: '',
  }));

async function decode(s: AudioState): Promise<AudioBuffer | null> {
  if (!s.url || !s.ac) return null;
  if (s.pcm?.url === s.url) return s.pcm.buf;
  const data = await (await fetch(s.url)).arrayBuffer();
  const buf = await s.ac.decodeAudioData(data);
  s.pcm = { url: s.url, buf };
  return buf;
}

/**
 * Kare kare dışa aktarma: müzik duraklatılır; Ses ve Spektrum modülleri her karede çözülmüş sesin
 * o anına ait çözümlemeyi okur. Böylece sese tepki, çizim hızından bağımsız ve kayıtla birebir aynı olur.
 */
function clocked(s: AudioState): () => void {
  let oa: OfflineAnalyser | null = null;
  let win = new Float32Array(1024);
  let fb = new Uint8Array(512);
  let wb = new Uint8Array(1024);
  let at = Number.NaN;
  return addClocked({
    async begin() {
      if (!s.live || !s.au || !s.an || s.stream) return; // mikrofon canlıdır, sarılamaz
      const buf = await decode(s);
      if (!buf) return;
      s.au.pause();
      s.offT0 = s.offT = s.au.currentTime;
      const an = s.an;
      oa = new OfflineAnalyser(an.fftSize, an.smoothingTimeConstant, an.minDecibels, an.maxDecibels);
      win = new Float32Array(an.fftSize);
      fb = new Uint8Array(an.frequencyBinCount);
      wb = new Uint8Array(an.fftSize);
      at = Number.NaN;
      const chs = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
      overrideAnalyser(an, (freq, wave) => {
        if (at !== s.offT && oa) {
          at = s.offT;
          windowAt(chs, buf.sampleRate, s.offT, win);
          oa.analyse(win, fb, wb);
        }
        if (freq) freq.set(fb.subarray(0, freq.length));
        if (wave) wave.set(wb.subarray(0, wave.length));
      });
      s.offOn = true;
    },
    seek(elapsed) {
      s.offT = s.offT0 + elapsed;
      return Promise.resolve();
    },
    end() {
      if (!s.offOn) return;
      s.offOn = false;
      if (s.an) overrideAnalyser(s.an, null);
      if (s.au && s.live) {
        const d = s.au.duration;
        if (d > 0) s.au.currentTime = s.offT % d;
        void s.au.play().catch(() => {});
      }
    },
    track() {
      return s.offOn && s.pcm ? { buffer: s.pcm.buf, t0: s.offT0 } : null;
    },
    hasTrack() {
      return s.live && !s.stream && !!s.url;
    },
  });
}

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
  if (s.nid) setNodeAnalyser(s.nid, null);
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
      s.au.playbackRate = transportNow().rate;
      await s.au.play();
      setLive(s, true);
    }
    s.live = true;
    s.nid = n.id;
    setNodeAnalyser(n.id, s.an);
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
      readFreq(s.an, s.buf);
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
    s.clk ??= clocked(s);
    // proje duraklayınca müzik de durur; yavaş oynatmada müzik de yavaşlar (perde korunur)
    s.tp ??= onTransport((tp) => {
      const au = s.au;
      if (!au || !s.live || s.offOn || s.stream) return;
      au.playbackRate = tp.rate;
      if (tp.step) {
        const d = au.duration;
        if (d > 0) au.currentTime = (((au.currentTime + tp.step) % d) + d) % d;
      }
      if (tp.playing) void au.play().catch(() => {});
      else au.pause();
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
    s.clk?.();
    s.clk = null;
    s.tp?.();
    s.tp = null;
    s.pcm = null;
    if (s.msrc) unroute(s.msrc);
    s.src?.disconnect();
    s.an?.disconnect();
    s.msrc = null;
    s.ac = null; // ortak bağlam kapatılmaz
  },
};
