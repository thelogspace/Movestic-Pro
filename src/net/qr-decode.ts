import {
  blockLayout,
  dataOrder,
  formatPositions,
  maskHit,
  nearestFormat,
  nearestVersion,
  rsCorrect,
  sizeOf,
} from './qr-core';

/**
 * Kamera görüntüsünden QR okuma (kendi uygulamamız). Adımlar: gri ton → blok tabanlı uyarlamalı eşik →
 * satır taramasıyla 1:1:3:1:1 bulucu desenleri → dik üçgen oluşturan üçlü → sağ alt hizalama deseni →
 * perspektif dönüşümüyle modül örnekleme → biçim / sürüm bilgisi → maske, bloklar, Reed–Solomon → metin.
 * Telefon ekranındaki kodu dizüstü kamerasına tutmak gibi önden, iyi aydınlatılmış görüntüler için ayarlıdır.
 */

export interface Img {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

interface Bin {
  w: number;
  h: number;
  /** 1 = koyu */
  b: Uint8Array;
}

/** RGBA → gri (en çok maxW genişlikte, gerekirse küçültülür). */
function gray(img: Img, maxW: number): { w: number; h: number; g: Uint8Array } {
  const k = Math.max(1, Math.ceil(img.width / maxW));
  const w = Math.floor(img.width / k);
  const h = Math.floor(img.height / k);
  const g = new Uint8Array(w * h);
  const d = img.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const o = ((y * k + j) * img.width + x * k + i) * 4;
          s += (d[o] ?? 0) * 77 + (d[o + 1] ?? 0) * 150 + (d[o + 2] ?? 0) * 29;
        }
      g[y * w + x] = s / (256 * k * k);
    }
  return { w, h, g };
}

/** Blok tabanlı eşik: 8×8 bloklarda koyu noktayı bulur, 5×5 komşu blok ortalamasıyla eşikler. */
function binarize(w: number, h: number, g: Uint8Array): Bin {
  const B = 8;
  const bw = Math.ceil(w / B);
  const bh = Math.ceil(h / B);
  const bp = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++) {
      let mn = 255;
      let mx = 0;
      let sum = 0;
      let cnt = 0;
      for (let y = by * B; y < Math.min(h, by * B + B); y++)
        for (let x = bx * B; x < Math.min(w, bx * B + B); x++) {
          const v = g[y * w + x] ?? 0;
          if (v < mn) mn = v;
          if (v > mx) mx = v;
          sum += v;
          cnt++;
        }
      let avg = sum / Math.max(1, cnt);
      if (mx - mn <= 24) {
        // düz blok: açık kabul et, komşular koyuysa onlara uy
        avg = mn / 2;
        if (by > 0 && bx > 0) {
          const nb =
            ((bp[(by - 1) * bw + bx] ?? 0) + 2 * (bp[by * bw + bx - 1] ?? 0) + (bp[(by - 1) * bw + bx - 1] ?? 0)) / 4;
          if (mn < nb) avg = nb;
        }
      }
      bp[by * bw + bx] = avg;
    }
  const b = new Uint8Array(w * h);
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++) {
      const cx = Math.min(Math.max(bx, 2), Math.max(2, bw - 3));
      const cy = Math.min(Math.max(by, 2), Math.max(2, bh - 3));
      let s = 0;
      let c = 0;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const xx = cx + i;
          const yy = cy + j;
          if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
          s += bp[yy * bw + xx] ?? 0;
          c++;
        }
      const th = s / Math.max(1, c);
      for (let y = by * B; y < Math.min(h, by * B + B); y++)
        for (let x = bx * B; x < Math.min(w, bx * B + B); x++) b[y * w + x] = (g[y * w + x] ?? 0) <= th ? 1 : 0;
    }
  return { w, h, b };
}

export interface Pt {
  x: number;
  y: number;
}
interface Finder extends Pt {
  ms: number;
  n: number;
}

function ratioOk(s: number[]): boolean {
  let total = 0;
  for (const v of s) {
    if (!v) return false;
    total += v;
  }
  if (total < 7) return false;
  const m = total / 7;
  const tol = m / 2;
  return (
    Math.abs(m - (s[0] ?? 0)) < tol &&
    Math.abs(m - (s[1] ?? 0)) < tol &&
    Math.abs(3 * m - (s[2] ?? 0)) < 3 * tol &&
    Math.abs(m - (s[3] ?? 0)) < tol &&
    Math.abs(m - (s[4] ?? 0)) < tol
  );
}

