/**
 * Sıkıştırmasız ZIP yazıcı (saf; tarayıcıya dokunmaz). PNG zaten sıkıştırılmış olduğundan "store" yöntemi yeterli
 * ve hızlıdır. Parçalar Blob olarak tutulur; büyük arşivlerde tarayıcı bunları belleğe değil diske alabilir.
 */
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(d: Uint8Array, crc = 0): number {
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < d.length; i++) c = (TABLE[(c ^ (d[i] as number)) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** ZIP'in (MS-DOS) saat ve tarih alanları. */
export function dosTime(d: Date): [time: number, date: number] {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return [time, date];
}

/** 32 bit ZIP sınırı (4 GB). */
export const ZIP_MAX_BYTES = 0xffffffff;

export class ZipWriter {
  private readonly parts: Blob[] = [];
  private readonly dir: Uint8Array<ArrayBuffer>[] = [];
  private offset = 0;
  private count = 0;
  private readonly stamp: [number, number];

  constructor(date = new Date()) {
    this.stamp = dosTime(date);
  }

  get bytes(): number {
    return this.offset;
  }

  get entries(): number {
    return this.count;
  }

  add(name: string, data: Uint8Array<ArrayBuffer>): void {
    const nm = new TextEncoder().encode(name);
    const size = data.length;
    if (this.offset + 30 + nm.length + size + 46 + nm.length + 22 > ZIP_MAX_BYTES || this.count >= 0xffff)
      throw new Error('zip-size');
    const crc = crc32(data);
    const [time, date] = this.stamp;
    const h = new Uint8Array(30 + nm.length);
    const v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true); // UTF-8 ad
    v.setUint16(8, 0, true); // store
    v.setUint16(10, time, true);
    v.setUint16(12, date, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, size, true);
    v.setUint32(22, size, true);
    v.setUint16(26, nm.length, true);
    h.set(nm, 30);
    this.parts.push(new Blob([h, data]));
    const c = new Uint8Array(46 + nm.length);
    const w = new DataView(c.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x0800, true);
    w.setUint16(10, 0, true);
    w.setUint16(12, time, true);
    w.setUint16(14, date, true);
    w.setUint32(16, crc, true);
    w.setUint32(20, size, true);
    w.setUint32(24, size, true);
    w.setUint16(28, nm.length, true);
    w.setUint32(42, this.offset, true);
    c.set(nm, 46);
    this.dir.push(c);
    this.offset += h.length + size;
    this.count++;
  }

  finish(): Blob {
    const cdSize = this.dir.reduce((s, d) => s + d.length, 0);
    const e = new Uint8Array(22);
    const v = new DataView(e.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, this.count, true);
    v.setUint16(10, this.count, true);
    v.setUint32(12, cdSize, true);
    v.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...this.dir, e], { type: 'application/zip' });
  }
}
