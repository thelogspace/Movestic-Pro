/**
 * Işık masasından gelen DMX: Art-Net 4 (ArtDmx) ve sACN (ANSI E1.31) paket çözücüleri. Belirtimlerden
 * yazılmış kendi kodumuzdur; saf fonksiyonlar (testlerde bayt bayt denetlenir).
 *
 * Art-Net ArtDmx: "Art-Net\0" · OpCode 0x5000 (küçük sonlu) · sürüm 14 · sıra · fiziksel · SubUni · Net ·
 *   uzunluk (büyük sonlu) · veri. Evren = Net << 8 | SubUni (15 bit kapı adresi, 0'dan başlar).
 * sACN E1.31 veri paketi: kök katman (ACN kimliği "ASC-E1.17", vektör 4) · çerçeve katmanı (vektör 2, öncelik
 *   108, evren 113–114) · DMP katmanı (vektör 2, değer sayısı 123–124, başlangıç kodu 125, veri 126…).
 *   Evren 1–63999; çoklu yayın grubu 239.255.<evren üst bayt>.<evren alt bayt>, kapı 5568.
 */
export const ARTNET_PORT_IN = 6454;
export const SACN_PORT = 5568;

export interface DmxFrame {
  universe: number;
  data: Uint8Array;
  /** sACN önceliği (Art-Net'te 100) */
  priority: number;
}

const ART_ID = [0x41, 0x72, 0x74, 0x2d, 0x4e, 0x65, 0x74, 0x00]; // "Art-Net\0"
const ACN_ID = [0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0x00, 0x00, 0x00]; // "ASC-E1.17\0\0\0"

const startsWith = (u: Uint8Array, at: number, id: number[]): boolean => id.every((b, i) => u[at + i] === b);
const u16be = (u: Uint8Array, i: number): number => ((u[i] ?? 0) << 8) | (u[i + 1] ?? 0);
const u32be = (u: Uint8Array, i: number): number => u16be(u, i) * 65536 + u16be(u, i + 2);

export function parseArtDmx(u: Uint8Array): DmxFrame | null {
  if (u.length < 20 || !startsWith(u, 0, ART_ID)) return null;
  if ((u[8] ?? 0) !== 0x00 || (u[9] ?? 0) !== 0x50) return null; // OpDmx
  const len = Math.min(u16be(u, 16), 512, u.length - 18);
  if (len < 1) return null;
  const universe = (((u[15] ?? 0) & 0x7f) << 8) | (u[14] ?? 0);
  return { universe, data: u.slice(18, 18 + len), priority: 100 };
}

export function parseSacn(u: Uint8Array): DmxFrame | null {
  if (u.length < 126 || u16be(u, 0) !== 0x0010 || !startsWith(u, 4, ACN_ID)) return null;
  if (u32be(u, 18) !== 0x00000004 || u32be(u, 40) !== 0x00000002 || u[117] !== 0x02) return null;
  if ((u[112] ?? 0) & 0x40) return null; // "akış sonlandı" seçeneği: veri yok
  if (u[125] !== 0x00) return null; // yalnız boyut verisi (başlangıç kodu 0); RDM / metin değil
  const count = u16be(u, 123) - 1;
  const len = Math.min(count, 512, u.length - 126);
  if (len < 1) return null;
  return { universe: u16be(u, 113), data: u.slice(126, 126 + len), priority: u[108] ?? 100 };
}

/** sACN evreninin çoklu yayın grubu. */
export const sacnGroup = (universe: number): string => `239.255.${(universe >> 8) & 0xff}.${universe & 0xff}`;

/** Kanal değeri 0–1 (kanal 1'den başlar; ince = 16 bit: kanal üst bayt, sonraki kanal alt bayt). */
export function channelValue(data: Uint8Array, ch: number, fine = false): number {
  const i = Math.round(ch) - 1;
  if (i < 0 || i >= data.length) return 0;
  if (fine) return (((data[i] ?? 0) << 8) | (data[i + 1] ?? 0)) / 65535;
  return (data[i] ?? 0) / 255;
}
