import { avcCodecs } from './export-plan';
import { audioSlice, stepFrames, type StepOpts } from './frames';
import { aacConfig, muxMp4, type AudioSample, type Mp4Input, type VideoSample } from './mp4-mux';

/**
 * Kare kare MP4: her kare çizildikten hemen sonra tarayıcının kendi H.264 kodlayıcısına (WebCodecs) verilir;
 * müzik izi AAC'ye (yoksa Opus'a) kodlanır ve iki iz kendi MP4 paketleyicimizle tek dosyada birleşir.
 * Gerçek zamandan bağımsızdır: yavaş cihazda da akıcı sonuç verir. Sunucu ya da dış kütüphane yok.
 */
export interface Mp4Job extends StepOpts {
  audio: boolean;
  /** bit/sn */
  videoBitrate: number;
  audioBitrate: number;
}
export interface Mp4Result {
  blob: Blob;
  frames: number;
  audio: 'aac' | 'opus' | null;
}

export const canMp4 = (): boolean =>
  typeof window !== 'undefined' && typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

const u8 = (b: AllowSharedBufferSource): Uint8Array =>
  b instanceof ArrayBuffer
    ? new Uint8Array(b.slice(0))
    : new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);

/** Cihazın desteklediği ilk H.264 yapılandırması (yoksa null). */
export async function videoConfig(
  w: number,
  h: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (!canMp4()) return null;
  // önce ekran kartının donanım kodlayıcısı (hızlı), yoksa tarayıcının seçtiği
  for (const hw of ['prefer-hardware', 'no-preference'] as const)
    for (const codec of avcCodecs(w, h, fps)) {
      const c: VideoEncoderConfig = {
        hardwareAcceleration: hw,
        codec,
        width: w,
        height: h,
        bitrate,
        framerate: fps,
        bitrateMode: 'variable',
        latencyMode: 'quality',
        avc: { format: 'avc' },
      };
      try {
        const r = await VideoEncoder.isConfigSupported(c);
        if (r.supported) return { ...c, ...r.config, avc: { format: 'avc' } };
      } catch {
        /* sıradaki profil */
      }
    }
  return null;
}

async function audioConfig(
  rate: number,
  ch: number,
  bitrate: number,
): Promise<{ kind: 'aac' | 'opus'; cfg: AudioEncoderConfig } | null> {
  if (typeof AudioEncoder !== 'function') return null;
  const tries: ['aac' | 'opus', AudioEncoderConfig][] = [
    ['aac', { codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: ch, bitrate }],
    ['opus', { codec: 'opus', sampleRate: rate, numberOfChannels: ch, bitrate: Math.min(bitrate, 256000) }],
  ];
  for (const [kind, cfg] of tries) {
    try {
      if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { kind, cfg };
    } catch {
      /* sıradaki */
    }
  }
  return null;
}

/** Kodlayıcı kuyruğu dolunca biraz bekler (bellek şişmesin). */
function drain(q: () => number, el: EventTarget, max: number): Promise<void> {
  if (q() <= max) return Promise.resolve();
  return new Promise((res) => {
    const f = () => {
      if (q() > max) return;
      el.removeEventListener('dequeue', f);
      clearInterval(iv);
      res();
    };
    el.addEventListener('dequeue', f);
    const iv = setInterval(f, 20);
  });
}

