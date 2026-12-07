/**
 * Art-Net 4 ArtDmx paketi (açık belirtim; kendi kodumuz) ve görüntüden LED piksel eşleme. Bir evren 512
 * kanaldır; RGB piksel 3 kanal tutar (evren başına 170 piksel). Saf fonksiyonlar (test edilir).
 */
export const ARTNET_PORT = 6454;
export const UNIVERSE_CH = 512;

/** ArtDmx: "Art-Net\0", OpCode 0x5000 (küçük uçlu), sürüm 14, sıra, fiziksel, evren (15 bit), uzunluk (büyük uçlu, çift). */
export function artDmx(universe: number, seq: number, data: Uint8Array): Uint8Array {
  const len = Math.min(UNIVERSE_CH, Math.max(2, data.length + (data.length & 1)));
  const p = new Uint8Array(18 + len);
  p.set([65, 114, 116, 45, 78, 101, 116, 0]); // "Art-Net\0"
  p[8] = 0x00;
  p[9] = 0x50;
  p[10] = 0;
  p[11] = 14;
  p[12] = seq & 255;
  p[13] = 0;
  p[14] = universe & 255; // SubUni
  p[15] = (universe >> 8) & 127; // Net
  p[16] = (len >> 8) & 255;
  p[17] = len & 255;
  p.set(data.subarray(0, len), 18);
  return p;
}

/**
 * Pikselin görüntüdeki sırası: satır satır (soldan sağa), yılan (her satır yön değiştirir; LED şeritlerin
 * çoğu böyle döşenir). Alttan başlama seçilebilir. Dönen dizi: LED sırası → ızgaradaki (x, y) indeksi (y yukarıdan).
 */
export function pixelOrder(cols: number, rows: number, snake: boolean, fromBottom: boolean): number[] {
  const out: number[] = [];
  for (let r = 0; r < rows; r++) {
    const y = fromBottom ? rows - 1 - r : r;
    for (let c = 0; c < cols; c++) {
      const x = snake && r % 2 === 1 ? cols - 1 - c : c;
      out.push(y * cols + x);
    }
  }
  return out;
}

/**
 * Okunan RGBA piksellerinden (GL düzeni: alt satır önce) DMX kanalları. order: pixelOrder; kanal sırası
 * 0 RGB, 1 GRB, 2 BGR, 3 RGBW (beyaz = en küçük bileşen). Parlaklık 0–1. Evrenlere bölünmüş diziler döner;
 * bir piksel iki evren arasında bölünmez.
 */
export function dmxFromPixels(
  rgba: Uint8Array,
  cols: number,
  rows: number,
  order: readonly number[],
  layout: number,
  bright: number,
  startCh = 1,
): Uint8Array[] {
  const per = layout === 3 ? 4 : 3;
  const first = Math.min(Math.max(startCh, 1), UNIVERSE_CH) - 1;
  const unis: Uint8Array[] = [];
  let u = new Uint8Array(UNIVERSE_CH);
  let o = first;
  unis.push(u);
  const k = Math.min(Math.max(bright, 0), 1);
  for (const idx of order) {
    if (o + per > UNIVERSE_CH) {
      u = new Uint8Array(UNIVERSE_CH);
      unis.push(u);
      o = 0;
    }
    const x = idx % cols;
    const yTop = Math.floor(idx / cols);
    const p = ((rows - 1 - yTop) * cols + x) * 4; // GL: alt satır önce
    const r = Math.round((rgba[p] ?? 0) * k);
    const g = Math.round((rgba[p + 1] ?? 0) * k);
    const b = Math.round((rgba[p + 2] ?? 0) * k);
    if (layout === 1) u.set([g, r, b], o);
    else if (layout === 2) u.set([b, g, r], o);
    else if (layout === 3) {
      const w = Math.min(r, g, b);
      u.set([r - w, g - w, b - w, w], o);
    } else u.set([r, g, b], o);
    o += per;
  }
  // son evren: kullanılan kanallar kadar (çift sayıya yuvarlanır, artDmx yapar)
  const last = unis.length - 1;
  unis[last] = (unis[last] ?? new Uint8Array(0)).subarray(0, Math.max(o, 2));
  return unis;
}
