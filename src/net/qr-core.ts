/**
 * QR kodu ortak parçaları (ISO/IEC 18004, açık standart; kendi uygulamamız): sürüm tabloları, GF(256)
 * aritmetiği, Reed–Solomon kodlama ve düzeltme, işlev desenlerinin yerleri, biçim / sürüm bilgisi, maskeler.
 * qr-encode.ts ve qr-decode.ts bunları paylaşır.
 */

export type Ecl = 'L' | 'M' | 'Q' | 'H';
export const ECLS: Ecl[] = ['L', 'M', 'Q', 'H'];
/** biçim bilgisindeki 2 bitlik kod */
export const ECL_BITS: Record<Ecl, number> = { L: 1, M: 0, Q: 3, H: 2 };

/** Blok başına hata düzeltme kod sözcüğü (sürüm 1..40; 0. öğe kullanılmaz). */
const ECC_PER_BLOCK: Record<Ecl, number[]> = {
  L: [
    0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  M: [
    0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28,
    28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
  ],
  Q: [
    0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  H: [
    0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
};
/** Hata düzeltme blok sayısı (sürüm 1..40). */
const NUM_BLOCKS: Record<Ecl, number[]> = {
  L: [
    0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19,
    19, 20, 21, 22, 24, 25,
  ],
  M: [
    0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33,
    35, 37, 38, 40, 43, 45, 47, 49,
  ],
  Q: [
    0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43,
    45, 48, 51, 53, 56, 59, 62, 65, 68,
  ],
  H: [
    0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51,
    54, 57, 60, 63, 66, 70, 74, 77, 81,
  ],
};

export const sizeOf = (ver: number): number => 17 + 4 * ver;

/** İşlev desenleri dışında kalan (veri taşıyan) modül sayısı. */
export function rawModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const na = Math.floor(ver / 7) + 2;
    r -= (25 * na - 10) * na - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

export interface BlockLayout {
  /** toplam kod sözcüğü */
  total: number;
  /** blok başına hata düzeltme sözcüğü */
  ecc: number;
  /** her bloğun veri uzunluğu */
  data: number[];
}

export function blockLayout(ver: number, ecl: Ecl): BlockLayout {
  const total = Math.floor(rawModules(ver) / 8);
  const nb = NUM_BLOCKS[ecl][ver] ?? 1;
  const ecc = ECC_PER_BLOCK[ecl][ver] ?? 0;
  const short = Math.floor(total / nb);
  const nShort = nb - (total % nb);
  const data: number[] = [];
  for (let i = 0; i < nb; i++) data.push(short - ecc + (i < nShort ? 0 : 1));
  return { total, ecc, data };
}

/** Sürümdeki veri kapasitesi (bayt). */
export const dataCodewords = (ver: number, ecl: Ecl): number => blockLayout(ver, ecl).data.reduce((a, b) => a + b, 0);

/** Hizalama desenlerinin merkez koordinatları (satır ve sütun için aynı liste). */
export function alignPositions(ver: number): number[] {
  if (ver < 2) return [];
  const size = sizeOf(ver);
  const n = Math.floor(ver / 7) + 2;
  const step = Math.floor((ver * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
  const out = [6];
  for (let p = size - 7; out.length < n; p -= step) out.splice(1, 0, p);
  return out;
}

/* ---------- GF(256), ilkel polinom x^8+x^4+x^3+x^2+1 (0x11D) ---------- */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255] ?? 0;
}
export const gmul = (a: number, b: number): number => (a && b ? (EXP[(LOG[a] ?? 0) + (LOG[b] ?? 0)] ?? 0) : 0);
const gdiv = (a: number, b: number): number => (a ? (EXP[(LOG[a] ?? 0) + 255 - (LOG[b] ?? 0)] ?? 0) : 0);
const gpow = (e: number): number => EXP[((e % 255) + 255) % 255] ?? 0;

const GEN = new Map<number, Uint8Array>();
/** (x - α^0)(x - α^1)…(x - α^(n-1)) katsayıları, en yüksek derece başta (baştaki 1 atlanır). */
function generator(n: number): Uint8Array {
  const g = GEN.get(n);
  if (g) return g;
  let p = [1];
  for (let i = 0; i < n; i++) {
    const q = new Array<number>(p.length + 1).fill(0);
    for (let j = 0; j < p.length; j++) {
      q[j] = (q[j] ?? 0) ^ (p[j] ?? 0);
      q[j + 1] = (q[j + 1] ?? 0) ^ gmul(p[j] ?? 0, gpow(i));
    }
    p = q;
  }
  const out = Uint8Array.from(p.slice(1));
  GEN.set(n, out);
  return out;
}

/** Reed–Solomon hata düzeltme sözcükleri. */
export function rsEncode(data: ArrayLike<number>, n: number): Uint8Array {
  const g = generator(n);
  const r = new Uint8Array(n);
  for (let i = 0; i < data.length; i++) {
    const f = (data[i] ?? 0) ^ (r[0] ?? 0);
    r.copyWithin(0, 1);
    r[n - 1] = 0;
    for (let j = 0; j < n; j++) r[j] = (r[j] ?? 0) ^ gmul(g[j] ?? 0, f);
  }
  return r;
}

/**
 * Reed–Solomon düzeltme (Berlekamp–Massey, Chien, Forney). block: veri + düzeltme sözcükleri.
 * Yerinde düzeltir; düzeltilemiyorsa false.
 */
export function rsCorrect(block: Uint8Array, n: number): boolean {
  const len = block.length;
  // sendromlar: S_i = r(α^i)
  const S = new Array<number>(n).fill(0);
  let bad = false;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < len; j++) s = gmul(s, gpow(i)) ^ (block[j] ?? 0);
    S[i] = s;
    if (s) bad = true;
  }
  if (!bad) return true;
  // Berlekamp–Massey: hata konum polinomu (en düşük derece başta)
  const C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let k = 0; k < n; k++) {
    let d = S[k] ?? 0;
    for (let i = 1; i <= L; i++) d ^= gmul(C[i] ?? 0, S[k - i] ?? 0);
    if (d === 0) {
      m++;
      continue;
    }
    const T = C.slice();
    const coef = gdiv(d, b);
    const need = B.length + m;
    while (C.length < need) C.push(0);
    for (let i = 0; i < B.length; i++) C[i + m] = (C[i + m] ?? 0) ^ gmul(coef, B[i] ?? 0);
    if (2 * L <= k) {
      L = k + 1 - L;
      B = T;
      b = d;
      m = 1;
    } else m++;
  }
  if (2 * L > n) return false;
  // Chien: kök arama. Konum j (baştan) ↔ üs e = len-1-j; Λ(α^-e) = 0
  const pos: number[] = [];
  for (let j = 0; j < len; j++) {
    const e = len - 1 - j;
    let v = 0;
    for (let i = 0; i < C.length; i++) v ^= gmul(C[i] ?? 0, gpow(-e * i));
    if (v === 0) pos.push(j);
  }
  if (pos.length !== L) return false;
  // Forney: Ω(x) = S(x)Λ(x) mod x^n
  const Om = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let j = 0; j <= i && j < C.length; j++) v ^= gmul(C[j] ?? 0, S[i - j] ?? 0);
    Om[i] = v;
  }
  for (const j of pos) {
    const e = len - 1 - j;
    const xi = gpow(e);
    let om = 0;
    for (let i = 0; i < n; i++) om ^= gmul(Om[i] ?? 0, gpow(-e * i));
    // Λ'(x): tek dereceli terimler
    let dl = 0;
    for (let i = 1; i < C.length; i += 2) dl ^= gmul(C[i] ?? 0, gpow(-e * (i - 1)));
    if (!dl) return false;
    const mag = gmul(xi, gdiv(om, dl));
    block[j] = (block[j] ?? 0) ^ mag;
  }
  // doğrulama
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < len; j++) s = gmul(s, gpow(i)) ^ (block[j] ?? 0);
    if (s) return false;
  }
  return true;
}

