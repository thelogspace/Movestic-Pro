import { describe, expect, it } from 'vitest';
import tr from '../src/i18n/tr.json';
import en from '../src/i18n/en.json';
import { T } from '../src/graph/registry';
import { TEMPLATES } from '../src/templates/templates';

type Dict = { [k: string]: unknown };

function shape(d: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> {
  if (Array.isArray(d)) out.set(prefix, 'array:' + d.length);
  else if (d && typeof d === 'object')
    for (const [k, v] of Object.entries(d as Dict)) shape(v, prefix ? prefix + '.' + k : k, out);
  else out.set(prefix, 'string');
  return out;
}

const get = (d: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((cur, part) => (cur && typeof cur === 'object' ? (cur as Dict)[part] : undefined), d);

describe('i18n', () => {
  const a = shape(tr);
  const b = shape(en);
  it('tr and en have the same keys and list lengths', () => {
    expect([...a.keys()].filter((k) => !b.has(k))).toEqual([]);
    expect([...b.keys()].filter((k) => !a.has(k))).toEqual([]);
    for (const [k, v] of a) expect(b.get(k), k).toBe(v);
  });

  for (const [name, dict] of [
    ['tr', tr],
    ['en', en],
  ] as const) {
    it(`${name}: every module, setting and option is translated`, () => {
      const missing: string[] = [];
      for (const d of Object.values(T)) {
        const base = `nodes.${d.key}`;
        for (const k of ['name', 'desc'])
          if (typeof get(dict, `${base}.${k}`) !== 'string') missing.push(`${base}.${k}`);
        if (d.ins.length > 1 && (get(dict, `${base}.in`) as unknown[] | undefined)?.length !== d.ins.length)
          missing.push(`${base}.in`);
        for (const p of d.ps) {
          if (p.t === 'grp') {
            if (typeof get(dict, `groups.${p.k}`) !== 'string') missing.push(`groups.${p.k}`);
            continue;
          }
          if (p.t === 'act') {
            const ok =
              typeof get(dict, `${base}.act.${p.k}`) === 'string' || typeof get(dict, `${base}.act_start`) === 'string';
            if (!ok) missing.push(`${base}.act.${p.k}`);
            continue;
          }
          const label = get(dict, `${base}.p.${p.k}`) ?? get(dict, `shared.p.${p.k}`);
          if (typeof label !== 'string') missing.push(`${base}.p.${p.k}`);
          if (p.t === 'sel') {
            const o = (get(dict, `${base}.o.${p.k}`) ?? get(dict, `shared.o.${p.k}`)) as unknown[] | undefined;
            if (o?.length !== p.count) missing.push(`${base}.o.${p.k} (${o?.length ?? 0}/${p.count})`);
          }
        }
      }
      for (const tp of TEMPLATES)
        for (const k of ['name', 'desc'])
          if (typeof get(dict, `tpl.${tp.key}.${k}`) !== 'string') missing.push(`tpl.${tp.key}.${k}`);
      expect(missing).toEqual([]);
    });
  }

  it('templates only use known modules and settings', () => {
    for (const tp of TEMPLATES) {
      const g = tp.g();
      for (const n of g.nodes) {
        const d = T[n.type];
        expect(d, `${tp.key}: ${n.type}`).toBeDefined();
        const keys = new Set(d?.ps.map((p) => p.k));
        for (const k of Object.keys(n.p)) expect(keys.has(k), `${tp.key}: ${n.type}.${k}`).toBe(true);
      }
      for (const w of g.wires) {
        const b = g.nodes.find((n) => n.id === w.b);
        if (w.k != null)
          expect(
            T[b?.type ?? '']?.ps.some((p) => p.k === w.k),
            `${tp.key}: link ${w.k}`,
          ).toBe(true);
      }
    }
  });
});
