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

export interface StepOpts {
  fps: number;
  sec: number;
  fromStart: boolean;
  progress(done: number, total: number): void;
  cancelled(): boolean;
}

/**
 * Ortak kare kare döngü (PNG dizisi ve MP4): her kare sabit zaman adımıyla çizilir, each() aynı görevde
 * çağrılır (WebGL çizim tamponu henüz silinmemiştir). after() medya saati kapanmadan önce çalışır (ses kesiti).
 * Çizilen kare sayısını döndürür.
 */
export async function stepFrames(
  o: StepOpts,
  each: (i: number, canvas: HTMLCanvasElement) => Promise<void> | void,
  after?: (frames: number) => Promise<void>,
): Promise<number> {
  const glc = $<HTMLCanvasElement>('#glc');
  const out = G.nodes.find((n) => n.type === 'cikis')?.id ?? null;
  const total = Math.max(1, Math.round(o.sec * o.fps));
  const dt = 1 / o.fps;
  S.offline = true;
  S.exporting = true;
  S.playing = true;
  if (o.fromStart) {
    S.time = 0;
    S.timeW = 0;
    rewindAudio();
  }
  const t0 = S.time;
  let done = 0;
  try {
    await clockBegin();
    for (let i = 0; i < total; i++) {
      if (o.cancelled()) break;
      await clockSeek(i * dt);
      S.time = t0 + i * dt;
      S.timeW = S.time % 1000;
      S.dt = dt;
      S.frame++;
      S.viewTarget = out;
      computeNeeded();
      evaluate();
      drawViewer();
      await each(i, glc);
      done = i + 1;
      o.progress(done, total);
      await nextTask();
    }
    if (after && !o.cancelled()) await after(done);
  } finally {
    clockEnd();
    S.offline = false;
  }
  return done;
}

/** Test kancası: zamanı sabit adımla bir kare ilerletir ve çizer (dışa aktarmadaki gibi; döngü durur). */
export function stepOnce(dt: number): void {
  S.offline = true;
  S.playing = true;
  S.time += dt;
  S.timeW = S.time % 1000;
  S.dt = dt;
  S.frame++;
  computeNeeded();
  evaluate();
  drawViewer();
}

/** Döngülü müzik izinden çizilen süre kadar kesit (yoksa null). Medya saati açıkken çağrılmalı. */
export function audioSlice(sec: number): { chs: Float32Array[]; rate: number } | null {
  const tr = clockTrack();
  if (!tr) return null;
  const b = tr.buffer;
  const chs = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c));
  return { chs: sliceLoop(chs, b.sampleRate, tr.t0, sec), rate: b.sampleRate };
}

export async function renderFrames(job: FrameJob): Promise<FrameResult> {
  const queue: [string, Promise<Blob>][] = [];
  const flushOne = async () => {
    const item = queue.shift();
    if (item) await job.write(item[0], await item[1]);
  };
  let audioRate: number | null = null;
  const dt = 1 / job.fps;
  try {
    const frames = await stepFrames(
      job,
      async (i, c) => {
        queue.push([frameName(i), snapshot(c)]); // aynı görevde: çizim tamponu henüz silinmedi
        if (queue.length >= PIPELINE) await flushOne();
      },
      async (done) => {
        while (queue.length) await flushOne();
        const a = job.audio ? audioSlice(done * dt) : null;
        if (a) {
          await job.write('ses.wav', new Blob([encodeWav(a.chs, a.rate)], { type: 'audio/wav' }));
          audioRate = a.rate;
        }
      },
    );
    while (queue.length) await flushOne();
    return { frames, audioRate };
  } finally {
    queue.length = 0;
  }
}
