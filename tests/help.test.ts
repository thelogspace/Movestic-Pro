import { describe, expect, it } from 'vitest';
import tr from '../src/i18n/tr.json';
import en from '../src/i18n/en.json';
import { T } from '../src/graph/registry';

type Dict = { [k: string]: unknown };
const get = (d: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((cur, part) => (cur && typeof cur === 'object' ? (cur as Dict)[part] : undefined), d);
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length > 0);

/** Her modülün "?" yardımı: ne yaptığı ve adım adım nasıl kullanıldığı iki dilde de yazılı olmalı. */
describe('module help', () => {
  for (const [name, dict] of [
    ['tr', tr],
    ['en', en],
  ] as const) {
    it(`${name}: every module has what + how (2+ steps)`, () => {
      const bad: string[] = [];
      for (const d of Object.values(T)) {
        const b = `help.${d.key}`;
        const what = get(dict, `${b}.what`);
        if (typeof what !== 'string' || what.length < 40) bad.push(`${b}.what`);
        const how = get(dict, `${b}.how`);
        if (!strings(how) || how.length < 2) bad.push(`${b}.how`);
        const tips = get(dict, `${b}.tips`);
        if (tips !== undefined && !strings(tips)) bad.push(`${b}.tips`);
      }
      expect(bad).toEqual([]);
    });
  }

  it('no help for modules that do not exist', () => {
    const keys = new Set(Object.values(T).map((d) => d.key));
    expect(Object.keys((tr as Dict).help as Dict).filter((k) => !keys.has(k))).toEqual([]);
  });

  it('the time map and real motion blur are explained', () => {
    expect(String(get(tr, 'help.gecikme.what'))).toMatch(/Zaman haritası/);
    expect(String(get(en, 'help.gecikme.what'))).toMatch(/Time map/);
    expect(String(get(tr, 'help.hizbul.what'))).toMatch(/önceki kare/);
  });
});
