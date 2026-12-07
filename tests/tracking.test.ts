import { describe, expect, it } from 'vitest';
import { backProject, findBlobs, matchBlobs, meanShift, regionHist, smoothBlob } from '../src/nodes/tracking/blobs';

/** w×h RGBA maske; fill(x,y) true olan pikseller beyaz (a=255). y=0 alt satır. */
function mask(w: number, h: number, fill: (x: number, y: number) => boolean): Uint8Array {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fill(x, y)) d[(y * w + x) * 4 + 3] = 255;
  return d;
}

describe('findBlobs', () => {
  it('finds separate regions, largest first, with box and centre', () => {
    const d = mask(20, 10, (x, y) => (x >= 2 && x < 6 && y >= 2 && y < 6) || (x >= 10 && x < 18 && y >= 1 && y < 9));
    const b = findBlobs(d, 20, 10, { minArea: 0 });
    expect(b.length).toBe(2);
    expect(b[0]?.area).toBeCloseTo(64 / 200);
    expect(b[0]?.x).toBeCloseTo(14 / 20);
    expect(b[0]?.y).toBeCloseTo(5 / 10);
    expect(b[1]?.x0).toBeCloseTo(2 / 20);
    expect(b[1]?.x1).toBeCloseTo(6 / 20);
  });
  it('reports extremes: top is the highest row (head), left/right the outer columns (hands)', () => {
    // T biçimi: gövde ortada, kollar y=5'te yana açık, baş en üstte x=10
    const d = mask(
      21,
      12,
      (x, y) => (x >= 9 && x <= 11 && y <= 8) || (y === 5 && x >= 2 && x <= 18) || (x === 10 && y <= 11),
    );
    const [b] = findBlobs(d, 21, 12, { minArea: 0 });
    expect(b?.top[0]).toBeCloseTo(10.5 / 21);
    expect(b?.top[1]).toBeCloseTo(11.5 / 12);
    expect(b?.left[0]).toBeCloseTo(2.5 / 21);
    expect(b?.left[1]).toBeCloseTo(5.5 / 12);
    expect(b?.right[0]).toBeCloseTo(18.5 / 21);
  });
  it('drops regions below the minimum area and limits the count', () => {
    const d = mask(10, 10, (x, y) => (x === 0 && y === 0) || (x >= 4 && y >= 4) || (x === 9 && y === 0));
    expect(findBlobs(d, 10, 10, { minArea: 0.05 }).length).toBe(1);
    expect(findBlobs(d, 10, 10, { minArea: 0, max: 2 }).length).toBe(2);
  });
});

describe('matchBlobs / smoothBlob', () => {
  const mk = (x: number, y: number) =>
    findBlobs(
      mask(10, 10, (a, b) => a === x && b === y),
      10,
      10,
      { minArea: 0 },
    )[0]!;
  it('keeps the previous order by nearest centre and drops far jumps', () => {
    const a = mk(1, 1);
    const b = mk(8, 8);
    expect(matchBlobs([a, b], [mk(8, 7), mk(1, 2)]).map((o) => Math.floor(o.x * 10))).toEqual([1, 8]);
    expect(matchBlobs([a], [mk(9, 9)]).length).toBe(1); // uzak olan sona eklenir
  });
  it('smooths between two states', () => {
    const s = smoothBlob(mk(0, 0), mk(8, 0), 0.5);
    expect(s.x).toBeCloseTo(4.5 / 10);
  });
});

describe('object tracking', () => {
  // kırmızı kare gri zeminde; histogram kırmızıyı öne çıkarır, mean-shift kareyi izler
  function scene(cx: number, cy: number): Uint8Array {
    const w = 40;
    const h = 30;
    const d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const inside = Math.abs(x - cx) < 4 && Math.abs(y - cy) < 4;
        d.set(inside ? [230, 30, 40, 255] : [90, 95, 100, 255], i);
      }
    return d;
  }
  it('learns the region colour and follows it when it moves', () => {
    const hist = regionHist(scene(10, 10), 40, 30, { cx: 10, cy: 10, w: 8, h: 8 });
    const p = backProject(scene(15, 13), 40, 30, hist);
    const r = meanShift(p, 40, 30, { cx: 10, cy: 10, w: 10, h: 10 });
    expect(Math.abs(r.cx - 15)).toBeLessThan(1);
    expect(Math.abs(r.cy - 13)).toBeLessThan(1);
    expect(r.mass).toBeGreaterThan(0.3);
  });
  it('background colours get no weight', () => {
    const hist = regionHist(scene(10, 10), 40, 30, { cx: 10, cy: 10, w: 8, h: 8 });
    const p = backProject(scene(10, 10), 40, 30, hist);
    expect(p[0]).toBe(0);
    expect(p[10 * 40 + 10]).toBeGreaterThan(0.9);
  });
});

describe('gpuKind', () => {
  it('tells dedicated, integrated and software renderers apart', async () => {
    const { gpuKind } = await import('../src/core/gl/context');
    expect(gpuKind('NVIDIA GeForce RTX 4060 Laptop GPU')).toBe('discrete');
    expect(gpuKind('Intel(R) UHD Graphics 770')).toBe('integrated');
    expect(gpuKind('Intel(R) Arc(TM) A770 Graphics')).toBe('discrete');
    expect(gpuKind('AMD Radeon(TM) Graphics')).toBe('integrated');
    expect(gpuKind('Mali-G78')).toBe('integrated');
    expect(gpuKind('Vulkan 1.3.0 (SwiftShader Device (Subzero)')).toBe('soft');
  });
});
