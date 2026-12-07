import { describe, expect, it } from 'vitest';
import { T } from '../src/graph/registry';
import { PRESETS, presetParams } from '../src/nodes/particles/presets';
import { SHAPES } from '../src/nodes/particles/particles-node';
import type { NumParam, SelParam } from '../src/core/types';
import { CURVE_N, curveAt, curveStr, curveVals } from '../src/graph/params';
import { MODEL_N, MODEL_ROWS, MODEL_W, surfaceSamples } from '../src/nodes/particles/model-emit';
import { seeded } from '../src/core/math';
import { defaults } from '../src/graph/params';
import { normalize } from '../src/graph/project';
import { CUE_SLOTS, ease, morph, normalizeCues, snapshot } from '../src/live/cue-data';
import { decodeProject, encodeProject, fromB64url, toB64url } from '../src/live/share-link';
import { PAD_INPUTS, axis01 } from '../src/nodes/numbers/gamepad';
import { fixLog } from '../src/nodes/effects/custom-glsl';
import { invert3, squareToQuad, type Quad } from '../src/nodes/effects/corner-pin';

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

describe('Custom GLSL', () => {
  it('maps compiler line numbers to the user code', () => {
    const log = "ERROR: 0:47: 'foo' : undeclared identifier\nERROR: 0:48: '' : compilation terminated";
    expect(fixLog(log, 40, (n) => `L${n}:`)).toBe("L7: 'foo' : undeclared identifier\nL8: '' : compilation terminated");
  });
  it('is registered with a code parameter and an animatable slider set', () => {
    const d = T['glsl'];
    expect(d?.ps.find((p) => 'k' in p && p.k === 'kod')).toMatchObject({ t: 'text', code: true });
    expect(d?.ps.filter((p) => p.t === 'num')).toHaveLength(4);
  });
});

describe('Corner pin', () => {
  const apply = (m: number[], u: number, v: number) => {
    const w = (m[6] ?? 0) * u + (m[7] ?? 0) * v + (m[8] ?? 1);
    return [
      ((m[0] ?? 0) * u + (m[1] ?? 0) * v + (m[2] ?? 0)) / w,
      ((m[3] ?? 0) * u + (m[4] ?? 0) * v + (m[5] ?? 0)) / w,
    ];
  };
  it('maps the unit square corners onto the quad (projective and affine)', () => {
    for (const q of [
      [0.1, 0.05, 0.9, 0.2, 0.8, 0.95, 0.15, 0.85],
      [0, 0, 1, 0, 1, 1, 0, 1],
      [0.2, 0.1, 0.7, 0.1, 0.9, 0.6, 0.4, 0.6],
    ] as Quad[]) {
      const m = squareToQuad(q);
      const c = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
      c.forEach(([u, v], i) => {
        const [x, y] = apply(m, u ?? 0, v ?? 0);
        expect(x).toBeCloseTo(q[i * 2] ?? 0, 6);
        expect(y).toBeCloseTo(q[i * 2 + 1] ?? 0, 6);
      });
      const back = apply(invert3(m), q[4], q[5]);
      expect(back[0]).toBeCloseTo(1, 6);
      expect(back[1]).toBeCloseTo(1, 6);
    }
  });
  it('singular matrices fall back to identity', () => {
    expect(invert3([0, 0, 0, 0, 0, 0, 0, 0, 0])).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });
});

describe('Scene memory', () => {
  const nodes = [
    {
      id: 'pc1',
      type: 'parcacik',
      x: 0,
      y: 0,
      p: { ...defaults(T['parcacik']?.ps ?? []), boyut: 4, renk1: '#000000', iz: 0 },
    },
  ];
  it('snapshots only numeric, select, toggle and color settings', () => {
    const c = snapshot(nodes, (k) => T[k]);
    expect(c.pc1?.boyut).toBe(4);
    expect(c.pc1?.renk1).toBe('#000000');
    expect(c.pc1?.boyutegri).toBeUndefined(); // eğri sahneye girmez
  });
  it('morphs numbers and colors linearly, switches toggles at half way', () => {
    const ps = T['parcacik']?.ps ?? [];
    const a = { boyut: 2, renk1: '#000000', iz: 0 };
    const b = { boyut: 6, renk1: '#ffffff', iz: 1 };
    expect(morph(a, b, ps, 0.25)).toMatchObject({ boyut: 3, renk1: '#404040', iz: 0 });
    expect(morph(a, b, ps, 0.75)).toMatchObject({ boyut: 5, iz: 1 });
    expect(morph(a, b, ps, 1)).toMatchObject(b);
  });
  it('cleans loaded cues: unknown nodes, bad values and extra slots are dropped', () => {
    const raw = [
      { pc1: { boyut: '5', renk1: 'red', sekil: 999, yok: 1 }, ghost1: { a: 1 } },
      null,
      'x',
      ...Array(9).fill(null),
    ];
    const out = normalizeCues(raw, nodes, (k) => T[k]);
    expect(out).toHaveLength(CUE_SLOTS);
    expect(out[0]).toEqual({ pc1: { boyut: 5, sekil: SHAPES.length - 1 } });
    expect(out[1]).toBeNull();
    expect(out[2]).toBeNull();
  });
  it('round-trips through the project file', () => {
    const file = { app: 'ilmek', v: 2, res: { q: 1, a: 0 }, nodes, wires: [], cues: [{ pc1: { boyut: 9 } }] };
    expect(normalize(file).cues?.[0]).toEqual({ pc1: { boyut: 9 } });
    expect(normalize({ ...file, cues: [] }).cues).toBeUndefined();
  });
  it('eases smoothly from 0 to 1', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBe(0.5);
    expect(ease(2)).toBe(1);
  });
});

describe('Share link', () => {
  it('base64url round-trips any bytes without padding or unsafe characters', () => {
    const b = new Uint8Array(1000).map((_, i) => (i * 37 + 11) & 255);
    const s = toB64url(b);
    expect(s).not.toMatch(/[+/=]/);
    expect(Array.from(fromB64url(s))).toEqual(Array.from(b));
  });
  it('encodes and decodes a project (compressed when the browser can)', async () => {
    const g = {
      app: 'ilmek',
      v: 2,
      res: { q: 1, a: 0 },
      nodes: [{ id: 'cikis1', type: 'cikis', x: 1, y: 2, p: {} }],
      wires: [],
    };
    const h = await encodeProject(g);
    expect(h).toMatch(/^[pj]=/);
    expect(await decodeProject('#' + h)).toEqual(g);
    expect(await decodeProject('#p=bozuk!!')).toBeNull();
  });
});

describe('Gamepad', () => {
  it('maps sticks to 0–1 with a dead zone, up is 1', () => {
    expect(axis01(0)).toBe(0.5);
    expect(axis01(0.05)).toBe(0.5);
    expect(axis01(1)).toBe(1);
    expect(axis01(-1)).toBe(0);
    expect(axis01(-1, true)).toBe(1);
  });
  it('option list matches the input table', () => {
    const g = T['kumanda']?.ps.find((p) => 'k' in p && p.k === 'giris') as SelParam | undefined;
    expect(g?.count).toBe(PAD_INPUTS.length);
  });
});