/** Merkezden iki yöne koşu sayarak 1:1:3:1:1 doğrular; yeni merkez ya da NaN. (dx,dy) tarama yönü. */
function cross(bin: Bin, cx: number, cy: number, dx: number, dy: number, maxC: number, total0: number): number {
  const { w, h, b } = bin;
  const at = (k: number) => {
    const x = cx + dx * k;
    const y = cy + dy * k;
    return x < 0 || y < 0 || x >= w || y >= h ? -1 : (b[y * w + x] ?? 0);
  };
  const s = [0, 0, 0, 0, 0];
  let k = 0;
  while (at(k) === 1) {
    s[2] = (s[2] ?? 0) + 1;
    k--;
  }
  if (at(k) < 0) return NaN;
  while (at(k) === 0 && (s[1] ?? 0) <= maxC) {
    s[1] = (s[1] ?? 0) + 1;
    k--;
  }
  if (at(k) < 0 || (s[1] ?? 0) > maxC) return NaN;
  while (at(k) === 1 && (s[0] ?? 0) <= maxC) {
    s[0] = (s[0] ?? 0) + 1;
    k--;
  }
  if ((s[0] ?? 0) > maxC) return NaN;
  k = 1;
  while (at(k) === 1) {
    s[2] = (s[2] ?? 0) + 1;
    k++;
  }
  if (at(k) < 0) return NaN;
  while (at(k) === 0 && (s[3] ?? 0) < maxC) {
    s[3] = (s[3] ?? 0) + 1;
    k++;
  }
  if (at(k) < 0 || (s[3] ?? 0) >= maxC) return NaN;
  while (at(k) === 1 && (s[4] ?? 0) < maxC) {
    s[4] = (s[4] ?? 0) + 1;
    k++;
  }
  if ((s[4] ?? 0) >= maxC) return NaN;
  const total = s.reduce((a, v) => a + v, 0);
  if (5 * Math.abs(total - total0) >= 2 * total0) return NaN;
  if (!ratioOk(s)) return NaN;
  return k - (s[4] ?? 0) - (s[3] ?? 0) - (s[2] ?? 0) / 2;
}

