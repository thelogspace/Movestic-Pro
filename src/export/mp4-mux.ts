/**
 * MP4 paketleyici (ISO/IEC 14496-12 kutu yapısı; kendi kodumuz). Kodlanmış H.264 kareleri ve AAC / Opus ses
 * paketlerini tek bir .mp4 dosyasına yazar. moov kutusu başta durur (dosya indirilirken de oynatılabilir).
 * Saf fonksiyon: yalnızca bayt dizileri üretir; tarayıcıya dokunmaz (test edilir).
 */
export interface VideoSample {
  data: Uint8Array;
  /** sunum zamanı, mikrosaniye */
  pts: number;
  key: boolean;
}
export interface AudioSample {
  data: Uint8Array;
  /** örnek sayısı (AAC 1024, Opus 960) */
  frames: number;
}
export interface Mp4Input {
  video: { width: number; height: number; fps: number; avcC: Uint8Array; samples: VideoSample[] };
  audio?: {
    codec: 'aac' | 'opus';
    sampleRate: number;
    channels: number;
    /** AAC: AudioSpecificConfig   Opus: kullanılmaz (dOps kendimiz yazarız) */
    config: Uint8Array;
    /** Opus ön atlama (örnek) */
    preSkip?: number;
    bitrate: number;
    samples: AudioSample[];
  };
}

const VIDEO_TS = 90000;

class W {
  parts: number[] = [];
  u8(v: number): this {
    this.parts.push(v & 255);
    return this;
  }
  u16(v: number): this {
    return this.u8(v >>> 8).u8(v);
  }
  u24(v: number): this {
    return this.u8(v >>> 16)
      .u8(v >>> 8)
      .u8(v);
  }
  u32(v: number): this {
    return this.u8(v >>> 24)
      .u8(v >>> 16)
      .u8(v >>> 8)
      .u8(v);
  }
  str(s: string): this {
    for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i));
    return this;
  }
  zero(n: number): this {
    for (let i = 0; i < n; i++) this.u8(0);
    return this;
  }
  bytes(b: ArrayLike<number>): this {
    for (let i = 0; i < b.length; i++) this.u8(b[i] ?? 0);
    return this;
  }
}

/** Kutu: boyut + tür + içerik. */
function box(type: string, ...body: (Uint8Array | W)[]): Uint8Array {
  const parts = body.map((b) => (b instanceof W ? Uint8Array.from(b.parts) : b));
  const len = 8 + parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(len);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, len);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  let o = 8;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const full = (v: number, flags: number): W => new W().u8(v).u24(flags);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
const matrix = (w: W): W => {
  MATRIX.forEach((x) => w.u32(x));
  return w;
};

/** Ardışık eşit değerleri (adet, değer) çiftlerine sıkıştırır. */
export function runs(xs: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const x of xs) {
    const last = out[out.length - 1];
    if (last && last[1] === x) last[0]++;
    else out.push([1, x]);
  }
  return out;
}

/** MPEG-4 betimleyici (etiket + uzunluk + içerik). */
function desc(tag: number, body: number[]): number[] {
  const n = body.length;
  const len = n < 128 ? [n] : [0x80 | ((n >>> 21) & 127), 0x80 | ((n >>> 14) & 127), 0x80 | ((n >>> 7) & 127), n & 127];
  return [tag, ...len, ...body];
}

/** AAC-LC AudioSpecificConfig (kodlayıcı vermezse). */
export function aacConfig(sampleRate: number, channels: number): Uint8Array {
  const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  const fi = Math.max(0, rates.indexOf(sampleRate));
  return Uint8Array.from([(2 << 3) | (fi >> 1), ((fi & 1) << 7) | (channels << 3)]);
}

interface Track {
  id: number;
  kind: 'vide' | 'soun';
  timescale: number;
  durations: number[];
  sizes: number[];
  offsets: number[];
  /** sunum − çözme farkı (B kareleri); hepsi 0 ise yazılmaz */
  cts: number[];
  sync: number[] | null;
  stsd: Uint8Array;
  /** düzenleme listesi: medyanın başlangıç zamanı (B kareleri gecikmesi) */
  start: number;
  width: number;
  height: number;
}

