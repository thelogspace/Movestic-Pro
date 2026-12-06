import { describe, expect, it } from 'vitest';
import { EASINGS, ease } from '../src/core/easing';
import { ramp } from '../src/nodes/numbers/time-ramp';
import { lfoWave } from '../src/nodes/numbers/lfo';
import { mathOp } from '../src/nodes/numbers/math-op';
import { fitCounts } from '../src/nodes/point-cloud/cloud-node';
import { topoOrder } from '../src/graph/model';
import { normalize } from '../src/graph/project';
import { T } from '../src/graph/registry';
import type { GraphNode } from '../src/core/types';

describe('easing', () => {
  it('every curve maps 0 → 0 and 1 → 1', () => {
    EASINGS.forEach((_, k) => {
      expect(ease(k, 0), `ease ${k}`).toBeCloseTo(0, 5);
      expect(ease(k, 1), `ease ${k}`).toBeCloseTo(1, 5);
    });
  });
  it('clamps input', () => {
    expect(ease(1, 2)).toBe(1);
    expect(ease(1, -1)).toBe(0);
  });
});

describe('number modules', () => {
  it('ramp: loop, ping-pong, once', () => {
    expect(ramp(0.5, 1, 0, 1)).toBeCloseTo(0.5);
    expect(ramp(1.25, 1, 0, 1)).toBeCloseTo(0.25);
    expect(ramp(1.25, 1, 1, 1)).toBeCloseTo(0.75);
    expect(ramp(9, 1, 2, 1)).toBe(1);
    expect(ramp(-1, 1, 0, 1)).toBe(0);
  });
  it('lfo stays within 0..1', () => {
    for (let k = 0; k < 5; k++)
      for (let x = -2; x < 2; x += 0.13) {
        const v = lfoWave(k, x);
        expect(v).toBeGreaterThanOrEqual(-1e-9);
        expect(v).toBeLessThanOrEqual(1 + 1e-9);
      }
  });
  it('math ops, incl. safe division', () => {
    expect(mathOp(0, 2, 3)).toBe(5);
    expect(mathOp(3, 1, 0)).toBe(0);
    expect(mathOp(7, 0.2, 0.5)).toBeCloseTo(0.3);
  });
});

describe('fitCounts', () => {
  it('keeps counts under the budget', () => {
    const [x, y, z] = fitCounts(512, 512, 64, 65536);
    expect(x * y * z).toBeLessThanOrEqual(65536);
    expect(fitCounts(160, 90, 1, 262144)).toEqual([160, 90, 1]);
  });
});

const node = (id: string, type = 'bulanik'): GraphNode => ({ id, type, x: 0, y: 0, p: {} });

describe('topoOrder', () => {
  it('orders sources before consumers', () => {
    const order = topoOrder(
      [node('c'), node('a'), node('b')],
      [
        { a: 'a', b: 'b', i: 0 },
        { a: 'b', b: 'c', i: 0 },
      ],
    ).map((n) => n.id);
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('c'));
  });
});

describe('normalize', () => {
  it('drops unknown modules and broken wires, fills defaults', () => {
    const g = normalize({
      nodes: [
        { id: 'yazi1', type: 'yazi', x: 1, y: 2, p: { yazi: 'x'.repeat(5000), anim: 999 } },
        { id: 'nope1', type: 'nope', x: 0, y: 0, p: {} },
        { id: 'cikis1', type: 'cikis', x: 0, y: 0, p: {} },
      ],
      wires: [
        { a: 'yazi1', b: 'cikis1', i: 0 },
        { a: 'nope1', b: 'cikis1', i: 0 },
        { a: 'yazi1', b: 'cikis1', i: 7 },
      ],
    });
    expect(g.nodes.map((n) => n.id)).toEqual(['yazi1', 'cikis1']);
    expect(g.wires).toHaveLength(1);
    const y = g.nodes[0];
    expect(String(y?.p.yazi).length).toBeLessThanOrEqual(2000);
    expect(Number(y?.p.anim)).toBeLessThan(15);
    expect(y?.p.sure).toBe(1.2);
  });
  it('rejects garbage input without throwing', () => {
    expect(normalize(null).nodes).toEqual([]);
    expect(normalize('x').wires).toEqual([]);
  });
  it('registry has unique keys', () => {
    expect(Object.keys(T).length).toBeGreaterThan(25);
  });
});