function findFinders(bin: Bin): Finder[] {
  const { w, h, b } = bin;
  const out: Finder[] = [];
  const add = (x: number, y: number, ms: number) => {
    for (const f of out)
      if (Math.abs(f.x - x) <= ms && Math.abs(f.y - y) <= ms && Math.abs(f.ms - ms) <= Math.max(1, f.ms)) {
        f.x = (f.x * f.n + x) / (f.n + 1);
        f.y = (f.y * f.n + y) / (f.n + 1);
        f.ms = (f.ms * f.n + ms) / (f.n + 1);
        f.n++;
        return;
      }
    out.push({ x, y, ms, n: 1 });
  };
  const handle = (s: number[], endX: number, y: number) => {
    const total = s.reduce((a, v) => a + v, 0);
    const cx0 = Math.round(endX - (s[4] ?? 0) - (s[3] ?? 0) - (s[2] ?? 0) / 2);
    const dy = cross(bin, cx0, y, 0, 1, s[2] ?? 0, total);
    if (Number.isNaN(dy)) return;
    const cy = Math.round(y + dy);
    const dx = cross(bin, cx0, cy, 1, 0, s[2] ?? 0, total);
    if (Number.isNaN(dx)) return;
    add(cx0 + dx, y + dy, total / 7);
  };
  for (let y = 0; y < h; y++) {
    let s = [0, 0, 0, 0, 0];
    let cur = 0;
    for (let x = 0; x <= w; x++) {
      const d = x < w ? (b[y * w + x] ?? 0) : 0;
      if (d) {
        if (cur % 2 === 1) cur++;
        s[cur] = (s[cur] ?? 0) + 1;
      } else if (cur % 2 === 0) {
        if (cur === 4) {
          if (ratioOk(s)) handle(s, x, y);
          s = [s[2] ?? 0, s[3] ?? 0, s[4] ?? 0, 1, 0];
          cur = 3;
        } else if ((s[cur] ?? 0) > 0) {
          cur++;
          s[cur] = (s[cur] ?? 0) + 1;
        }
      } else s[cur] = (s[cur] ?? 0) + 1;
    }
  }
  return out;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Dik ikizkenar üçgene en çok benzeyen üçlüler (en iyisi başta), yönlendirilmiş: [sol üst, sağ üst, sol alt]. */
function triples(fs: Finder[]): [Finder, Finder, Finder][] {
  const strong = fs.filter((f) => f.n >= 2);
  const pool = (strong.length >= 3 ? strong : fs).sort((a, b) => b.n - a.n).slice(0, 10);
  const res: { s: number; t: [Finder, Finder, Finder] }[] = [];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      for (let k = j + 1; k < pool.length; k++) {
        const a = pool[i] as Finder;
        const b = pool[j] as Finder;
        const c = pool[k] as Finder;
        const mss = [a.ms, b.ms, c.ms];
        if (Math.max(...mss) / Math.min(...mss) > 1.5) continue;
        // dik açının köşesi: karşısındaki kenar en uzun olan
        const pts: [Finder, Finder, Finder][] = [
          [a, b, c],
          [b, a, c],
          [c, a, b],
        ];
        let best: [Finder, Finder, Finder] | null = null;
        let bs = Infinity;
        for (const [tl, p, q] of pts) {
          const l1 = dist(tl, p);
          const l2 = dist(tl, q);
          const hyp = dist(p, q);
          const sc = Math.abs(1 - (hyp * hyp) / (l1 * l1 + l2 * l2)) + 0.5 * Math.abs(1 - l1 / l2);
          if (sc < bs) {
            bs = sc;
            best = [tl, p, q];
          }
        }
        if (!best || bs > 0.6) continue;
        const [tl, p, q] = best;
        if (Math.min(dist(tl, p), dist(tl, q)) / tl.ms < 10) continue;
        // yön: sağ üst, sol üstten bakınca saat yönünde olan
        const crs = (p.x - tl.x) * (q.y - tl.y) - (p.y - tl.y) * (q.x - tl.x);
        res.push({ s: bs, t: crs > 0 ? [tl, p, q] : [tl, q, p] });
      }
  return res.sort((x, y) => x.s - y.s).map((r) => r.t);
}

/** 4 nokta eşlemesinden perspektif dönüşümü (modül uzayı → görüntü). */
export function homography(src: Pt[], dst: Pt[]): ((x: number, y: number) => Pt) | null {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const s = src[i] as Pt;
    const d = dst[i] as Pt;
    A.push([s.x, s.y, 1, 0, 0, 0, -s.x * d.x, -s.y * d.x, d.x]);
    A.push([0, 0, 0, s.x, s.y, 1, -s.x * d.y, -s.y * d.y, d.y]);
  }
  // Gauss eleme (kısmi pivot)
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r]?.[c] ?? 0) > Math.abs(A[p]?.[c] ?? 0)) p = r;
    const rowP = A[p] as number[];
    if (Math.abs(rowP[c] ?? 0) < 1e-12) return null;
    [A[c], A[p]] = [rowP, A[c] as number[]];
    const rc = A[c] as number[];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const rr = A[r] as number[];
      const f = (rr[c] ?? 0) / (rc[c] ?? 1);
      for (let k = c; k < 9; k++) rr[k] = (rr[k] ?? 0) - f * (rc[k] ?? 0);
    }
  }
  const h = A.map((r, i) => (r[8] ?? 0) / (r[i] ?? 1));
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, hh = 0] = h;
  return (x, y) => {
    const z = g * x + hh * y + 1;
    return { x: (a * x + b * y + c) / z, y: (d * x + e * y + f) / z };
  };
}

/**
 * Sağ alt hizalama desenini tahmini yerin çevresinde 5×5 şablonla arar. Perspektifte gerçek yer tahminden
 * uzaklaşabildiği için pencere geniştir; en yüksek puanlılar arasından tahmine en yakını seçilir.
 */
function findAlign(bin: Bin, est: Pt, u: Pt, v: Pt, ms: number, span: number): Pt | null {
  const { w, h, b } = bin;
  const r = Math.ceil(Math.max(ms * 8, span * 0.15));
  let best: Pt | null = null;
  let bs = -1;
  let bd = Infinity;
  for (let oy = -r; oy <= r; oy++)
    for (let ox = -r; ox <= r; ox++) {
      const px = est.x + ox;
      const py = est.y + oy;
      let sc = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = Math.round(px + dx * u.x + dy * v.x);
          const y = Math.round(py + dx * u.y + dy * v.y);
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const want = Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0;
          if ((b[y * w + x] ?? 0) === want) sc++;
        }
      const d = ox * ox + oy * oy;
      if (sc > bs || (sc === bs && d < bd)) {
        bs = sc;
        bd = d;
        best = { x: px, y: py };
      }
    }
  if (bs < 23 || !best) return null;
  // aynı puanlı komşuların ortası (desenin tam merkezi)
  let sx = 0;
  let sy = 0;
  let c = 0;
  const R = Math.ceil(ms);
  for (let oy = -R; oy <= R; oy++)
    for (let ox = -R; ox <= R; ox++) {
      const px = best.x + ox;
      const py = best.y + oy;
      let sc = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = Math.round(px + dx * u.x + dy * v.x);
          const y = Math.round(py + dx * u.y + dy * v.y);
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          if ((b[y * w + x] ?? 0) === (Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0)) sc++;
        }
      if (sc === bs) {
        sx += px;
        sy += py;
        c++;
      }
    }
  return c ? { x: sx / c, y: sy / c } : best;
}

