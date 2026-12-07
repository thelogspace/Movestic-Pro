import type { Comp, GraphNode, Runtime, Wire } from './types';
import type { Cues } from '../live/cue-data';
import { emptyAnim, type Anim } from '../live/anim';
import { COARSE } from './dom';

/** Çıkış çözünürlüğü seçenekleri. İlk LIVE_QUALITIES tanesi canlı önizleme içindir; üstü yalnızca kare kare çıktıda. */
export const QUALITY = [360, 540, 720, 1080, 1440, 2160] as const;
export const QUALITY_NAMES = ['360p', '540p', '720p', '1080p', '1440p', '4K'] as const;
export const LIVE_QUALITIES = 4;
export const ASPECTS: ReadonlyArray<readonly [number, number]> = [
  [16, 9],
  [1, 1],
  [9, 16],
  [4, 3],
  // çoklu projektörle geniş perde (2 ve 3 projektör yan yana)
  [32, 9],
  [48, 9],
];
export const ASPECT_NAMES = ['16:9', '1:1', '9:16', '4:3', '32:9', '48:9'] as const;

/** Kalite + en-boy indeksinden piksel boyutu (kısa kenar = kalite, çift sayıya yuvarlı). Saf fonksiyon. */
export function resolutionFor(q: number, a: number): [number, number] {
  const [aw, ah] = ASPECTS[a] ?? [16, 9];
  const s = QUALITY[q] ?? 540;
  if (aw >= ah) return [Math.round((s * aw) / ah / 2) * 2, s];
  return [s, Math.round((s * ah) / aw / 2) * 2];
}

/** Uygulamanın paylaşılan, değişken durumu. Tek nesne: modüller canlı okur. */
export const S = {
  /** çıkış çözünürlüğü */
  W: 960,
  H: 540,
  /** küçük önizleme boyutu (4×4 atlas) */
  TW: 240,
  TH: 135,
  res: { q: COARSE ? 0 : 1, a: 0 },
  /** saniye cinsinden proje zamanı; TIMEW shader'a giden sarılmış değer */
  time: 0,
  timeW: 0,
  /** son karenin süresi (sn, en fazla 0.1) */
  dt: 0,
  frame: 0,
  playing: true,
  /** oynatma hızı (yavaş çekim 0,1×–2×); dışa aktarmada her zaman 1 */
  rate: 1,
  /** duraklatılmışken bir kare ileri: bir sonraki çizimde simülasyonlar bu kadar ilerler */
  stepDt: 0,
  /** dışa aktarma sürüyor: küçük önizlemeler ve panel güncellemesi atlanır */
  exporting: false,
  /** kare kare (çevrimdışı) çizim sürüyor: döngü zamanı ilerletmez, kareleri dışa aktarma çizer */
  offline: false,
  /** çıkış penceresi açık: Çıkış modülü önizlenmese de hesaplanır */
  liveOut: false,
  /** penceresi açık olan Çıkış modülleri (çoklu projektör) */
  outIds: [] as string[],
  /** duraklatıldığında yeniden çizim gerekiyor mu */
  dirty: true,
  sel: null as string | null,
  viewMode: 'out' as 'out' | 'sel',
  viewTarget: null as string | null,
  view: { x: 40, y: 40, z: 1 },
  ptr: { x: 0.5, y: 0.5, down: 0 },
};

/**
 * Bu karede zaman ilerliyor mu: oynuyor ya da duraklatılmışken bir kare ileri adım atıldı (S.dt > 0).
 * Simülasyonlar (parçacık, geri besleme, tepkime, zaman tüneli, optik akış) buna bakar.
 */
export const advancing = (): boolean => S.playing || S.dt > 0;

/** Grafik: modüller, bağlantılar ve sahne hafızası (8 yuva; boş yuva null). */
/** sid: projenin geçmişteki kimliği (proje dosyasıyla taşınır); name: proje adı (boşsa "Adsız"). */
/** anim: zaman çizelgesi (anahtar kareli sayısal ayarlar). */
/** comps: bileşenler (modül grupları). */
export const G: {
  nodes: GraphNode[];
  wires: Wire[];
  comps: Comp[];
  cues: Cues;
  anim: Anim;
  sid: string;
  name: string;
} = {
  nodes: [],
  wires: [],
  comps: [],
  cues: [],
  anim: emptyAnim(),
  sid: '',
  name: '',
};

/** Türetilmiş dizinler (graphChanged ile yenilenir). */
export const IDX = {
  byId: new Map<string, GraphNode>(),
  /** 'hedef|giriş' → bağlantı */
  inWire: new Map<string, Wire>(),
  /** 'hedef|ayar' → bağlantı */
  paramWire: new Map<string, Wire>(),
  into: new Map<string, Wire[]>(),
  outOf: new Map<string, Wire[]>(),
  order: [] as GraphNode[],
  /** kablo orta noktaları (dokunarak silmek için) */
  mids: [] as [number, number, number][],
};

export const RT = new Map<string, Runtime>();
export const VISIBLE = new Set<string>();
export const NEEDED = new Set<string>();

export function newRuntime(): Runtime {
  return { el: null, ctx: null, out: null, tg: {}, val: 0, hist: new Float32Array(64), hi: 0, err: null, s: {} };
}

/** Duraklatılmışken bir sonraki karede yeniden çiz. */
export function invalidate(): void {
  S.dirty = true;
}
