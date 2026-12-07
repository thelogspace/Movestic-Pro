/** Bağlantı (port) türleri: görüntü, 3D geometri, sayı. */
export type PortType = 'img' | 'geo' | 'num';
export type CatKey = 'src' | 'txt' | 'fx' | 'col' | 'mat' | 'pt' | 'd3' | 'num' | 'trk' | 'out';

/** Modül ayarlarının değerleri: sayı, seçim indeksi, açık/kapalı (0/1), renk ya da metin. */
export type Params = Record<string, number | string>;

/** Bir ayarın panelde görünüp görünmeyeceği (diğer ayarlara göre). */
export type When = (p: Params) => boolean;

interface ParamBase {
  k: string;
  when?: When;
}
export interface NumParam extends ParamBase {
  t: 'num';
  min: number;
  max: number;
  v: number;
  step: number;
}
export interface SelParam extends ParamBase {
  t: 'sel';
  /** seçenek sayısı; adlar i18n'den gelir */
  count: number;
  v: number;
}
export interface ColParam extends ParamBase {
  t: 'col';
  v: string;
}
export interface BoolParam extends ParamBase {
  t: 'bool';
  v: number;
}
export interface TextParam extends ParamBase {
  t: 'text';
  v: string;
  /** kod düzenleyici (eş aralıklı yazı, uzun metin, Tab girintisi) */
  code?: boolean;
  /** tek satır (adres, IP): Enter yeni satır açmaz */
  line?: boolean;
}
/** Ömür eğrisi: CURVE_N nokta (0–1), virgülle ayrılmış metin olarak saklanır; panelde elle çizilir. */
export interface CurveParam extends ParamBase {
  t: 'curve';
  v: string;
}
export interface FileParam extends ParamBase {
  t: 'file';
  acc: string;
}
export interface ActParam extends ParamBase {
  t: 'act';
  /** düğme simgesi (editor/icons IC anahtarı); yoksa sıfırla simgesi */
  ic?: string;
}
/** Panelde açılır başlık (AE tarzı grup). Değer taşımaz. */
export interface GroupParam {
  t: 'grp';
  k: string;
  closed?: boolean;
}
export type ParamDef =
  NumParam | SelParam | ColParam | BoolParam | TextParam | CurveParam | FileParam | ActParam | GroupParam;
export type ValueParam = NumParam | SelParam | ColParam | BoolParam | TextParam | CurveParam;

export interface InputDef {
  t: PortType;
}

export interface GraphNode {
  id: string;
  type: string;
  x: number;
  y: number;
  p: Params;
}

/**
 * Bileşen: birkaç modülün tek kutuda toplanmış hâli. Üyeler grafikte normal modül olarak kalır (hesaplama,
 * geri alma, zaman çizelgesi değişmez); kapalıyken tek kutu çizilir, girişler ve çıkışlar sınırı geçen
 * bağlantılardan çıkar. pub: bileşenin panelinde toplanan (yayımlanan) üye ayarları.
 */
export interface Comp {
  id: string;
  name: string;
  open: boolean;
  nodes: string[];
  pub: { n: string; k: string }[];
}

export interface Wire {
  a: string;
  b: string;
  /** görüntü/geo/sayı girişi */
  i?: number;
  /** ayar canlandırma bağlantısı */
  k?: string;
  lo?: number;
  hi?: number;
}

export interface Target {
  tex: WebGLTexture;
  fb: WebGLFramebuffer;
  rb: WebGLRenderbuffer | null;
  w: number;
  h: number;
}

/** 3D modülünün ürettiği geometri (Render modülüne gider). */
export interface Geo {
  shape: number;
  inst: { m: Float32Array; c: [number, number, number] }[];
  R: number;
  /** Bükücü: köşe gölgelendiricisinde uygulanan biçim bozma (yerel uzayda). */
  def?: Deform | null;
}

/** Biçim bozma ayarları; uzunluklar modelin yerel biriminde, açılar radyan / birim. */
export interface Deform {
  /** gürültü genliği, ölçeği, zaman kayması */
  amp: number;
  freq: number;
  t: number;
  /** normal boyunca şişirme */
  inflate: number;
  /** eksen boyunca burma ve eğme (radyan / birim) */
  twist: number;
  bend: number;
  /** 0 X, 1 Y, 2 Z */
  axis: number;
  /** yüzleri normalleri boyunca dağıtma ve parçaları küçültme (0–1) */
  explode: number;
  shrink: number;
}

/** Bir modülün çalışma anı durumu (GPU dokuları, medya, önbellek). */
export interface Runtime {
  el: HTMLElement | null;
  ctx: CanvasRenderingContext2D | null;
  out: WebGLTexture | null;
  tg: Record<string, Target>;
  val: number;
  hist: Float32Array;
  hi: number;
  err: string | null;
  /** çıktıyı durdurmayan uyarı (ör. özel shader derleme hatası; son çalışan sürüm çizilir) */
  warn?: string | null;
  geo?: Geo;
  fname?: string;
  /** modüle özel durum */
  s: Record<string, unknown>;
}

export interface NodeDef {
  key: string;
  cat: CatKey;
  /** iki harflik kısaltma (simge) */
  ab: string;
  ins: InputDef[];
  out: PortType | null;
  ps: ParamDef[];
  /** yeni modüller seçicide işaretlenir */
  isNew?: boolean;
  /** sayı modülü görüntü girişini okur: kaynağı görünmese de hesaplanmalı (ör. Takip Verisi) */
  pull?: boolean;
  /** tek geçişli shader gövdesi (ortak başlık otomatik eklenir) */
  fs?: string;
  /** ek tam ekran shader gövdeleri (çok geçişli modüller için): program adı → gövde */
  progs?: Record<string, string>;
  run?(n: GraphNode, rt: Runtime): void;
  num?(n: GraphNode, rt: Runtime): number;
  /** panel düğmeleri (t:'act') */
  act?(n: GraphNode, rt: Runtime, key: string): void;
  /** düğme etiketi i18n anahtarı (duruma göre değişebilir) */
  actLabel?(n: GraphNode, rt: Runtime, key: string): string | null;
  onFile?(n: GraphNode, rt: Runtime, file: File): void;
  onParam?(n: GraphNode, rt: Runtime, key: string): void;
  /** modüle özel kaynakları bırakır */
  dispose?(rt: Runtime): void;
  /** modül eklendiğinde gösterilecek ipucu (i18n anahtarı) */
  hint?: string;
}
