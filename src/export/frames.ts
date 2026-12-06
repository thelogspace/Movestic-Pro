import { $ } from '../core/dom';
import { G, S } from '../core/state';
import { rewindAudio } from '../core/audio-bus';
import { clockBegin, clockEnd, clockSeek, clockTrack } from '../core/media-clock';
import { computeNeeded, evaluate } from '../graph/evaluate';
import { drawViewer } from '../viewer/viewer';
import { frameName } from './export-plan';
import { encodeWav, sliceLoop } from './wav';

/**
 * Kare kare (çevrimdışı) çizim: zaman sabit adımlarla ilerler, her kare çizilip kayıpsız PNG olarak yazılır.
 * Çizim gerçek zamandan yavaş da olsa sonuç akıcıdır; parçacıklar ve geri besleme her seferinde aynı adımla çalışır.
 * Videolar ve müzik her karede proje zamanına sarılır; sese tepki çözülmüş sesten hesaplanır.
 */
export interface FrameJob {
  fps: number;
  sec: number;
  fromStart: boolean;
  audio: boolean;
  /** Dosyaları sırayla yazar (klasör ya da ZIP). */
  write(name: string, blob: Blob): Promise<void>;
  progress(done: number, total: number): void;
  cancelled(): boolean;
}

export interface FrameResult {
  frames: number;
  audioRate: number | null;
}

/** Tarayıcı zamanlayıcıları arka planda kısıtlanır; mesaj kanalı kısıtlanmaz. */
const nextTask = (): Promise<void> =>
  new Promise((r) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => r();
    ch.port2.postMessage(0);
  });

/** Tuvalin o anki görüntüsünü PNG'ye çevirir. Görüntü çağrı anında alınır; kodlama arkada sürer. */
function snapshot(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
}

/** Aynı anda kodlanan en çok kare (bellek / hız dengesi). */
const PIPELINE = 3;

export async function renderFrames(job: FrameJob): Promise<FrameResult> {
  const glc = $<HTMLCanvasElement>('#glc');
  const out = G.nodes.find((n) => n.type === 'cikis')?.id ?? null;
  const total = Math.max(1, Math.round(job.sec * job.fps));
  const dt = 1 / job.fps;
  S.offline = true;
  S.exporting = true;
  S.playing = true;
  if (job.fromStart) {
    S.time = 0;
    S.timeW = 0;
    rewindAudio();
  }
  const t0 = S.time;
  const queue: [string, Promise<Blob>][] = [];
  const flushOne = async () => {
    const item = queue.shift();
    if (item) await job.write(item[0], await item[1]);
  };
  let done = 0;
  let audioRate: number | null = null;
  try {
    await clockBegin();
    for (let i = 0; i < total; i++) {
      if (job.cancelled()) break;
      await clockSeek(i * dt);
      S.time = t0 + i * dt;
      S.timeW = S.time % 1000;
      S.dt = dt;
      S.frame++;
      S.viewTarget = out;
      computeNeeded();
      evaluate();
      drawViewer();
      queue.push([frameName(i), snapshot(glc)]); // aynı görevde: çizim tamponu henüz silinmedi
      if (queue.length >= PIPELINE) await flushOne();
      done = i + 1;
      job.progress(done, total);
      await nextTask();
    }
    while (queue.length) await flushOne();
    const tr = job.audio && !job.cancelled() ? clockTrack() : null;
    if (tr) {
      const b = tr.buffer;
      const chs = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c));
      const wav = encodeWav(sliceLoop(chs, b.sampleRate, tr.t0, done * dt), b.sampleRate);
      await job.write('ses.wav', new Blob([wav], { type: 'audio/wav' }));
      audioRate = b.sampleRate;
    }
  } finally {
    queue.length = 0;
    clockEnd();
    S.offline = false;
  }
  return { frames: done, audioRate };
}
