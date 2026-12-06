import { describe, expect, it } from 'vitest';
import { T } from '../src/graph/registry';
import { PRESETS, presetParams } from '../src/nodes/particles/presets';
import { SHAPES } from '../src/nodes/particles/particles-node';
import type { NumParam, SelParam } from '../src/core/types';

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
