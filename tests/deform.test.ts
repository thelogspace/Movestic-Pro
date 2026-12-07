import { describe, expect, it } from 'vitest';
import { DENSE, denseOf, edgeData, meshData } from '../src/nodes/three-d/meshes';
import { deformReach, mergeDeform } from '../src/nodes/three-d/deform';
import type { Deform } from '../src/core/types';

const D = (o: Partial<Deform>): Deform => ({
  amp: 0,
  freq: 2,
  t: 0,
  inflate: 0,
  twist: 0,
  bend: 0,
  axis: 1,
  explode: 0,
  shrink: 0,
  ...o,
});
/** Görünür (keskin) kenar sayısı: her kenar iki üçgende de işaretlenir. */
const edgeCount = (kind: number) => {
  const e = edgeData(meshData(kind)).E;
  let s = 0;
  for (let i = 0; i < e.length; i += 9) s += (e[i] ?? 0) + (e[i + 1] ?? 0) + (e[i + 2] ?? 0);
  return s / 2;
};

describe('Bükücü', () => {
  it('temel ağlar değişmez (kalibrasyon iğneleri köşe sırasına bağlı)', () => {
    const cube = meshData(0);
    expect(cube.P.length / 3).toBe(24);
    expect(cube.I.slice(0, 6)).toEqual([0, 1, 2, 2, 1, 3]);
    expect(meshData(5).P.length / 3).toBe(4);
    expect(meshData(3).P.length / 3).toBe(49 * 2 + 2 * 50);
  });

  it('sık ağlar aynı biçimi daha çok köşeyle verir', () => {
    expect(denseOf(0)).toBe(DENSE);
    expect(denseOf(DENSE + 2)).toBe(DENSE + 2);
    expect(denseOf(101)).toBe(101);
    const d = meshData(DENSE);
    expect(d.P.length / 3).toBe(6 * 17 * 17);
    const ext = (P: number[]) => [Math.min(...P), Math.max(...P)];
    expect(ext(d.P)).toEqual(ext(meshData(0).P));
    expect(meshData(DENSE + 3).P.length).toBeGreaterThan(meshData(3).P.length * 5);
    // küpün iç ızgara kenarları düzlemsel: yalnız 12 dış kenar (her biri 16 parça) keskin
    expect(edgeCount(DENSE)).toBe(12 * 16);
    expect(edgeCount(0)).toBe(12);
  });

  it('kenar ağı yüz merkezi ve yüz normali taşır', () => {
    const e = edgeData(meshData(0));
    expect(e.C.length).toBe(e.P.length);
    expect(e.F.length).toBe(e.P.length);
    // ilk üçgen +X yüzünde
    expect(e.F.slice(0, 3).map((v) => v + 0)).toEqual([1, 0, 0]);
    expect(e.C[0]).toBeCloseTo(0.42);
  });

  it('zincirlenen bükücüler toplanır', () => {
    const a = D({ amp: 0.2, freq: 3, inflate: 0.1, twist: 1, explode: 0.5, shrink: 0.2 });
    const b = D({ inflate: 0.05, bend: 2, axis: 0, shrink: 0.6 });
    const m = mergeDeform(a, b);
    expect(m.amp).toBeCloseTo(0.2);
    expect(m.freq).toBe(3); // ikincinin gürültüsü yok: ilkinin ölçeği kalır
    expect(m.inflate).toBeCloseTo(0.15);
    expect(m.twist).toBe(1);
    expect(m.bend).toBe(2);
    expect(m.axis).toBe(0);
    expect(m.explode).toBe(0.5);
    expect(m.shrink).toBe(0.6);
    expect(mergeDeform(null, b)).toBe(b);
    expect(deformReach(D({}), 1)).toBe(0);
    expect(deformReach(D({ explode: 1 }), 1)).toBeGreaterThan(1);
  });
});