/* ---------- biçim ve sürüm bilgisi ---------- */

export function formatBits(ecl: Ecl, mask: number): number {
  const data = (ECL_BITS[ecl] << 3) | mask;
  let r = data;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  return ((data << 10) | r) ^ 0x5412;
}

export function versionBits(ver: number): number {
  let r = ver;
  for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
  return (ver << 12) | r;
}

const popcount = (x: number): number => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

/** Okunan 15 bitlik biçim bilgisine en yakın geçerli değer (en çok 3 bit farkla). */
export function nearestFormat(bits: number): { ecl: Ecl; mask: number; dist: number } | null {
  let best: { ecl: Ecl; mask: number; dist: number } | null = null;
  for (const ecl of ECLS)
    for (let mask = 0; mask < 8; mask++) {
      const d = popcount(formatBits(ecl, mask) ^ bits);
      if (!best || d < best.dist) best = { ecl, mask, dist: d };
    }
  return best && best.dist <= 3 ? best : null;
}

/** Okunan 18 bitlik sürüm bilgisine en yakın sürüm (7..40, en çok 3 bit farkla). */
export function nearestVersion(bits: number): number | null {
  let best = 0;
  let bd = 99;
  for (let v = 7; v <= 40; v++) {
    const d = popcount(versionBits(v) ^ bits);
    if (d < bd) {
      bd = d;
      best = v;
    }
  }
  return bd <= 3 ? best : null;
}

