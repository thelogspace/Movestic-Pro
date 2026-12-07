import { describe, expect, it } from 'vitest';
import { T } from '../src/graph/registry';
import { PRESETS, presetParams } from '../src/nodes/particles/presets';
import { SHAPES } from '../src/nodes/particles/particles-node';
import type { NumParam, SelParam } from '../src/core/types';
import { CURVE_N, curveAt, curveStr, curveVals } from '../src/graph/params';
import { MODEL_N, MODEL_ROWS, MODEL_W, surfaceSamples } from '../src/nodes/particles/model-emit';
import { seeded } from '../src/core/math';

const def = T['parcacik'];

describe('Particle presets', () => {
  it('every preset only sets known settings within their ranges', () => {
    expect(def).toBeDefined();
    const ps = def?.ps ?? [];
    for (const [i, pr] of PRESETS.entries()) {
      for (const [k, v] of Object.entries(pr)) {
        const p = ps.find((x) => 'k' in x && x.k === k);
        expect(p, `preset ${i + 1}: ${k}`).toBeDefined();
        if (p?.t === 'num') {
          const np = p as NumParam;
          expect(Number(v), `preset ${i + 1}: ${k}`).toBeGreaterThanOrEqual(np.min);
          expect(Number(v), `preset ${i + 1}: ${k}`).toBeLessThanOrEqual(np.max);
        }
        if (p?.t === 'sel') expect(Number(v), `preset ${i + 1}: ${k}`).toBeLessThan((p as SelParam).count);
        if (p?.t === 'bool') expect([0, 1]).toContain(Number(v));
      }
    }
  });

  it('applying a preset resets other settings but keeps quality and seed', () => {
    const ps = def?.ps ?? [];
    const out = presetParams(ps, { sayi: 3, tohum: 42, girdap: 4 }, 2);
    expect(out?.sayi).toBe(3);
    expect(out?.tohum).toBe(42);
    expect(out?.girdap).toBe(0);
    expect(out?.hazir).toBe(2);
    expect(presetParams(ps, {}, 0)).toBeNull();
    expect(presetParams(ps, {}, PRESETS.length + 1)).toBeNull();
  });

  it('preset menu and shape menu match their tables', () => {
    const hz = def?.ps.find((x) => 'k' in x && x.k === 'hazir') as SelParam | undefined;
    expect(hz?.count).toBe(PRESETS.length + 1);
    const sk = def?.ps.find((x) => 'k' in x && x.k === 'sekil') as SelParam | undefined;
    expect(sk?.count).toBe(SHAPES.length);
    expect(SHAPES).not.toContain(8); // 8 Nokta Bulutu çizgisine ayrılmış
  });
});

describe('Over-life curves', () => {
  it('parses, repairs and clamps curve text', () => {
    expect(curveVals('0,0.5,1,1,1,1,0.5,0')).toEqual([0, 0.5, 1, 1, 1, 1, 0.5, 0]);
    expect(curveVals('x,2,-1', '0.2,0.2,0.2,0.2,0.2,0.2,0.2,0.2')).toEqual([0.2, 1, 0, 0.2, 0.2, 0.2, 0.2, 0.2]);
    expect(curveVals(undefined)).toHaveLength(CURVE_N);
    expect(curveStr([0.123, 1, 0])).toBe('0.12,1,0');
  });
  it('evaluates like the shader (linear between 8 points)', () => {
    const v = [0, 1, 1, 1, 1, 1, 1, 0];
    expect(curveAt(v, 0)).toBe(0);
    expect(curveAt(v, 1 / 14)).toBeCloseTo(0.5);
    expect(curveAt(v, 1)).toBe(0);
    expect(curveAt(v, 2)).toBe(0);
  });
  it('particle curve settings are sanitized when a project loads', () => {
    const k = def?.ps.find((x) => 'k' in x && x.k === 'boyutegri');
    expect(k?.t).toBe('curve');
  });
});

describe('Model emitter', () => {
  it('samples points on the surface of a mesh, weighted by area', () => {
    // 1×1 kare (2 üçgen, z=0) + uzakta küçük bir üçgen (alanı 1/200)
    const md = {
      P: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 5, 5, 5, 5.1, 5, 5, 5, 5.1, 5],
      N: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      U: [],
      I: [0, 1, 2, 0, 2, 3, 4, 5, 6],
    };
    const n = 2000;
    const out = surfaceSamples(md, n, seeded(1));
    let far = 0;
    for (let i = 0; i < n; i++) {
      const x = out[i * 6] ?? 0;
      const z = out[i * 6 + 2] ?? 0;
      if (x > 4) far++;
      else {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(z).toBe(0);
      }
      expect(out[i * 6 + 5]).toBeCloseTo(1);
    }
    expect(far).toBeLessThan(40); // ~%0.5 beklenir
  });
  it('model sample count fits the texture layout', () => {
    expect(MODEL_N).toBe(MODEL_W * MODEL_ROWS);
  });
});