function sample(bin: Bin, tri: [Finder, Finder, Finder], forceVer?: number): Uint8Array[] {
  const [tl, tr, bl] = tri;
  const ms = (tl.ms + tr.ms + bl.ms) / 3;
  let ver = forceVer ?? 0;
  if (!ver) {
    const dim = Math.round((dist(tl, tr) / ms + dist(tl, bl) / ms) / 2) + 7;
    ver = Math.round((dim - 17) / 4);
  }
  const outs: Uint8Array[] = [];
  for (const vv of forceVer ? [ver] : [ver, ver - 1, ver + 1]) {
    if (vv < 1 || vv > 40) continue;
    const n = sizeOf(vv);
    const k = n - 7;
    const u = { x: (tr.x - tl.x) / k, y: (tr.y - tl.y) / k };
    const v = { x: (bl.x - tl.x) / k, y: (bl.y - tl.y) / k };
    const src: Pt[] = [
      { x: 3.5, y: 3.5 },
      { x: n - 3.5, y: 3.5 },
      { x: 3.5, y: n - 3.5 },
    ];
    const dst: Pt[] = [tl, tr, bl];
    let ap: Pt | null = null;
    if (vv >= 2) {
      const est = { x: tl.x + (n - 10) * (u.x + v.x), y: tl.y + (n - 10) * (u.y + v.y) };
      ap = findAlign(bin, est, u, v, ms, Math.max(dist(tl, tr), dist(tl, bl)));
    }
    if (ap) {
      src.push({ x: n - 6.5, y: n - 6.5 });
      dst.push(ap);
    } else {
      src.push({ x: n - 3.5, y: n - 3.5 });
      dst.push({ x: tr.x + bl.x - tl.x, y: tr.y + bl.y - tl.y });
    }
    const H = homography(src, dst);
    if (!H) continue;
    const m = new Uint8Array(n * n);
    let ok = true;
    for (let y = 0; y < n && ok; y++)
      for (let x = 0; x < n; x++) {
        const p = H(x + 0.5, y + 0.5);
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        if (ix < 0 || iy < 0 || ix >= bin.w || iy >= bin.h) {
          ok = false;
          break;
        }
        m[y * n + x] = bin.b[iy * bin.w + ix] ?? 0;
      }
    if (ok) outs.push(m);
  }
  return outs;
}

/* ---------- modül ızgarasından metne ---------- */

class Bits {
  i = 0;
  constructor(private d: Uint8Array) {}
  left = (): number => this.d.length * 8 - this.i;
  read(n: number): number {
    let v = 0;
    for (let k = 0; k < n; k++) {
      const by = this.d[this.i >>> 3] ?? 0;
      v = (v << 1) | ((by >>> (7 - (this.i & 7))) & 1);
      this.i++;
    }
    return v;
  }
}

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