async function encodeAudio(
  chs: Float32Array[],
  rate: number,
  bitrate: number,
): Promise<NonNullable<Mp4Input['audio']> | null> {
  const nch = chs.length;
  const n = chs[0]?.length ?? 0;
  const ac = n ? await audioConfig(rate, nch, bitrate) : null;
  if (!ac) return null;
  const samples: AudioSample[] = [];
  let config: Uint8Array | null = null;
  let err: unknown = null;
  const ts = ac.kind === 'opus' ? 48000 : rate;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength);
      chunk.copyTo(d);
      const frames = chunk.duration ? Math.round((chunk.duration * ts) / 1e6) : ac.kind === 'opus' ? 960 : 1024;
      samples.push({ data: d, frames });
      const desc = meta?.decoderConfig?.description;
      if (desc && !config) config = u8(desc);
    },
    error: (e) => (err = e),
  });
  enc.configure(ac.cfg);
  const BLOCK = 4096;
  for (let off = 0; off < n; off += BLOCK) {
    const len = Math.min(BLOCK, n - off);
    const buf = new Float32Array(len * nch);
    chs.forEach((c, i) => buf.set(c.subarray(off, off + len), i * len));
    const ad = new AudioData({
      format: 'f32-planar',
      sampleRate: rate,
      numberOfFrames: len,
      numberOfChannels: nch,
      timestamp: Math.round((off / rate) * 1e6),
      data: buf,
    });
    enc.encode(ad);
    ad.close();
    await drain(() => enc.encodeQueueSize, enc, 8);
  }
  await enc.flush();
  enc.close();
  if (err) throw err instanceof Error ? err : new Error('audio');
  const cfg: Uint8Array = config ?? aacConfig(rate, nch);
  // Opus: OpusHead içinde ön atlama (bayt 10, küçük uçlu)
  const preSkip = ac.kind === 'opus' && cfg.length >= 12 ? (cfg[10] ?? 0) | ((cfg[11] ?? 0) << 8) : undefined;
  return { codec: ac.kind, sampleRate: rate, channels: nch, config: cfg, preSkip, bitrate, samples };
}

/** Kareleri çizer, kodlar, paketler. Hata ya da desteklenmeyen biçimde Error('mp4-…') fırlatır. */
export async function renderMp4(job: Mp4Job, w: number, h: number): Promise<Mp4Result | null> {
  const vc = await videoConfig(w, h, job.fps, job.videoBitrate);
  if (!vc) throw new Error('mp4-video');
  const samples: VideoSample[] = [];
  let avcC: Uint8Array | null = null;
  let err: unknown = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength);
      chunk.copyTo(d);
      samples.push({ data: d, pts: chunk.timestamp, key: chunk.type === 'key' });
      const desc = meta?.decoderConfig?.description;
      if (desc && !avcC) avcC = u8(desc);
    },
    error: (e) => (err = e),
  });
  enc.configure(vc);
  const dur = 1e6 / job.fps;
  const gop = Math.max(1, Math.round(job.fps * 2)); // 2 sn'de bir anahtar kare: kurguda rahat atlanır
  let audio: Mp4Result['audio'] = null;
  let track: NonNullable<Mp4Input['audio']> | null = null;
  let pcm: { chs: Float32Array[]; rate: number } | null = null;
  try {
    const frames = await stepFrames(
      job,
      async (i, c) => {
        if (err) throw err instanceof Error ? err : new Error('mp4-encode');
        const vf = new VideoFrame(c, { timestamp: Math.round(i * dur), duration: Math.round(dur) });
        enc.encode(vf, { keyFrame: i % gop === 0 });
        vf.close();
        await drain(() => enc.encodeQueueSize, enc, 4);
      },
      // ses kesiti medya saati kapanmadan alınır; kodlama döngüden sonra
      (done) => {
        pcm = job.audio ? audioSlice(done / job.fps) : null;
        return Promise.resolve();
      },
    );
    await enc.flush();
    if (err) throw err instanceof Error ? err : new Error('mp4-encode');
    if (job.cancelled() || !samples.length) return null;
    const p = pcm as { chs: Float32Array[]; rate: number } | null;
    if (p) {
      try {
        track = await encodeAudio(p.chs, p.rate, job.audioBitrate);
        audio = track?.codec ?? null;
      } catch {
        track = null; // ses kodlanamadı: video yine de teslim edilir
      }
    }
    const desc: Uint8Array | null = avcC;
    if (!desc) throw new Error('mp4-encode');
    const parts = muxMp4({
      video: { width: w, height: h, fps: job.fps, avcC: desc, samples },
      ...(track ? { audio: track } : {}),
    });
    return { blob: new Blob(parts as BlobPart[], { type: 'video/mp4' }), frames, audio };
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
}
