import { describe, expect, it } from 'vitest';
import { compPorts, normalizeComps, validSnap, MAX_PUB } from '../src/graph/comps';
import { normalize } from '../src/graph/project';
import { T } from '../src/graph/registry';
import { TEMPLATES } from '../src/templates/templates';
import { BUILTIN_COMPS } from '../src/library/comp-builtin';
import type { GraphNode } from '../src/core/types';

const demo = () => {
  const tp = TEMPLATES.find((x) => x.key === 'comp_demo');
  if (!tp) throw new Error('comp_demo missing');
  return normalize(tp.g(), T);
};

describe('components (module groups)', () => {
  it('demo scene keeps its three components through load', () => {
    const g = demo();
    expect(g.comps?.length).toBe(3);
    const ids = new Set(g.nodes.map((n) => n.id));
    for (const c of g.comps ?? []) {
      expect(c.nodes.every((n) => ids.has(n))).toBe(true);
      expect(c.pub.length).toBeGreaterThan(0);
      expect(c.open).toBe(false);
    }
  });

  it('ports come from the boundary wires', () => {
    const g = demo();
    const byId = new Map<string, GraphNode>(g.nodes.map((n) => [n.id, n]));
    const [kal, vhs, beat] = g.comps ?? [];
    if (!kal || !vhs || !beat) throw new Error('comps');
    const pk = compPorts(kal, g.wires, byId, T);
    // kaleydo: dışarıdan bir görüntü girişi, bir görüntü çıkışı (geri besleme), ritimden gelen zoom kablosu
    expect(pk.ins.map((p) => p.t)).toEqual(['img']);
    expect(pk.outs.map((o) => o.t)).toEqual(['img']);
    expect(pk.outs[0]?.n).toBe(kal.nodes[1]);
    expect(pk.params).toEqual([{ n: kal.nodes[0], k: 'zoom' }]);
    // ritim: girişsiz, tek sayı çıkışı (içerideki ritim → yumuşat kablosu kutuya çıkmaz)
    const pb = compPorts(beat, g.wires, byId, T);
    expect(pb.ins).toEqual([]);
    expect(pb.outs).toEqual([{ n: beat.nodes[1], t: 'num' }]);
    const pv = compPorts(vhs, g.wires, byId, T);
    expect(pv.ins.length).toBe(1);
    expect(pv.outs.length).toBe(1);
  });

  it('bad component data from a file is dropped', () => {
    const types = new Map([
      ['a1', 'analog'],
      ['r1', 'rgb'],
      ['o1', 'cikis'],
    ]);
    const out = normalizeComps(
      [
        {
          id: 'cmp1',
          name: '  VHS  ',
          nodes: ['a1', 'r1', 'a1', 'yok'],
          pub: [
            { n: 'a1', k: 'bant' },
            { n: 'a1', k: 'bant' },
            { n: 'o1', k: 'x' },
          ],
        },
        { id: 'cmp1', nodes: ['o1'] }, // aynı kimlik
        { id: 'cmp2', nodes: ['r1'] }, // üye zaten başka bileşende → boş kalır
        { id: 'kotu', nodes: ['o1'] },
        null,
        'x',
      ],
      types,
      T,
    );
    expect(out).toEqual([{ id: 'cmp1', name: 'VHS', open: false, nodes: ['a1', 'r1'], pub: [{ n: 'a1', k: 'bant' }] }]);
    expect(normalizeComps('not an array', types, T)).toEqual([]);
  });

  it('published settings are capped', () => {
    const types = new Map([['a1', 'analog']]);
    const pub = Array.from({ length: 40 }, () => ({ n: 'a1', k: 'bant' }));
    const keys = ['tar', 'egri', 'titre', 'bant', 'kay', 'gren', 'vin'];
    const [c] = normalizeComps(
      [{ id: 'cmp1', nodes: ['a1'], pub: [...pub, ...keys.map((k) => ({ n: 'a1', k }))] }],
      types,
      T,
    );
    expect(c?.pub.length).toBe(keys.length);
    expect(c?.pub.length).toBeLessThanOrEqual(MAX_PUB);
  });

  it('built-in components are valid recipes', () => {
    for (const b of BUILTIN_COMPS) {
      const s = { ...b.s, name: b.key };
      expect(validSnap(s, T), b.key).toBe(true);
      const keys = new Set(s.nodes.map((n) => n.k));
      for (const w of s.wires) expect(keys.has(w.a) && keys.has(w.b), b.key).toBe(true);
      for (const p of s.pub) {
        const n = s.nodes.find((x) => x.k === p.n);
        expect(n && T[n.type]?.ps.some((q) => q.k === p.k), `${b.key} ${p.k}`).toBe(true);
      }
      for (const n of s.nodes)
        for (const k of Object.keys(n.p))
          expect(
            T[n.type]?.ps.some((q) => q.k === k),
            `${n.type}.${k}`,
          ).toBe(true);
    }
  });

  it('library recipes reject damaged data', () => {
    expect(validSnap(null, T)).toBe(false);
    expect(validSnap({ nodes: [], wires: [] }, T)).toBe(false);
    expect(validSnap({ nodes: [{ k: 'a', type: 'yok', x: 0, y: 0, p: {} }], wires: [] }, T)).toBe(false);
    expect(validSnap({ nodes: [{ k: 'a', type: 'rgb', x: 0, y: 0, p: {} }], wires: [null] }, T)).toBe(false);
    expect(validSnap({ nodes: [{ k: 'a', type: 'rgb', x: 0, y: 0, p: {} }], wires: [], pub: 'x' }, T)).toBe(false);
    expect(validSnap({ nodes: [{ k: 'a', type: 'rgb', x: 0, y: 0, p: {} }], wires: [] }, T)).toBe(true);
  });
});
