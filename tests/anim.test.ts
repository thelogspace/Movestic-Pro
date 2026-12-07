import { describe, expect, it } from 'vitest';
import { animTime, easeK, keyAt, moveKey, normalizeAnim, sample, setKey, type Key } from '../src/live/anim';

const K = (t: number, v: number, e = 0): Key => ({ t, v, e });

describe('timeline keyframes', () => {
  it('samples linearly between keys and holds outside them', () => {
    const k = [K(1, 0), K(3, 10)];
    expect(sample(k, 0)).toBe(0);
    expect(sample(k, 1)).toBe(0);
    expect(sample(k, 2)).toBeCloseTo(5);
    expect(sample(k, 3)).toBe(10);
    expect(sample(k, 9)).toBe(10);
    expect(sample([], 1)).toBe(0);
    expect(sample([K(2, 7)], 0)).toBe(7);
  });

  it('applies the easing of the segment start key', () => {
    expect(sample([K(0, 0, 4), K(2, 10)], 1.99)).toBe(0); // basamak
    expect(sample([K(0, 0, 1), K(2, 10)], 1)).toBeCloseTo(5); // yumuşak: ortada yarı
    expect(sample([K(0, 0, 2), K(2, 10)], 1)).toBeLessThan(5); // hızlanarak
    expect(sample([K(0, 0, 3), K(2, 10)], 1)).toBeGreaterThan(5); // yavaşlayarak
    for (let e = 0; e < 4; e++) {
      expect(easeK(e, 0)).toBeCloseTo(0);
      expect(easeK(e, 1)).toBeCloseTo(1);
    }
  });

  it('finds the right segment with many keys', () => {
    const k = Array.from({ length: 50 }, (_, i) => K(i, i * 2));
    expect(sample(k, 20.5)).toBeCloseTo(41);
    expect(sample(k, 48.25)).toBeCloseTo(96.5);
  });

  it('maps project time to timeline time per mode', () => {
    expect(animTime(12, 10, 0)).toBeCloseTo(2);
    expect(animTime(12, 10, 1)).toBe(10);
    expect(animTime(12, 10, 2)).toBeCloseTo(8);
    expect(animTime(25, 10, 2)).toBeCloseTo(5);
    expect(animTime(-1, 10, 0)).toBe(0);
  });

  it('adds, replaces and moves keys keeping them sorted', () => {
    let k = setKey([], 2, 5);
    k = setKey(k, 0, 1);
    k = setKey(k, 4, 9);
    expect(k.map((x) => x.t)).toEqual([0, 2, 4]);
    k = setKey(k, 2.01, 6); // aynı kareye yakın: değiştirir
    expect(k.length).toBe(3);
    expect(k[1]?.v).toBe(6);
    expect(keyAt(k, 3)).toBe(-1);
    const i = moveKey(k, 0, 3);
    expect(i).toBe(1);
    expect(k.map((x) => x.t)).toEqual([2, 3, 4]);
  });

  it('normalizes stored data against the project modules', () => {
    const num = (id: string, p: string) => (id === 'a' && p === 'x' ? { min: 0, max: 1 } : null);
    const a = normalizeAnim(
      {
        len: 5,
        mode: 7,
        tracks: {
          'a|x': [{ t: 3, v: 4 }, { t: 1, v: -2, e: 9 }, { t: 'x' }],
          'a|y': [{ t: 1, v: 1 }],
          'b|x': [{ t: 1, v: 1 }],
          bad: [],
        },
      },
      num,
    );
    expect(a?.len).toBe(5);
    expect(a?.mode).toBe(2);
    expect(Object.keys(a?.tracks ?? {})).toEqual(['a|x']);
    expect(a?.tracks['a|x']).toEqual([K(1, 0, 4), K(3, 1, 0)]);
    expect(normalizeAnim({ len: 10, mode: 0, tracks: {} }, num)).toBeNull();
    expect(normalizeAnim(null, num)).toBeNull();
  });
});