function stbl(t: Track): Uint8Array {
  const stts = runs(t.durations);
  const kids: Uint8Array[] = [
    box('stsd', full(0, 0).u32(1), t.stsd),
    box(
      'stts',
      (() => {
        const w = full(0, 0).u32(stts.length);
        stts.forEach(([c, d]) => w.u32(c).u32(d));
        return w;
      })(),
    ),
  ];
  if (t.cts.some((x) => x !== 0)) {
    const r = runs(t.cts);
    const w = full(0, 0).u32(r.length);
    r.forEach(([c, d]) => w.u32(c).u32(d));
    kids.push(box('ctts', w));
  }
  if (t.sync && t.sync.length < t.sizes.length) {
    const w = full(0, 0).u32(t.sync.length);
    t.sync.forEach((s) => w.u32(s));
    kids.push(box('stss', w));
  }
  kids.push(box('stsc', full(0, 0).u32(1).u32(1).u32(1).u32(1)));
  const sz = full(0, 0).u32(0).u32(t.sizes.length);
  t.sizes.forEach((s) => sz.u32(s));
  kids.push(box('stsz', sz));
  const co = full(0, 0).u32(t.offsets.length);
  t.offsets.forEach((o) => co.u32(o));
  kids.push(box('stco', co));
  return box('stbl', ...kids);
}

function trak(t: Track): Uint8Array {
  const dur = t.durations.reduce((s, d) => s + d, 0);
  const ms = Math.round(((dur - t.start) / t.timescale) * 1000);
  const tkhd = full(0, 3)
    .u32(0)
    .u32(0)
    .u32(t.id)
    .u32(0)
    .u32(ms)
    .zero(8)
    .u16(0)
    .u16(0)
    .u16(t.kind === 'soun' ? 0x0100 : 0)
    .u16(0);
  matrix(tkhd)
    .u32(t.width << 16)
    .u32(t.height << 16);
  const kids: Uint8Array[] = [box('tkhd', tkhd)];
  if (t.start > 0) kids.push(box('edts', box('elst', full(0, 0).u32(1).u32(ms).u32(t.start).u16(1).u16(0))));
  const mdhd = full(0, 0).u32(0).u32(0).u32(t.timescale).u32(dur).u16(0x55c4).u16(0);
  const hdlr = full(0, 0)
    .u32(0)
    .str(t.kind)
    .zero(12)
    .str(t.kind === 'vide' ? 'ilmek video' : 'ilmek ses')
    .u8(0);
  const mhd = t.kind === 'vide' ? box('vmhd', full(0, 1).zero(8)) : box('smhd', full(0, 0).u32(0));
  const dinf = box('dinf', box('dref', full(0, 0).u32(1), box('url ', full(0, 1))));
  kids.push(box('mdia', box('mdhd', mdhd), box('hdlr', hdlr), box('minf', mhd, dinf, stbl(t))));
  return box('trak', ...kids);
}

function avc1(width: number, height: number, avcC: Uint8Array): Uint8Array {
  const w = new W().zero(6).u16(1).u16(0).u16(0).zero(12).u16(width).u16(height).u32(0x480000).u32(0x480000).u32(0);
  w.u16(1).zero(32).u16(0x18).u16(0xffff);
  return box('avc1', w, box('avcC', avcC));
}

function audioEntry(a: NonNullable<Mp4Input['audio']>): Uint8Array {
  const rate = a.codec === 'opus' ? 48000 : a.sampleRate;
  const head = new W()
    .zero(6)
    .u16(1)
    .zero(8)
    .u16(a.channels)
    .u16(16)
    .u16(0)
    .u16(0)
    .u32(rate >= 65536 ? 0 : rate << 16);
  if (a.codec === 'opus') {
    const dops = new W()
      .u8(0)
      .u8(a.channels)
      .u16(a.preSkip ?? 312)
      .u32(a.sampleRate)
      .u16(0)
      .u8(0);
    return box('Opus', head, box('dOps', dops));
  }
  const dsi = desc(5, [...a.config]);
  const dcd = desc(4, [
    0x40,
    0x15,
    0,
    0,
    0,
    ...[24, 16, 8, 0].map((s) => (a.bitrate >>> s) & 255),
    ...[24, 16, 8, 0].map((s) => (a.bitrate >>> s) & 255),
    ...dsi,
  ]);
  const es = desc(3, [0, 0, 0, ...dcd, ...desc(6, [2])]);
  return box('mp4a', head, box('esds', full(0, 0).bytes(es)));
}