/** Örneklenmiş modüllerden metin; sürüm bilgisi başka sürüm diyorsa { ver } döner. */
export function decodeGrid(mod: Uint8Array, n: number): string | { ver: number } | null {
  const ver = (n - 17) / 4;
  if (!Number.isInteger(ver) || ver < 1 || ver > 40) return null;
  const at = (x: number, y: number) => mod[y * n + x] ?? 0;
  if (ver >= 7) {
    let va = 0;
    let vb = 0;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      va |= at(a, b) << i;
      vb |= at(b, a) << i;
    }
    const vv = nearestVersion(va) ?? nearestVersion(vb);
    if (vv && vv !== ver) return { ver: vv };
  }
  const [pa, pb] = formatPositions(ver);
  let fa = 0;
  let fb = 0;
  for (let i = 0; i < 15; i++) {
    const p = pa[i];
    const q = pb[i];
    if (p) fa |= at(p[0], p[1]) << i;
    if (q) fb |= at(q[0], q[1]) << i;
  }
  const fmt = nearestFormat(fa) ?? nearestFormat(fb);
  if (!fmt) return null;
  const L = blockLayout(ver, fmt.ecl);
  const order = dataOrder(ver);
  const cw = new Uint8Array(L.total);
  for (let i = 0; i < L.total * 8 && i < order.length; i++) {
    const idx = order[i] ?? 0;
    let bit = mod[idx] ?? 0;
    if (maskHit(fmt.mask, idx % n, Math.floor(idx / n))) bit ^= 1;
    if (bit) cw[i >>> 3] = (cw[i >>> 3] ?? 0) | (0x80 >>> (i & 7));
  }
  // iç içe dizilmiş blokları ayır, düzelt
  const nb = L.data.length;
  const blocks = L.data.map((len) => new Uint8Array(len + L.ecc));
  let k = 0;
  const maxLen = Math.max(...L.data);
  for (let i = 0; i < maxLen; i++)
    for (let j = 0; j < nb; j++) if (i < (L.data[j] ?? 0)) (blocks[j] as Uint8Array)[i] = cw[k++] ?? 0;
  for (let i = 0; i < L.ecc; i++)
    for (let j = 0; j < nb; j++) (blocks[j] as Uint8Array)[(L.data[j] ?? 0) + i] = cw[k++] ?? 0;
  const data: number[] = [];
  for (let j = 0; j < nb; j++) {
    const bl = blocks[j] as Uint8Array;
    if (!rsCorrect(bl, L.ecc)) return null;
    for (let i = 0; i < (L.data[j] ?? 0); i++) data.push(bl[i] ?? 0);
  }
  // kesimleri oku
  const br = new Bits(Uint8Array.from(data));
  const bytes: number[] = [];
  let txt = '';
  const flush = () => {
    if (bytes.length) txt += new TextDecoder().decode(Uint8Array.from(bytes));
    bytes.length = 0;
  };
  const cc = (a: number, b: number, c: number) => (ver < 10 ? a : ver < 27 ? b : c);
  while (br.left() >= 4) {
    const mode = br.read(4);
    if (mode === 0) break;
    if (mode === 4) {
      const len = br.read(cc(8, 16, 16));
      if (br.left() < len * 8) return null;
      for (let i = 0; i < len; i++) bytes.push(br.read(8));
    } else if (mode === 2) {
      flush();
      let len = br.read(cc(9, 11, 13));
      while (len >= 2) {
        const v = br.read(11);
        txt += (ALNUM[Math.floor(v / 45)] ?? '') + (ALNUM[v % 45] ?? '');
        len -= 2;
      }
      if (len) txt += ALNUM[br.read(6)] ?? '';
    } else if (mode === 1) {
      flush();
      let len = br.read(cc(10, 12, 14));
      while (len >= 3) {
        txt += String(br.read(10)).padStart(3, '0');
        len -= 3;
      }
      if (len === 2) txt += String(br.read(7)).padStart(2, '0');
      else if (len === 1) txt += String(br.read(4));
    } else if (mode === 7) br.read(8);
    else break;
  }
  flush();
  return txt;
}

/** Görüntüdeki QR kodunu okur; bulamazsa null. */
export function decodeQR(img: Img, maxW = 800): string | null {
  const { w, h, g } = gray(img, maxW);
  const bin = binarize(w, h, g);
  const fs = findFinders(bin);
  if (fs.length < 3) return null;
  for (const tri of triples(fs).slice(0, 4)) {
    for (const m of sample(bin, tri)) {
      const n = Math.round(Math.sqrt(m.length));
      const r = tryGrid(m, n);
      if (typeof r === 'string') return r;
      if (r && typeof r === 'object')
        for (const m2 of sample(bin, tri, r.ver)) {
          const r2 = tryGrid(m2, sizeOf(r.ver));
          if (typeof r2 === 'string') return r2;
        }
    }
  }
  return null;
}

/** Izgarayı olduğu gibi, olmazsa ayna görüntüsünü (ön kamera) dener. */
function tryGrid(m: Uint8Array, n: number): string | { ver: number } | null {
  const r = decodeGrid(m, n);
  if (typeof r === 'string') return r;
  const t = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) t[x * n + y] = m[y * n + x] ?? 0;
  const r2 = decodeGrid(t, n);
  return typeof r2 === 'string' ? r2 : (r ?? r2);
}
