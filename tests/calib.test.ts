import { describe, expect, it } from 'vitest';
import {
  fromOrbit,
  parsePins,
  pinsStr,
  project,
  projMatrix,
  refPoints,
  solveCam,
  viewMatrix,
  worldPoint,
  type ProjCam,
  type V3,
} from '../src/nodes/mapping/calib';
import { lookAt, mat4, orbitEye, perspective } from '../src/core/gl/mat4';
import { meshData } from '../src/nodes/three-d/meshes';

const mul = (m: Float32Array, v: number[]): number[] =>
  [0, 1, 2, 3].map(
    (r) =>
      (m[r] ?? 0) * (v[0] ?? 0) +
      (m[4 + r] ?? 0) * (v[1] ?? 0) +
      (m[8 + r] ?? 0) * (v[2] ?? 0) +
      (m[12 + r] ?? 0) * (v[3] ?? 0),
  );

const cube: V3[] = [];
for (let c = 0; c < 8; c++) cube.push([c & 1 ? 0.5 : -0.5, c & 2 ? 0.5 : -0.5, c & 4 ? 0.5 : -0.5]);

describe('projector camera', () => {
  it('orbit equivalent matches the orbit look-at camera', () => {
    const c = fromOrbit(30, 20, 5, 45);
    const V = viewMatrix(mat4(), c);
    const L = lookAt(mat4(), orbitEye(30 * (Math.PI / 180), 20 * (Math.PI / 180), 5), [0, 0, 0], [0, 1, 0]);
    for (let i = 0; i < 16; i++) expect(V[i]).toBeCloseTo(L[i] ?? 0, 5);
  });
  it('project() agrees with the GL matrices, lens shift included', () => {
    const c: ProjCam = { ...fromOrbit(-40, 15, 4, 50), roll: 7, sx: 0.05, sy: 0.2 };
    const PV = mat4();
    const P = projMatrix(mat4(), c, 16 / 9, 0.05, 300);
    const V = viewMatrix(mat4(), c);
    for (const X of cube) {
      const e = mul(V, [...X, 1]);
      const cl = mul(P, e);
      const s = project(c, 16 / 9, X);
      expect(s).not.toBeNull();
      expect(s?.[0]).toBeCloseTo(((cl[0] ?? 0) / (cl[3] ?? 1)) * 0.5 + 0.5, 5);
      expect(s?.[1]).toBeCloseTo(((cl[1] ?? 0) / (cl[3] ?? 1)) * 0.5 + 0.5, 5);
    }
    expect(PV.length).toBe(16);
    // perspektifle aynı (kaydırma yokken)
    const p0 = projMatrix(mat4(), { ...c, sx: 0, sy: 0 }, 1.5, 0.1, 100);
    const p1 = perspective(mat4(), (c.fov * Math.PI) / 180, 1.5, 0.1, 100);
    for (let i = 0; i < 16; i++) expect(p0[i]).toBeCloseTo(p1[i] ?? 0, 6);
  });
  it('recovers a real projector from 6+ point matches', () => {
    const truth: ProjCam = { x: 1.2, y: 2.1, z: 4.3, yaw: 14, pitch: -22, roll: 3, fov: 38, sx: 0, sy: 0.25 };
    const pins = cube.map((X) => {
      const s = project(truth, 16 / 9, X) as [number, number];
      return { X, u: s[0], v: s[1] };
    });
    const { cam, err } = solveCam(fromOrbit(0, 18, 5.5, 45), pins, 16 / 9, 200);
    expect(err).toBeLessThan(0.004); // 1080p'de ~4 piksel
    for (const p of pins) {
      const s = project(cam, 16 / 9, p.X) as [number, number];
      expect(Math.abs(s[0] - p.u)).toBeLessThan(0.006);
    }
  });
  it('a single dragged point lands where it is dropped, the rest of the camera barely changes', () => {
    const start = fromOrbit(20, 15, 5, 45);
    const X = cube[7] as V3;
    const s0 = project(start, 1.5, X) as [number, number];
    const { cam } = solveCam(start, [{ X, u: s0[0] + 0.05, v: s0[1] - 0.03 }], 1.5);
    const s1 = project(cam, 1.5, X) as [number, number];
    expect(s1[0]).toBeCloseTo(s0[0] + 0.05, 2);
    expect(s1[1]).toBeCloseTo(s0[1] - 0.03, 2);
    expect(Math.abs(cam.fov - start.fov)).toBeLessThan(3);
  });
  it('reference points are the model corners', () => {
    const md = meshData(0);
    const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const r = refPoints(md.P, m);
    expect(r.length).toBe(8);
    const ws = r.map((i) => worldPoint(md.P, m, i).map((v) => Math.round(Math.abs(v) * 100)));
    for (const w of ws) expect(new Set(w).size).toBe(1); // |x|=|y|=|z|
  });
  it('pins round-trip as text and ignore junk', () => {
    const p = [
      { i: 3, u: 0.25, v: 0.5 },
      { i: 10, u: 0.9, v: 0.1 },
    ];
    expect(parsePins(pinsStr(p))).toEqual(p);
    expect(parsePins('a,b;1,2')).toEqual([]);
  });
});
