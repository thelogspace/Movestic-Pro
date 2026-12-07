import { recordTrack } from '../core/audio-bus';
import { pickMime } from './export-plan';

/**
 * Tuval + ortak ses yolu → MediaRecorder. Tarayıcının kendi API'si; kodlayıcı ya da sunucu yok.
 */
export interface Capture {
  readonly mime: string;
  readonly ext: 'mp4' | 'webm';
  readonly hasAudio: boolean;
  /** kaydı bitirir, dosyayı döndürür */
  stop(): Promise<Blob>;
  /** kaydı atar */
  cancel(): void;
}

export const canRecord = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.MediaRecorder === 'function' &&
  typeof HTMLCanvasElement.prototype.captureStream === 'function';

export function startCapture(
  canvas: HTMLCanvasElement,
  opts: { fps: number; bitrate: number; audioBitrate?: number; audio: boolean },
): Capture | null {
  if (!canRecord()) return null;
  const stream = canvas.captureStream(opts.fps);
  const at = opts.audio ? recordTrack() : null;
  if (at) stream.addTrack(at);
  const { mime, ext } = pickMime((x) => MediaRecorder.isTypeSupported(x), !!at);
  let r: MediaRecorder;
  try {
    r = new MediaRecorder(stream, {
      ...(mime ? { mimeType: mime } : {}),
      videoBitsPerSecond: opts.bitrate,
      ...(at ? { audioBitsPerSecond: opts.audioBitrate ?? 192_000 } : {}),
    });
  } catch {
    stream.getVideoTracks().forEach((tr) => tr.stop());
    return null;
  }
  const chunks: Blob[] = [];
  r.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const end = () => stream.getVideoTracks().forEach((tr) => tr.stop()); // ses izi ortak: durdurulmaz
  r.start(250);
  const type = () => r.mimeType || mime || 'video/webm';
  return {
    mime: mime || 'video/webm',
    ext: type().includes('mp4') ? 'mp4' : ext,
    hasAudio: !!at,
    stop: () =>
      new Promise<Blob>((resolve) => {
        r.onstop = () => {
          end();
          resolve(new Blob(chunks, { type: type() }));
        };
        if (r.state === 'inactive') r.onstop(new Event('stop'));
        else r.stop();
      }),
    cancel() {
      r.onstop = end;
      if (r.state !== 'inactive') r.stop();
      chunks.length = 0;
    },
  };
}
