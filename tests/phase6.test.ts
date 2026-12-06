import { describe, expect, it } from 'vitest';
import { parseCube } from '../src/nodes/color/cube';
import { accStep } from '../src/nodes/numbers/accumulate';
import { MAT_COUNT, MATERIALS_GLSL } from '../src/shared/materials';
import { T } from '../src/graph/registry';
import { CATS } from '../src/graph/defs';

describe('.cube reader', () => {
  const identity2 = [
    'TITLE "Kimlik"',
    '# yorum',
    'LUT_3D_SIZE 2',
    '0 0 0',
    '1 0 0',
    '0 1 0',
    '1 1 0',
    '0 0 1',
    '1 0 1',
    '0 1 1',
    '1 1 1',
  ].join('\r\n');

  it('reads size, title and data with red changing fastest', () => {
    const c = parseCube(identity2);
    expect(c.size).toBe(2);
    expect(c.title).toBe('Kimlik');
    expect(c.data.length).toBe(24);
    expect([...c.data.slice(0, 6)]).toEqual([0, 0, 0, 255, 0, 0]);
    expect([...c.data.slice(21)]).toEqual([255, 255, 255]);
  });

  it('respects DOMAIN_MIN / DOMAIN_MAX and clamps', () => {
    const t = 'LUT_3D_SIZE 2\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\n' + Array(8).fill('1 3 -1').join('\n');
    const c = parseCube(t);
    expect([...c.data.slice(0, 3)]).toEqual([128, 255, 0]);
  });

  it('rejects 1D tables, bad sizes and short data', () => {
    expect(() => parseCube('LUT_1D_SIZE 16\n0 0 0')).toThrow('cube-1d');
    expect(() => parseCube('LUT_3D_SIZE 1\n0 0 0')).toThrow('cube-size');
    expect(() => parseCube('0 0 0')).toThrow('cube-size');
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n1 1 1')).toThrow('cube-data');
    expect(() => parseCube('LUT_3D_SIZE 2\n' + Array(8).fill('0 x 0').join('\n'))).toThrow('cube-data');
  });
});

describe('Accumulate (Biriktir)', () => {
  it('loops in 0..1', () => {
    const a = { v: 0.9, dir: 1 };
    expect(accStep(a, 1, 0.2, 0)).toBeCloseTo(0.1);
  });
  it('clamps in 0..1', () => {
    const a = { v: 0.9, dir: 1 };
    expect(accStep(a, 1, 0.5, 1)).toBe(1);
    expect(accStep(a, -10, 1, 1)).toBe(0);
  });
  it('ping-pongs', () => {
    const a = { v: 0.9, dir: 1 };
    expect(accStep(a, 1, 0.2, 2)).toBeCloseTo(0.9);
    expect(a.dir).toBe(-1);
    expect(accStep(a, 1, 0.2, 2)).toBeCloseTo(0.7);
  });
});

describe('Faz 6 modules', () => {
  it('material list matches the selects that use it', () => {
    expect(MAT_COUNT).toBe(10);
    expect(MATERIALS_GLSL).toContain('vec3 MAT(');
    for (const [key, k] of [
      ['malzeme', 'mal'],
      ['render', 'mal'],
    ] as const) {
      const p = T[key]?.ps.find((x) => x.k === k) as { count?: number } | undefined;
      expect(p?.count, key).toBe(MAT_COUNT);
    }
  });

  it('color and material modules live in their own picker tabs', () => {
    expect(Object.keys(CATS)).toEqual(expect.arrayContaining(['col', 'mat']));
    for (const k of ['seviye', 'renkteker', 'secicirenk', 'gradharita', 'pozlama', 'lut', 'renkanahtar'])
      expect(T[k]?.cat, k).toBe('col');
    for (const k of ['normalharita', 'isik', 'malzeme', 'yanardoner', 'prizma', 'cam'])
      expect(T[k]?.cat, k).toBe('mat');
  });
});
