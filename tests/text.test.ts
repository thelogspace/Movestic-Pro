import { describe, expect, it } from 'vitest';
import {
  ANIM,
  ANIM_COUNT,
  applyAnim,
  localProgress,
  newFx,
  orderRanks,
  timelineAt,
  type AnimParams,
} from '../src/nodes/text/text-animator';
import { graphemes, layoutText } from '../src/nodes/text/text-layout';
import { maskToSdf } from '../src/nodes/text/glyph-sdf';

const AP = (kind: number): AnimParams => ({ kind, easing: 1, amount: 1, em: 100, lineH: 1, time: 0, started: true });

describe('timelineAt', () => {
  const tl = { mode: 0, duration: 1, hold: 1, manual: 0 };
  it('loop: in → hold → out', () => {
    expect(timelineAt(0.5, tl)).toEqual({ g: 0.5, out: false });
    expect(timelineAt(1.5, tl)).toEqual({ g: 1, out: false });
    expect(timelineAt(2.5, tl).out).toBe(true);
    expect(timelineAt(2.5, tl).g).toBeCloseTo(0.5);
  });
  it('once stays at 1', () => {
    expect(timelineAt(10, { ...tl, mode: 1 }).g).toBe(1);
  });
  it('manual uses the progress value, clamped', () => {
    expect(timelineAt(3, { ...tl, mode: 2, manual: 0.3 }).g).toBeCloseTo(0.3);
    expect(timelineAt(3, { ...tl, mode: 2, manual: 4 }).g).toBe(1);
  });
});

describe('orderRanks', () => {
  it('forward and reverse span 0..1', () => {
    expect(Array.from(orderRanks(3, 0))).toEqual([0, 0.5, 1]);
    expect(Array.from(orderRanks(3, 1))).toEqual([1, 0.5, 0]);
  });
  it('center-out shares ranks for symmetric pairs', () => {
    const r = orderRanks(5, 2);
    expect(r[2]).toBe(0);
    expect(r[1]).toBe(r[3]);
    expect(r[0]).toBe(1);
  });
  it('random is a permutation of ranks and deterministic', () => {
    const a = orderRanks(8, 4, 3);
    expect(Array.from(a)).toEqual(Array.from(orderRanks(8, 4, 3)));
    expect(new Set(Array.from(a)).size).toBe(8);
  });
});

describe('localProgress', () => {
  it('overlap 1 animates all units together', () => {
    expect(localProgress(0.5, 0, 1, 10)).toBeCloseTo(0.5);
    expect(localProgress(0.5, 1, 1, 10)).toBeCloseTo(0.5);
  });
  it('overlap 0 runs units in sequence', () => {
    expect(localProgress(0.05, 1, 0, 10)).toBe(0);
    expect(localProgress(1, 1, 0, 10)).toBeCloseTo(1, 9);
  });
});

describe('applyAnim', () => {
  it('every animation lands on the rest pose at p = 1', () => {
    for (let k = 0; k < ANIM_COUNT; k++) {
      const f = applyAnim(newFx(), AP(k), 1, 0.37);
      expect(f.alpha, `anim ${k}`).toBeCloseTo(1, 3);
      expect(Math.abs(f.dx) + Math.abs(f.dy), `anim ${k}`).toBeLessThan(1e-3);
      expect(f.sx, `anim ${k}`).toBeCloseTo(1, 3);
      expect(f.scramble, `anim ${k}`).toBe(-1);
    }
  });
  it('fade starts invisible', () => {
    expect(applyAnim(newFx(), AP(ANIM.fade), 0, 0).alpha).toBe(0);
  });
});

describe('layoutText', () => {
  const measure = (s: string) => graphemes(s).length * 10;
  it('splits lines and words and advances the pen', () => {
    const L = layoutText('ab cd\nef', measure, 0);
    expect(L.lines).toBe(2);
    expect(L.words).toBe(3);
    expect(L.glyphs.map((g) => g.ch).join('')).toBe('abcdef');
    expect(L.glyphs[1]?.x).toBe(10);
    expect(L.lineWidths[0]).toBe(50);
    expect(L.maxWidth).toBe(50);
  });
  it('keeps Turkish letters and emoji as single units', () => {
    expect(graphemes('İğ👍🏽')).toHaveLength(3);
  });
});

describe('maskToSdf', () => {
  it('inside is above the edge value, outside below', () => {
    const w = 32;
    const h = 32;
    const m = new Float32Array(w * h);
    for (let y = 10; y < 22; y++) for (let x = 10; x < 22; x++) m[y * w + x] = 1;
    const sdf = maskToSdf(m, w, h, 8);
    const at = (x: number, y: number) => sdf[y * w + x] ?? 0;
    const edge = 255 * (1 - 0.25);
    expect(at(16, 16)).toBeGreaterThan(edge);
    expect(at(2, 2)).toBeLessThan(edge);
    expect(at(16, 16)).toBeGreaterThan(at(6, 16));
    expect(at(6, 16)).toBeGreaterThan(at(1, 16));
  });
});
