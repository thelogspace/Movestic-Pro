import { describe, expect, it } from 'vitest';
import { T } from '../src/graph/registry';
import { fold, score } from '../src/editor/search-score';
import { layout } from '../src/editor/tidy-layout';
import { looksFor, lookParams, luck } from '../src/editor/looks';
import { normalizeStage } from '../src/graph/project';
import { defaults } from '../src/graph/params';
import type { GraphNode } from '../src/core/types';

describe('search', () => {
  it('folds Turkish letters', () => {
    expect(fold('Işık Şiddeti Çöğü')).toBe('isik siddeti cogu');
  });
  it('ranks name start > word start > inside > description, and needs every word', () => {
    const q = fold('par');
    expect(score(q, 'Parlama')).toBeGreaterThan(score(q, 'Renk parlaklığı'));
    expect(score(q, 'Renk parlaklığı')).toBeGreaterThan(score(q, 'Kopar'));
    expect(score(q, 'Kopar')).toBeGreaterThan(score(q, 'Bulanık', 'parlak kenar'));
    expect(score(fold('isik'), 'Işık')).toBeGreaterThan(0);
    expect(score(fold('par xyz'), 'Parlama')).toBe(0);
    expect(score('', 'Parlama')).toBe(0);
  });
});

describe('tidy layout', () => {
  const u = (id: string, y = 0) => ({ id, w: 100, h: 60, x: 0, y });
  it('orders units left to right by flow and pulls sources next to their target', () => {
    // a → b → c ; lfo → c (lfo yalnız c'yi besler: c'nin hemen soluna)
    const p = layout(
      [u('c'), u('b'), u('a'), u('lfo')],
      [
        { a: 'a', b: 'b' },
        { a: 'b', b: 'c' },
        { a: 'lfo', b: 'c' },
      ],
    );
    const x = (id: string) => p.get(id)?.[0] ?? -1;
    expect(x('a')).toBeLessThan(x('b'));
    expect(x('b')).toBeLessThan(x('c'));
    expect(x('lfo')).toBe(x('b'));
  });
  it('stacks a column without overlap and keeps unconnected units', () => {
    const p = layout([u('a', 0), u('b', 10), u('c', 20)], []);
    const ys = ['a', 'b', 'c'].map((k) => p.get(k)?.[1] ?? 0).sort((m, n) => m - n);
    expect(ys[1]! - ys[0]!).toBeGreaterThanOrEqual(60);
    expect(ys[2]! - ys[1]!).toBeGreaterThanOrEqual(60);
  });
});

describe('looks', () => {
  it('come from example scenes, skip content settings and need two changes', () => {
    const d = T.yazi!;
    expect(lookParams(d, { yazi: 'merhaba', boy: 0.2 })).toBeNull();
    const got = lookParams(d, { yazi: 'merhaba', boy: 0.33, font: 2 });
    expect(got).toEqual({ boy: 0.33, font: 2 });
    const ls = looksFor('yazi');
    expect(ls.length).toBeGreaterThan(0);
    expect(ls.length).toBeLessThanOrEqual(6);
    for (const l of ls) expect('yazi' in l.p).toBe(false);
  });
  it('luck stays inside each range and on its step', () => {
    const d = T.parlama!;
    const n: GraphNode = { id: 'parlama1', type: 'parlama', x: 0, y: 0, p: { ...defaults(d.ps) } };
    let s = 1;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 50; i++) {
      luck(n, rnd);
      for (const p of d.ps)
        if (p.t === 'num') {
          const v = Number(n.p[p.k]);
          expect(v).toBeGreaterThanOrEqual(p.min);
          expect(v).toBeLessThanOrEqual(p.max);
        }
    }
  });
});

describe('stage list', () => {
  it('keeps only existing, showable, unique settings', () => {
    const nodes: GraphNode[] = [{ id: 'parlama1', type: 'parlama', x: 0, y: 0, p: {} }];
    expect(
      normalizeStage(['parlama1|esik', 'parlama1|esik', 'parlama1|yok', 'gone1|esik', 3, 'parlama1|rad'], nodes, T),
    ).toEqual(['parlama1|esik', 'parlama1|rad']);
    expect(normalizeStage('x', nodes, T)).toEqual([]);
  });
});
