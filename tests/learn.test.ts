import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import tr from '../src/i18n/tr.json';
import en from '../src/i18n/en.json';
import pkg from '../package.json';
import { T } from '../src/graph/registry';
import { TEMPLATES } from '../src/templates/templates';
import { THUMBS } from '../src/templates/thumbs';
import { FEATURED, TUTORIALS, type Step, type TutApi } from '../src/learn/tutorials';
import { TUTORIAL_REVIEW, parseVer, requiredTutorials, reviewDue } from '../src/learn/policy';
import type { TNode, TWire } from '../src/templates/build';

type Dict = Record<string, unknown>;
const get = (d: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((c, p) => (c && typeof c === 'object' ? (c as Dict)[p] : undefined), d);

/** Uygulamaya dokunmayan sahte API: sahneleri ve çağrılan modül türlerini toplar. */
function fakeApi() {
  const scenes: [TNode[], TWire[]][] = [];
  const types = new Set<string>();
  const api = new Proxy({} as TutApi, {
    get: (_t, prop: string) => {
      if (prop === 'fresh') return (n: TNode[], w: TWire[]) => scenes.push([n, w]);
      return (...args: unknown[]) => {
        if (['add', 'place', 'el', 'has', 'select', 'setP', 'p', 'listening', 'linked'].includes(prop))
          if (typeof args[0] === 'string') types.add(args[0]);
        if (prop === 'wired' || prop === 'link') for (const x of args.slice(0, 2)) types.add(String(x));
        return prop === 'p' ? 0 : null;
      };
    },
  });
  return { api, scenes, types };
}

const MODULES = Object.keys(T).length;

describe('tutorial update rule', () => {
  it('reviews on a major bump, after 10 minor versions or a 10-module change', () => {
    const r = { version: '2.0.0', modules: 58 };
    expect(reviewDue('2.0.5', 58, r)).toBeNull();
    expect(reviewDue('2.9.0', 66, r)).toBeNull();
    expect(reviewDue('2.10.0', 58, r)).toBe('minor10');
    expect(reviewDue('3.0.0', 58, r)).toBe('major');
    expect(reviewDue('2.1.0', 68, r)).toBe('modules');
    expect(reviewDue('2.1.0', 48, r)).toBe('modules');
    expect(parseVer('2.13.4')).toEqual([2, 13, 4]);
  });

  it('tutorial count grows 10 → 20 → 30 with the app', () => {
    expect(requiredTutorials(58)).toBe(10);
    expect(requiredTutorials(61)).toBe(20);
    expect(requiredTutorials(150)).toBe(30);
    expect(requiredTutorials(400)).toBe(30);
  });

  it('the tutorials are reviewed for the current version and module set', () => {
    const why = reviewDue(pkg.version, MODULES);
    expect(
      why,
      `Eğitimleri gözden geçir (${why}): src/learn/tutorials.ts + i18n learn.tut, sonra TUTORIAL_REVIEW = { version: '${pkg.version}', modules: ${MODULES} }`,
    ).toBeNull();
    expect(TUTORIALS.length).toBeGreaterThanOrEqual(requiredTutorials(MODULES));
    expect(parseVer(TUTORIAL_REVIEW.version)[0]).toBe(parseVer(pkg.version)[0]);
  });
});

describe('tutorials', () => {
  const DYNAMIC_IDS = new Set(['tut', 'exp', 'pop', 'pkgrid', 'panel', 'wg', 'vw']);

  it('keys are unique and the first one teaches the tutorial system itself', () => {
    const keys = TUTORIALS.map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys[0]).toBe('nasil');
  });

  for (const tp of TUTORIALS) {
    it(`${tp.key}: modules exist, texts match steps, selectors point to real ids`, () => {
      const { api, scenes, types } = fakeApi();
      const steps: Step[] = tp.steps(api);
      expect(steps.length).toBeGreaterThanOrEqual(3);
      for (const s of steps) {
        s.enter?.();
        s.show?.();
        s.done?.();
        if (typeof s.at === 'function') s.at();
        if (typeof s.at === 'string') {
          const id = /^#([\w-]+)/.exec(s.at)?.[1];
          if (id) expect(DYNAMIC_IDS.has(id) || html.includes(`id="${id}"`), s.at).toBe(true);
        }
      }
      for (const u of [...tp.uses, ...types]) if (u !== '*') expect(T[u], `${tp.key}: ${u}`).toBeTruthy();
      for (const [nodes, wires] of scenes) {
        const keys = new Set(nodes.map((n) => n[0]));
        for (const [, type, , , p] of nodes) {
          const d = T[type];
          expect(d, type).toBeTruthy();
          const ks = new Set(d?.ps.map((x) => ('k' in x ? x.k : '')));
          for (const k of Object.keys(p ?? {})) expect(ks.has(k), `${type}.${k}`).toBe(true);
        }
        for (const [a, b] of wires) expect(keys.has(a) && keys.has(b), `${a}→${b}`).toBe(true);
      }
      for (const dict of [tr, en]) {
        const base = `learn.tut.${tp.key}`;
        expect(typeof get(dict, `${base}.title`)).toBe('string');
        expect(typeof get(dict, `${base}.desc`)).toBe('string');
        expect((get(dict, `${base}.steps`) as unknown[] | undefined)?.length, base).toBe(steps.length);
      }
    });
  }

  it('featured scenes exist and have thumbnails', () => {
    expect(FEATURED.length).toBe(4);
    for (const k of FEATURED) {
      expect(
        TEMPLATES.some((tp) => tp.key === k),
        k,
      ).toBe(true);
      expect(THUMBS[k], k).toBeTruthy();
    }
  });
});
