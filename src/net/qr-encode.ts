import {
  alignPositions,
  blockLayout,
  dataCodewords,
  dataOrder,
  formatBits,
  formatPositions,
  maskHit,
  rsEncode,
  sizeOf,
  versionBits,
  type Ecl,
} from './qr-core';

/** Kodlanmış QR: size × size modül, 1 = koyu. */
export interface QR {
  ver: number;
  size: number;
  ecl: Ecl;
  mask: number;
  mod: Uint8Array;
}

/** Bayt kipiyle (UTF-8) en küçük uygun sürümü seçip kodlar. Sığmazsa null. */
export function encodeQR(text: string, ecl: Ecl = 'M', maxVer = 25, minVer = 1, mask?: number): QR | null {
  const bytes = new TextEncoder().encode(text);
  let ver = minVer;
  for (; ver <= maxVer; ver++) {
    const cc = ver < 10 ? 8 : 16;
    if (4 + cc + bytes.length * 8 <= dataCodewords(ver, ecl) * 8) break;
  }
  if (ver > maxVer) return null;
  return encodeBytes(bytes, ver, ecl, mask);
}

function encodeBytes(bytes: Uint8Array, ver: number, ecl: Ecl, force?: number): QR {
  const cap = dataCodewords(ver, ecl);
  // bit akışı: kip 0100, sayı, veri, bitiş, doldurma
  const bits: number[] = [];
  const put = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, ver < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | (bits[i + j] ?? 0);
    data.push(v);
  }
  for (let p = 0xec; data.length < cap; p ^= 0xec ^ 0x11) data.push(p);
  // bloklara böl, her bloğa Reed–Solomon ekle, iç içe diz
  const L = blockLayout(ver, ecl);
  const blocks: number[][] = [];
  const eccs: Uint8Array[] = [];
  let k = 0;
  for (const len of L.data) {
    const b = data.slice(k, k + len);
    k += len;
    blocks.push(b);
    eccs.push(rsEncode(b, L.ecc));
  }
  const cw: number[] = [];
  const maxLen = Math.max(...L.data);
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.length) cw.push(b[i] ?? 0);
  for (let i = 0; i < L.ecc; i++) for (const e of eccs) cw.push(e[i] ?? 0);

  const n = sizeOf(ver);
  const base = new Uint8Array(n * n);
  drawFunction(base, ver);
  const order = dataOrder(ver);
  for (let i = 0; i < order.length; i++) {
    const byte = cw[i >>> 3] ?? 0;
    base[order[i] ?? 0] = (byte >>> (7 - (i & 7))) & 1;
  }
  // en düşük cezalı maske
  let best: Uint8Array | null = null;
  let bestMask = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    if (force !== undefined && mask !== force) continue;
    const m = base.slice();
    for (const idx of order) if (maskHit(mask, idx % n, Math.floor(idx / n))) m[idx] = (m[idx] ?? 0) ^ 1;
    drawFormat(m, ver, ecl, mask);
    const s = penalty(m, n);
    if (s < bestScore) {
      bestScore = s;
      best = m;
      bestMask = mask;
    }
  }
  return { ver, size: n, ecl, mask: bestMask, mod: best ?? base };
}

function drawFunction(m: Uint8Array, ver: number): void {
  const n = sizeOf(ver);
  const set = (x: number, y: number, v: boolean) => {
    if (x >= 0 && y >= 0 && x < n && y < n) m[y * n + x] = v ? 1 : 0;
  };
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ] as const)
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  const ap = alignPositions(ver);
  for (let i = 0; i < ap.length; i++)
    for (let j = 0; j < ap.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          set((ap[i] ?? 0) + dx, (ap[j] ?? 0) + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  if (ver >= 7) {
    const vb = versionBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = ((vb >>> i) & 1) === 1;
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit);
      set(b, a, bit);
    }
  }
  set(8, n - 8, true);
}

function drawFormat(m: Uint8Array, ver: number, ecl: Ecl, mask: number): void {
  const n = sizeOf(ver);
  const fb = formatBits(ecl, mask);
  const [a, b] = formatPositions(ver);
  for (let i = 0; i < 15; i++) {
    const v = (fb >>> i) & 1;
    const pa = a[i];
    const pb = b[i];
    if (pa) m[pa[1] * n + pa[0]] = v;
    if (pb) m[pb[1] * n + pb[0]] = v;
  }
}

/** Standart maske cezası: uzun aynı renk dizileri, 2×2 bloklar, bulucuya benzeyen desen, renk dengesi. */
function penalty(m: Uint8Array, n: number): number {
  let s = 0;
  const at = (x: number, y: number) => m[y * n + x] ?? 0;
  for (let pass = 0; pass < 2; pass++)
    for (let a = 0; a < n; a++) {
      let run = 1;
      let hist = 0;
      for (let b = 0; b < n; b++) {
        const v = pass ? at(a, b) : at(b, a);
        if (b > 0) {
          const p = pass ? at(a, b - 1) : at(b - 1, a);
          if (v === p) {
            run++;
            if (run === 5) s += 3;
            else if (run > 5) s += 1;
          } else run = 1;
        }
        // 1011101 ve iki yanında 4 açık modül
        hist = ((hist << 1) | v) & 0x7ff;
        if (b >= 10 && (hist === 0x05d || hist === 0x5d0)) s += 40;
      }
    }
  for (let y = 0; y < n - 1; y++)
    for (let x = 0; x < n - 1; x++) {
      const v = at(x, y);
      if (v === at(x + 1, y) && v === at(x, y + 1) && v === at(x + 1, y + 1)) s += 3;
    }
  let dark = 0;
  for (const v of m) dark += v;
  s += Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
  return s;
}

/** SVG çizimi (4 modül sessiz alanla). */
export function qrSVG(q: QR, px = 6): string {
  const n = q.size;
  const w = (n + 8) * px;
  let d = '';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (q.mod[y * n + x]) d += `M${(x + 4) * px} ${(y + 4) * px}h${px}v${px}h-${px}z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" width="${w}" height="${w}" shape-rendering="crispEdges"><rect width="${w}" height="${w}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