/** Maske koşulu: true ise modül ters çevrilir (x sütun, y satır). */
export function maskHit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

/** İşlev desenlerinin kapladığı modüller (bulucu, ayırıcı, zamanlama, hizalama, biçim, sürüm, karanlık modül). */
export function functionMask(ver: number): Uint8Array {
  const n = sizeOf(ver);
  const f = new Uint8Array(n * n);
  const set = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < n && y < n) f[y * n + x] = 1;
  };
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ] as const)
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) set(cx + dx, cy + dy);
  for (let i = 0; i < n; i++) {
    set(6, i);
    set(i, 6);
  }
  const ap = alignPositions(ver);
  for (let i = 0; i < ap.length; i++)
    for (let j = 0; j < ap.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set((ap[i] ?? 0) + dx, (ap[j] ?? 0) + dy);
    }
  // biçim bilgisi (iki kopya) ve karanlık modül
  for (let i = 0; i < 9; i++) {
    set(8, i);
    set(i, 8);
  }
  for (let i = 0; i < 8; i++) {
    set(n - 1 - i, 8);
    set(8, n - 1 - i);
  }
  if (ver >= 7)
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b);
      set(b, a);
    }
  return f;
}

/** Veri modüllerinin zikzak okuma / yazma sırası (sağ alttan, ikişer sütun). */
export function dataOrder(ver: number): number[] {
  const n = sizeOf(ver);
  const f = functionMask(ver);
  const out: number[] = [];
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let v = 0; v < n; v++) {
      const y = up ? n - 1 - v : v;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (!f[y * n + x]) out.push(y * n + x);
      }
    }
  }
  return out;
}

/** Biçim bilgisinin 15 bitinin iki kopyadaki yerleri: [x, y] (bit i, en düşük bit 0). */
export function formatPositions(ver: number): [[number, number][], [number, number][]] {
  const n = sizeOf(ver);
  const a: [number, number][] = [];
  const b: [number, number][] = [];
  for (let i = 0; i <= 5; i++) a.push([8, i]);
  a.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) a.push([14 - i, 8]);
  for (let i = 0; i < 8; i++) b.push([n - 1 - i, 8]);
  for (let i = 8; i < 15; i++) b.push([8, n - 15 + i]);
  return [a, b];
}
