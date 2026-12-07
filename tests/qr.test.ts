import { describe, expect, it } from 'vitest';
import { encodeQR, type QR } from '../src/net/qr-encode';
import { decodeGrid, decodeQR, homography, type Pt } from '../src/net/qr-decode';
import { dataOrder, rsCorrect, rsEncode } from '../src/net/qr-core';

/** Belirlenimli sözde rastgele (testler her seferinde aynı çalışsın). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** QR'ı bir kamera görüntüsü gibi çizer: köşeler (sessiz alan dahil) verilen dörtgene, ışık eğimi, gürültü. */
function render(q: QR, W: number, H: number, corners: Pt[], seed = 1, mirror = false): Uint8ClampedArray {
  const n = q.size;
  const src: Pt[] = [
    { x: -4, y: -4 },
    { x: n + 4, y: -4 },
    { x: n + 4, y: n + 4 },
    { x: -4, y: n + 4 },
  ];
  const inv = homography(corners, src);
  if (!inv) throw new Error('homography');
  const r = rng(seed);
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (const [ox, oy] of [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.25, 0.75],
        [0.75, 0.75],
      ] as const) {
        const m = inv(x + ox, y + oy);
        let mx = Math.floor(m.x);
        const my = Math.floor(m.y);
        if (mirror) mx = n - 1 - mx;
        let v = 40; // kodun dışı: koyu arka plan (telefon çerçevesi, masa)
        if (m.x >= -4 && m.y >= -4 && m.x < n + 4 && m.y < n + 4) v = 235;
        if (mx >= 0 && my >= 0 && mx < n && my < n && q.mod[my * n + mx]) v = 25;
        acc += v;
      }
      const light = 0.6 + (0.4 * x) / W; // soldan sağa aydınlanan sahne
      const v = (acc / 4) * light + (r() - 0.5) * 24;
      const o = (y * W + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = v;
      d[o + 3] = 255;
    }
  return d;
}

const URL0 = 'https://thelogspace.github.io/Movestic-Pro/#rtc=';

describe('QR code (own encoder / decoder)', () => {
  it('Reed–Solomon corrects up to half the check bytes', () => {
    const r = rng(7);
    for (const ecc of [7, 10, 18, 26, 30]) {
      const data = Array.from({ length: 40 }, () => Math.floor(r() * 256));
      const blk = Uint8Array.from([...data, ...rsEncode(data, ecc)]);
      const bad = blk.slice();
      const pos = new Set<number>();
      while (pos.size < Math.floor(ecc / 2)) pos.add(Math.floor(r() * bad.length));
      for (const p of pos) bad[p] = (bad[p] ?? 0) ^ (1 + Math.floor(r() * 255));
      expect(rsCorrect(bad, ecc), `ecc ${ecc}`).toBe(true);
      expect([...bad]).toEqual([...blk]);
      // fazlası düzeltilemez (yanlış düzeltme yerine reddedilir)
      const worse = blk.slice();
      for (let i = 0; i < ecc; i++) worse[i * 2] = (worse[i * 2] ?? 0) ^ 0x5a;
      const ok = rsCorrect(worse, ecc);
      if (ok) expect([...worse]).not.toEqual([...blk]);
    }
  });

  it('grid round trip for many sizes, levels and UTF-8', () => {
    const texts = [
      'A',
      'ilmek',
      'Türkçe ğüşıöç İ — 漢字 🙂',
      URL0 + 'x'.repeat(140),
      'y'.repeat(400),
      'z'.repeat(1200),
    ];
    for (const t of texts)
      for (const ecl of ['L', 'M', 'Q', 'H'] as const) {
        const q = encodeQR(t, ecl, 40);
        if (!q) continue;
        expect(decodeGrid(q.mod, q.size), `${ecl} v${q.ver}`).toBe(t);
      }
  });

  it('survives damaged modules', () => {
    const t = URL0 + 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_'.repeat(4);
    const q = encodeQR(t, 'M');
    if (!q) throw new Error('encode');
    const order = dataOrder(q.ver);
    const r = rng(3);
    const m = q.mod.slice();
    for (let i = 0; i < order.length * 0.012; i++) {
      const idx = order[Math.floor(r() * order.length)] ?? 0;
      m[idx] = (m[idx] ?? 0) ^ 1;
    }
    expect(decodeGrid(m, q.size)).toBe(t);
  });

  it('reads a camera-like picture: tilted, in perspective, uneven light, noise', () => {
    const t = URL0 + 'Q2xhdWRlIG1hZGUgdGhpcyB0ZXN0IHBheWxvYWQgZm9yIGlsbWVrIFFS'.repeat(2);
    const q = encodeQR(t, 'M');
    if (!q) throw new Error('encode');
    const W = 640;
    const H = 480;
    const cases: Pt[][] = [
      // önden, düz
      [
        { x: 170, y: 90 },
        { x: 470, y: 90 },
        { x: 470, y: 390 },
        { x: 170, y: 390 },
      ],
      // 25° dönük
      (() => {
        const a = (25 * Math.PI) / 180;
        const c = { x: 320, y: 240 };
        return [
          [-150, -150],
          [150, -150],
          [150, 150],
          [-150, 150],
        ].map(([x = 0, y = 0]) => ({
          x: c.x + x * Math.cos(a) - y * Math.sin(a),
          y: c.y + x * Math.sin(a) + y * Math.cos(a),
        }));
      })(),
      // perspektif (telefon hafif eğik tutulmuş)
      [
        { x: 190, y: 70 },
        { x: 480, y: 110 },
        { x: 460, y: 400 },
        { x: 160, y: 420 },
      ],
      // ters (180°) ve küçük
      [
        { x: 430, y: 330 },
        { x: 230, y: 330 },
        { x: 230, y: 130 },
        { x: 430, y: 130 },
      ],
    ];
    cases.forEach((c, i) => {
      const data = render(q, W, H, c, i + 1);
      expect(decodeQR({ width: W, height: H, data }), `case ${i}`).toBe(t);
    });
  }, 30000); // birkaç tam boy görüntü çözülür: yük altındaki makinede 5 sn yetmeyebilir

  it('reads a mirrored picture (front camera)', () => {
    const t = 'ilmek:' + 'mirror-test-0123456789'.repeat(3);
    const q = encodeQR(t, 'M');
    if (!q) throw new Error('encode');
    const data = render(
      q,
      480,
      360,
      [
        { x: 110, y: 50 },
        { x: 370, y: 50 },
        { x: 370, y: 310 },
        { x: 110, y: 310 },
      ],
      9,
      true,
    );
    expect(decodeQR({ width: 480, height: 360, data })).toBe(t);
  });

  it('finds nothing in an empty picture', () => {
    const data = new Uint8ClampedArray(320 * 240 * 4).fill(128);
    expect(decodeQR({ width: 320, height: 240, data })).toBeNull();
  });
});
