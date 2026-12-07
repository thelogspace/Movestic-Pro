import { piece } from '../src/nodes/mapping/split';
import { describe, expect, it } from 'vitest';
import { gridOf, gridPts, inside, parsePts, ptsStr, resample, warpAt } from '../src/nodes/mapping/warp-math';

describe('mesh warp math', () => {
  it('an untouched grid is the identity, linear and smooth', () => {
    const g = gridPts(4);
    for (const [u, v] of [
      [0, 0],
      [0.3, 0.7],
      [1, 1],
      [0.55, 0.12],
    ] as const) {
      for (const s of [false, true]) {
        const p = warpAt(g, 4, u, v, s);
        expect(p[0]).toBeCloseTo(u, 6);
        expect(p[1]).toBeCloseTo(v, 6);
      }
    }
  });
  it('passes through every control point', () => {
    const g = gridPts(3).map(([x, y]) => [x + Math.sin(y * 3) * 0.1, y + x * x * 0.2] as [number, number]);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const p = warpAt(g, 3, i / 2, j / 2, true);
        expect(p[0]).toBeCloseTo(g[j * 3 + i]?.[0] ?? 0, 6);
        expect(p[1]).toBeCloseTo(g[j * 3 + i]?.[1] ?? 0, 6);
      }
  });
  it('keeps the shape when the point count changes', () => {
    const g = gridPts(3).map(([x, y]) => [x * 0.8 + 0.1, y * 0.6 + x * 0.1] as [number, number]);
    const r = resample(g, 3, 5, false);
    expect(r.length).toBe(25);
    expect(r[0]).toEqual(g[0]);
    expect(r[24]?.[0]).toBeCloseTo(g[8]?.[0] ?? 0, 6);
    const mid = warpAt(r, 5, 0.37, 0.61, false);
    const ref = warpAt(g, 3, 0.37, 0.61, false);
    expect(mid[0]).toBeCloseTo(ref[0], 6);
  });
  it('stores points as text and falls back to a regular grid', () => {
    const g = gridPts(3);
    expect(parsePts(ptsStr(g))).toEqual(g);
    expect(gridOf('junk', 3)).toEqual(g);
    expect(gridOf(ptsStr(gridPts(4)), 3)).toEqual(g); // sayı tutmuyor
  });
  it('point in polygon', () => {
    const sq: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    expect(inside(sq, 0.5, 0.5)).toBe(true);
    expect(inside(sq, 1.5, 0.5)).toBe(false);
  });
});

describe('projector split', () => {
  it('pieces with overlap cover the full width exactly', () => {
    for (const c of [1, 2, 3, 4]) {
      for (const o of [0, 0.1, 0.25]) {
        const first = piece(c, o, 0);
        const last = piece(c, o, c - 1);
        expect(first[0]).toBeCloseTo(0, 9);
        expect(last[0] + last[1]).toBeCloseTo(1, 9);
        for (let i = 1; i < c; i++) {
          const a = piece(c, o, i - 1);
          const b = piece(c, o, i);
          // neighbours share exactly o of a piece
          expect((a[0] + a[1] - b[0]) / a[1]).toBeCloseTo(c > 1 ? o : 0, 9);
        }
      }
    }
  });
  it('clamps the piece index and ignores overlap for a single piece', () => {
    expect(piece(2, 0.2, 9)).toEqual(piece(2, 0.2, 1));
    expect(piece(1, 0.3, 0)).toEqual([0, 1]);
  });
});
