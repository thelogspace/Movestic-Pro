/**
 * Ortak ses yolu. Bütün ses kaynakları (Ses modülündeki müzik, videoların sesi) tek AudioContext'ten geçer:
 * hem hoparlöre hem de kayıt hedefine bağlanır. Böylece video kaydı ve dışa aktarma sesi de alır.
 * Tarayıcının kendi Web Audio API'si; dış kütüphane yok.
 */
let ctx: AudioContext | null = null;
let recDest: MediaStreamAudioDestinationNode | null = null;
let mix: GainNode | null = null;
const routed = new Set<AudioNode>();

/** Çalan kaynaklar (kayıt penceresi "ses var mı" diye sorar) ve başa sarma geri çağrıları. */
const live = new Set<object>();
const rewinders = new Set<() => void>();

export function audioCtx(): AudioContext | null {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' ? window.AudioContext : undefined;
  if (!AC) return null;
  ctx = new AC();
  mix = ctx.createGain();
  mix.connect(ctx.destination);
  return ctx;
}

/** Kaynağı hoparlöre ve kayda bağlar. */
export function routeToOutput(node: AudioNode): void {
  const c = audioCtx();
  if (!c || !mix) return;
  node.connect(mix);
  if (recDest) node.connect(recDest);
  routed.add(node);
}

export function unroute(node: AudioNode): void {
  routed.delete(node);
  try {
    node.disconnect();
  } catch {
    /* zaten bağlı değil */
  }
}

/** Kayıt için ses izi; ses yoksa ya da desteklenmiyorsa null. */
export function recordTrack(): MediaStreamTrack | null {
  const c = audioCtx();
  if (!c) return null;
  if (!recDest) {
    recDest = c.createMediaStreamDestination();
    for (const n of routed) n.connect(recDest);
  }
  if (c.state === 'suspended') void c.resume();
  return recDest.stream.getAudioTracks()[0] ?? null;
}

/** Ses modülü kimliğine göre çözümleyici: Spektrum / Frekans yalnızca girişine bağlı Ses modülünü dinler. */
const byNode = new Map<string, AnalyserNode>();
export function setNodeAnalyser(id: string, an: AnalyserNode | null): void {
  if (an) byNode.set(id, an);
  else byNode.delete(id);
}
export const analyserOf = (id: string): AnalyserNode | null => byNode.get(id) ?? null;

/**
 * Kare kare dışa aktarmada çözümleyicinin yerine geçen okuyucu (çözülmüş sesten hesaplar).
 * Ses modülleri doğrudan çözümleyiciyi değil readFreq / readWave'i çağırır.
 */
type Reader = (freq: Uint8Array | null, wave: Uint8Array | null) => void;
const overrides = new Map<AnalyserNode, Reader>();
export function overrideAnalyser(an: AnalyserNode, r: Reader | null): void {
  if (r) overrides.set(an, r);
  else overrides.delete(an);
}
export function readFreq(an: AnalyserNode, out: Uint8Array<ArrayBuffer>): void {
  const o = overrides.get(an);
  if (o) o(out, null);
  else an.getByteFrequencyData(out);
}
export function readWave(an: AnalyserNode, out: Uint8Array<ArrayBuffer>): void {
  const o = overrides.get(an);
  if (o) o(null, out);
  else an.getByteTimeDomainData(out);
}

export function setLive(owner: object, on: boolean): void {
  if (on) live.add(owner);
  else live.delete(owner);
}
export const hasLiveAudio = (): boolean => live.size > 0;

/** Zaman başa sarıldığında (yeniden başlat / dışa aktarma başlangıcı) kaynaklar da başa döner. */
export function onRewind(fn: () => void): () => void {
  rewinders.add(fn);
  return () => rewinders.delete(fn);
}
export function rewindAudio(): void {
  for (const fn of rewinders) fn();
}

/**
 * Oynatma durumu (oynat / duraklat, hız, kare adımı) ses ve video dosyalarına bildirilir: proje duraklayınca
 * onlar da durur, yavaş oynatmada onlar da yavaşlar, kare adımında video da bir kare ilerler.
 * Mikrofon ve kamera canlıdır; bunlara uygulanmaz.
 */
export interface Transport {
  playing: boolean;
  rate: number;
  /** bu bildirimde atılan kare adımı (sn; geri adımda eksi, yoksa 0) */
  step: number;
}
const transports = new Set<(tp: Transport) => void>();
let tpNow: Transport = { playing: true, rate: 1, step: 0 };
export const transportNow = (): Transport => tpNow;
export function onTransport(fn: (tp: Transport) => void): () => void {
  transports.add(fn);
  return () => transports.delete(fn);
}
export function emitTransport(tp: Transport): void {
  tpNow = tp;
  for (const fn of transports) fn(tp);
}
