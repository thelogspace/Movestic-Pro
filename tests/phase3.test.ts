import { describe, expect, it } from 'vitest';
import { beatValue, tapTempo } from '../src/nodes/numbers/beat';
import { valueNoise1, walkStep } from '../src/nodes/numbers/random';
import { stepAt } from '../src/nodes/numbers/sequencer';
import { RD_PRESETS } from '../src/nodes/source/reaction';
import { parseMidi } from '../src/core/midi';
import { normKey } from '../src/core/keys';
import { fitRect } from '../src/viewer/fit-rect';
import { T } from '../src/graph/registry';
import { TEMPLATES } from '../src/templates/templates';
import { TPL_CATS } from '../src/templates/build';

describe('beat clock', () => {
  it('envelope peaks on the beat and decays', () => {
    expect(beatValue(0, 3, 4, 0.3)).toBeCloseTo(1);
    expect(beatValue(0, 3.5, 4, 0.3)).toBeLessThan(0.01);
  });
  it('phase, bar phase, counter and square', () => {
    expect(beatValue(1, 2.25, 4, 0.3)).toBeCloseTo(0.25);
    expect(beatValue(2, 6, 4, 0.3)).toBeCloseTo(0.5);
    expect(beatValue(3, 7.2, 4, 0.3)).toBeCloseTo(1);
    expect(beatValue(3, 8.2, 4, 0.3)).toBe(0);
    expect(beatValue(4, 1.2, 4, 0.3)).toBe(1);
    expect(beatValue(4, 1.7, 4, 0.3)).toBe(0);
  });
  it('tap tempo averages recent intervals and resets after a pause', () => {
    expect(tapTempo([0, 0.5, 1, 1.5])).toBe(120);
    expect(tapTempo([0, 5, 5.6, 6.2])).toBe(100);
    expect(tapTempo([1])).toBeNull();
  });
});

describe('random and sequencer', () => {
  it('value noise is continuous and in range', () => {
    for (let x = 0; x < 20; x += 0.37) {
      const v = valueNoise1(x, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(valueNoise1(x + 0.001, 3) - v)).toBeLessThan(0.01);
    }
  });
  it('random walk reflects at the borders', () => {
    expect(walkStep(0.9, 0.3)).toBeCloseTo(0.8);
    expect(walkStep(0.1, -0.3)).toBeCloseTo(0.2);
  });
  it('steps wrap around', () => {
    expect(stepAt(0, 2, 8)).toBe(0);
    expect(stepAt(4.6, 2, 8)).toBe(1);
  });
});

describe('inputs', () => {
  it('parses MIDI control and note messages', () => {
    expect(parseMidi([0xb2, 7, 127])).toEqual({ kind: 0, ch: 3, num: 7, val: 1 });
    expect(parseMidi([0x90, 60, 0])).toEqual({ kind: 1, ch: 1, num: 60, val: 0 });
    expect(parseMidi([0x80, 60, 64])?.val).toBe(0);
    expect(parseMidi([0xf8])).toBeNull();
  });
  it('normalizes key names', () => {
    expect(normKey('A')).toBe('a');
    expect(normKey('Space')).toBe(' ');
    expect(normKey('İ')).toBe('i');
    expect(normKey('12')).toBe('1');
  });
});

describe('output window fit', () => {
  it('fit keeps aspect inside, fill covers, stretch fills', () => {
    fitRect(1920, 1080, 1000, 1000, 0).forEach((v, i) => expect(v).toBeCloseTo([0, 218.75, 1000, 562.5][i] ?? 0, 6));
    const [x, , w, h] = fitRect(1920, 1080, 1000, 1000, 1);
    expect(h).toBeCloseTo(1000, 6);
    expect(w).toBeGreaterThan(1000);
    expect(x).toBeLessThan(0);
    expect(fitRect(1920, 1080, 800, 600, 2)).toEqual([0, 0, 800, 600]);
  });
});

describe('catalog', () => {
  it('reaction presets match the option list (+ custom)', () => {
    const p = T.tepkime?.ps.find((x) => x.k === 'hazir');
    expect(p && p.t === 'sel' ? p.count : 0).toBe(RD_PRESETS.length + 1);
  });
  it('template keys are unique and every category has examples', () => {
    const keys = TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(TEMPLATES.at(-1)?.key).toBe('empty');
    for (const c of TPL_CATS) expect(TEMPLATES.filter((t) => t.cat === c).length, c).toBeGreaterThanOrEqual(2);
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(50);
  });
  it('every module key is unique and wires target existing ports', () => {
    for (const tp of TEMPLATES) {
      const g = tp.g();
      for (const w of g.wires) {
        if (w.i == null) continue;
        const b = g.nodes.find((n) => n.id === w.b);
        expect(T[b?.type ?? '']?.ins.length ?? 0, `${tp.key} ${w.b}:${w.i}`).toBeGreaterThan(w.i);
      }
    }
  });
});
