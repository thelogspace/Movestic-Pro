/**
 * Dışa aktarma kuralları ve sınırları. Saf fonksiyonlar (test edilir); tarayıcıya dokunmaz.
 */
export const EXPORT_LIMITS = {
  /** saniye */
  minSec: 1,
  maxSec: 60,
  /** hazır süreler (sn) */
  durations: [5, 10, 15, 30, 60] as const,
  fps: [30, 60] as const,
  /** kare kare (kayıpsız) çıktı: sinema/yayın kare hızları */
  frameFps: [24, 25, 30, 50, 60] as const,
  /** kalite indeksleri: 360p … 1080p (core/state QUALITY) */
  maxQ: 3,
  /** kare kare çıktı 4K'ya kadar (cihaz izin verirse) */
  maxFrameQ: 5,
  /** hızlı kayıt (önizleme düğmesi) en çok bu kadar sürer */
  quickMaxSec: 60,
} as const;

/** 0: gerçek zamanlı video (MP4/WebM)   1: kare kare PNG dizisi (kayıpsız) */
export type ExportMode = 0 | 1;
/** Kare kare hedefi — 0: seçilen klasöre yaz   1: ZIP indir */
export type FrameDest = 0 | 1;

export interface ExportSettings {
  mode: ExportMode;
  dest: FrameDest;
  sec: number;
  /** QUALITY indeksi */
  q: number;
  fps: number;
  /** yüksek bit hızı */
  hq: boolean;
  audio: boolean;
  /** zamanı ve sesi baştan başlat */
  fromStart: boolean;
}

export const DEFAULT_EXPORT: ExportSettings = {
  mode: 0,
  dest: 0,
  sec: 10,
  q: 2,
  fps: 30,
  hq: true,
  audio: true,
  fromStart: true,
};

const clampInt = (v: unknown, lo: number, hi: number, fb: number): number => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fb;
};

/** Dışarıdan gelen ayarları sınırların içine çeker. maxFrameQ: cihazın kare kare çıktıda izin verdiği en yüksek kalite. */
export function clampSettings(
  s: Partial<ExportSettings> | null | undefined,
  maxFrameQ: number = EXPORT_LIMITS.maxFrameQ,
): ExportSettings {
  const d = DEFAULT_EXPORT;
  const mode: ExportMode = s?.mode === 1 ? 1 : 0;
  const rates: readonly number[] = mode === 1 ? EXPORT_LIMITS.frameFps : EXPORT_LIMITS.fps;
  const fps = rates.includes(Number(s?.fps)) ? Number(s?.fps) : d.fps;
  return {
    mode,
    dest: s?.dest === 1 ? 1 : 0,
    sec: clampInt(s?.sec, EXPORT_LIMITS.minSec, EXPORT_LIMITS.maxSec, d.sec),
    q: clampInt(s?.q, 0, mode === 1 ? Math.min(maxFrameQ, EXPORT_LIMITS.maxFrameQ) : EXPORT_LIMITS.maxQ, d.q),
    fps,
    hq: s?.hq ?? d.hq,
    audio: s?.audio ?? d.audio,
    fromStart: s?.fromStart ?? d.fromStart,
  };
}

/** Video bit hızı (bit/sn): piksel × fps × bit/piksel, makul aralıkta. */
export function videoBitrate(w: number, h: number, fps: number, hq: boolean): number {
  const bpp = hq ? 0.16 : 0.08;
  return Math.round(Math.min(30e6, Math.max(1.5e6, w * h * fps * bpp)));
}
export const AUDIO_BITRATE = 160_000;

/** Tahmini dosya boyutu (bayt). Kare kare: PNG kabaca piksel başına ~1.4 bayt (içeriğe göre çok değişir). */
export function estimateBytes(s: ExportSettings, w: number, h: number): number {
  if (s.mode === 1) return Math.round(frameCount(s) * w * h * 1.4 + (s.audio ? s.sec * 48000 * 4 : 0));
  const bits = (videoBitrate(w, h, s.fps, s.hq) + (s.audio ? AUDIO_BITRATE : 0)) * s.sec;
  return Math.round(bits / 8);
}

export function formatBytes(b: number): string {
  if (b >= 1e9) return (b / 1e9).toFixed(1) + ' GB';
  if (b >= 1e6) return (b / 1e6).toFixed(1) + ' MB';
  return Math.max(1, Math.round(b / 1e3)) + ' KB';
}

const WITH_AUDIO = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
];
const VIDEO_ONLY = [
  'video/mp4;codecs=avc1.42E01F',
  'video/mp4;codecs=avc1',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
];

/** Tarayıcının desteklediği ilk biçim (MP4 öncelikli). Hiçbiri yoksa mime boş: tarayıcı varsayılanı. */
export function pickMime(
  isSupported: (type: string) => boolean,
  audio: boolean,
): { mime: string; ext: 'mp4' | 'webm' } {
  for (const m of audio ? WITH_AUDIO : VIDEO_ONLY) {
    let ok: boolean;
    try {
      ok = isSupported(m);
    } catch {
      ok = false;
    }
    if (ok) return { mime: m, ext: m.includes('mp4') ? 'mp4' : 'webm' };
  }
  return { mime: '', ext: 'webm' };
}

const pad = (n: number) => String(n).padStart(2, '0');
export function exportFileName(d: Date, ext: string, w: number, h: number, sec: number): string {
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `ilmek-${stamp}-${w}x${h}-${sec}s.${ext}`;
}

/** İlerleme 0..1 ve kalan saniye (duvar saatine göre). */
export function progressAt(elapsedMs: number, sec: number): { p: number; left: number } {
  const total = Math.max(sec, 0.001) * 1000;
  const p = Math.min(1, Math.max(0, elapsedMs / total));
  return { p, left: Math.max(0, Math.ceil((total - elapsedMs) / 1000)) };
}

/** Kare kare çıktıdaki kare sayısı. */
export const frameCount = (s: Pick<ExportSettings, 'sec' | 'fps'>): number => Math.round(s.sec * s.fps);

/** Kare dosya adı: kare_00000.png … (kurgu programları sıralı diziyi tanır). */
export const frameName = (i: number): string => `kare_${String(i).padStart(5, '0')}.png`;

/** Kare kare klasör / ZIP adı. */
export function framesFolderName(d: Date, w: number, h: number, fps: number): string {
  return exportFileName(d, '', w, h, 0).replace(/-0s\.$/, '') + `-${fps}fps-png`;
}
