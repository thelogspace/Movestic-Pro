import { describe, expect, it } from 'vitest';
import pkgRaw from '../package.json?raw';
import { APP_VERSION, CHANGELOG } from '../src/about/changelog';
import { LEGAL, LEGAL_CONTACT, LEGAL_UPDATED } from '../src/about/legal';
import { parseVer } from '../src/learn/policy';

const pkg = JSON.parse(pkgRaw) as { version: string };

describe('Sürüm notları', () => {
  it('uygulama sürümü package.json ve en üstteki notla aynı', () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(CHANGELOG[0]?.version).toBe(APP_VERSION);
  });

  it('sürümler yeniden eskiye, tekrarsız; her notun iki dilde aynı sayıda satırı var', () => {
    const cmp = (a: string, b: string) => {
      const x = parseVer(a);
      const y = parseVer(b);
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    };
    for (let i = 1; i < CHANGELOG.length; i++) {
      const a = CHANGELOG[i - 1];
      const b = CHANGELOG[i];
      if (a && b) expect(cmp(a.version, b.version), `${a.version} > ${b.version}`).toBeGreaterThan(0);
    }
    for (const c of CHANGELOG) {
      expect(c.tr.length, c.version).toBeGreaterThan(0);
      expect(c.en.length, c.version).toBe(c.tr.length);
      for (const l of [...c.tr, ...c.en]) expect(l.trim().length, c.version).toBeGreaterThan(10);
      if (c.date) expect(c.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(CHANGELOG.at(-1)?.version).toBe('1.0.0');
  });
});

describe('Yasal metinler', () => {
  it('Türkçe ve İngilizce aynı belgeleri taşır, iletişim adresi yazılı', () => {
    expect(LEGAL.TR.map((d) => d.id)).toEqual(['privacy', 'kvkk', 'terms']);
    expect(LEGAL.EN.map((d) => d.id)).toEqual(['privacy', 'kvkk', 'terms']);
    for (const set of [LEGAL.TR, LEGAL.EN]) {
      for (const d of set) {
        expect(d.sections.length, d.id).toBeGreaterThan(3);
        for (const s of d.sections) expect(s.p.length, `${d.id}/${s.h}`).toBeGreaterThan(0);
      }
      expect(JSON.stringify(set)).toContain(LEGAL_CONTACT);
    }
    expect(LEGAL.TR.find((d) => d.id === 'kvkk')?.sections.map((s) => s.h)).toContain(
      'KVKK m. 11 kapsamındaki haklarınız',
    );
    expect(LEGAL_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
