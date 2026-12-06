/**
 * .cube 3B renk tablosu okuyucu (Adobe/Resolve'un açık metin biçimi; kendi kodumuz).
 * LUT_3D_SIZE N, ardından N³ satır "r g b" (kırmızı en hızlı değişir). DOMAIN_MIN/MAX desteklenir.
 * Saf fonksiyon: dosya metninden RGB8 veri (WebGL TEXTURE_3D için) üretir.
 */
export interface Cube {
  size: number;
  /** size³ × 3 bayt, r en hızlı */
  data: Uint8Array<ArrayBuffer>;
  title: string;
}

export function parseCube(text: string): Cube {
  let size = 0;
  let title = '';
  let min = [0, 0, 0];
  let max = [1, 1, 1];
  const vals: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const head = parts[0]?.toUpperCase() ?? '';
    if (head === 'TITLE') title = line.slice(5).trim().replace(/^"|"$/g, '');
    else if (head === 'LUT_3D_SIZE') size = parseInt(parts[1] ?? '0', 10);
    else if (head === 'LUT_1D_SIZE') throw new Error('cube-1d');
    else if (head === 'DOMAIN_MIN') min = parts.slice(1, 4).map(Number);
    else if (head === 'DOMAIN_MAX') max = parts.slice(1, 4).map(Number);
    else if (/^[-+.\d]/.test(head)) for (let i = 0; i < 3; i++) vals.push(Number(parts[i]));
  }
  if (!(size >= 2 && size <= 128)) throw new Error('cube-size');
  const n = size * size * size;
  if (vals.length < n * 3 || vals.some((v) => !Number.isFinite(v))) throw new Error('cube-data');
  const data = new Uint8Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    const c = i % 3;
    const lo = min[c] ?? 0;
    const hi = max[c] ?? 1;
    const v = ((vals[i] ?? 0) - lo) / (hi - lo || 1);
    data[i] = Math.round(Math.min(1, Math.max(0, v)) * 255);
  }
  return { size, data, title };
}