/** Dosyanın parçaları (sırayla Blob'a konur). */
export function muxMp4(input: Mp4Input): Uint8Array[] {
  const v = input.video;
  const delta = Math.round(VIDEO_TS / v.fps);
  // çözme sırası = kodlayıcı çıkış sırası; sunum zamanları B kareleri varsa sıradışıdır
  const pts = v.samples.map((s) => Math.round((s.pts / 1e6) * VIDEO_TS));
  const minPts = Math.min(...pts, 0);
  const dts0 = v.samples.map((_, i) => i * delta);
  let shift = 0;
  pts.forEach((p, i) => (shift = Math.max(shift, (dts0[i] ?? 0) - (p - minPts))));
  const vt: Track = {
    id: 1,
    kind: 'vide',
    timescale: VIDEO_TS,
    durations: v.samples.map(() => delta),
    sizes: v.samples.map((s) => s.data.length),
    offsets: [],
    cts: pts.map((p, i) => p - minPts + shift - (dts0[i] ?? 0)),
    sync: v.samples.flatMap((s, i) => (s.key ? [i + 1] : [])),
    stsd: avc1(v.width, v.height, v.avcC),
    start: shift,
    width: v.width,
    height: v.height,
  };
  const a = input.audio;
  const at: Track | null = a
    ? {
        id: 2,
        kind: 'soun',
        timescale: a.codec === 'opus' ? 48000 : a.sampleRate,
        durations: a.samples.map((s) => s.frames),
        sizes: a.samples.map((s) => s.data.length),
        offsets: [],
        cts: a.samples.map(() => 0),
        sync: null,
        stsd: audioEntry(a),
        start: 0,
        width: 0,
        height: 0,
      }
    : null;

  // mdat içinde zaman sırasıyla iç içe: oynatıcı okurken ileri geri atlamaz
  type Item = { t: number; data: Uint8Array; track: Track; i: number };
  const items: Item[] = v.samples.map((s, i) => ({ t: (i * delta) / VIDEO_TS, data: s.data, track: vt, i }));
  if (a && at) {
    let acc = 0;
    a.samples.forEach((s, i) => {
      items.push({ t: acc / at.timescale, data: s.data, track: at, i });
      acc += s.frames;
    });
  }
  items.sort((x, y) => x.t - y.t || x.track.id - y.track.id);

  const ftyp = box('ftyp', new W().str('isom').u32(512).str('isom').str('iso2').str('avc1').str('mp41'));
  const tracks = at ? [vt, at] : [vt];
  const durMs = Math.max(
    ...tracks.map((t) => ((t.durations.reduce((s, d) => s + d, 0) - t.start) / t.timescale) * 1000),
  );
  const moov = () => {
    const mvhd = full(0, 0).u32(0).u32(0).u32(1000).u32(Math.round(durMs)).u32(0x10000).u16(0x0100).zero(10);
    matrix(mvhd)
      .zero(24)
      .u32(tracks.length + 1);
    return box('moov', box('mvhd', mvhd), ...tracks.map(trak));
  };
  // önce yer tutucu kaymalarla boyut ölçülür (stco sabit genişlikte), sonra gerçek kaymalar yazılır
  tracks.forEach((t) => (t.offsets = t.sizes.map(() => 0)));
  const moovLen = moov().length;
  let off = ftyp.length + moovLen + 8;
  for (const it of items) {
    it.track.offsets[it.i] = off;
    off += it.data.length;
  }
  const mdatLen = off - ftyp.length - moovLen;
  const mdatHead = new Uint8Array(8);
  new DataView(mdatHead.buffer).setUint32(0, mdatLen);
  mdatHead.set([109, 100, 97, 116], 4); // 'mdat'
  return [ftyp, moov(), mdatHead, ...items.map((x) => x.data)];
}
