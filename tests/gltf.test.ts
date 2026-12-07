import { describe, expect, it } from 'vitest';
import { isGlb, localMatrix, parseGltf } from '../src/nodes/three-d/gltf';
import { parseModel } from '../src/nodes/three-d/geometry';

/** Kare: 4 köşe (konum + normal + uv), 6 indis (uint16). */
function quadBin(): { bin: Uint8Array; views: object[]; accessors: object[] } {
  const pos = new Float32Array([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0]);
  const nor = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const idx = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const parts = [pos, nor, uv, idx];
  const sizes = parts.map((p) => p.byteLength);
  const bin = new Uint8Array(sizes.reduce((a, b) => a + b, 0));
  let off = 0;
  const views = parts.map((p, i) => {
    bin.set(new Uint8Array(p.buffer), off);
    const v = { buffer: 0, byteOffset: off, byteLength: sizes[i] };
    off += sizes[i] ?? 0;
    return v;
  });
  const accessors = [
    { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [2, 2, 0] },
    { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
    { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
    { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' },
  ];
  return { bin, views, accessors };
}

function glb(json: object, bin: Uint8Array): ArrayBuffer {
  let js = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (js.length % 4)) % 4;
  if (pad) js = new Uint8Array([...js, ...new Array<number>(pad).fill(0x20)]);
  const bl = bin.length + ((4 - (bin.length % 4)) % 4);
  const total = 12 + 8 + js.length + 8 + bl;
  const out = new ArrayBuffer(total);
  const dv = new DataView(out);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, js.length, true);
  dv.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, js.length).set(js);
  const o = 20 + js.length;
  dv.setUint32(o, bl, true);
  dv.setUint32(o + 4, 0x004e4942, true);
  new Uint8Array(out, o + 8, bin.length).set(bin);
  return out;
}

const quadJson = (extra: object = {}, prim: object = {}) => {
  const q = quadBin();
  return {
    q,
    json: {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, ...prim }] }],
      buffers: [{ byteLength: q.bin.length }],
      bufferViews: q.views,
      accessors: q.accessors,
      ...extra,
    },
  };
};

const ext = (P: number[], c: number) => {
  const v = P.filter((_, i) => i % 3 === c);
  return [Math.min(...v), Math.max(...v)];
};

describe('glTF okuyucu', () => {
  it('.glb: kareyi okur, ortalar, ölçekler, v eksenini çevirir', () => {
    const { q, json } = quadJson();
    const buf = glb(json, q.bin);
    expect(isGlb(buf)).toBe(true);
    const r = parseGltf(buf);
    expect(r.tris).toBe(2);
    expect(r.mesh.I).toEqual([0, 1, 2, 0, 2, 3]);
    expect(ext(r.mesh.P, 0)).toEqual([-0.5, 0.5]);
    expect(ext(r.mesh.P, 1)).toEqual([-0.5, 0.5]);
    expect(r.mesh.N.slice(0, 3)).toEqual([0, 0, 1]);
    expect(r.mesh.U.slice(0, 2)).toEqual([0, 1]);
  });

  it('gömülü .gltf (data URI) ve düğüm dönüşümü', () => {
    const { q, json } = quadJson({
      nodes: [
        { children: [1], translation: [10, 0, 0] },
        { mesh: 0, scale: [1, 3, 1] },
      ],
    });
    let s = '';
    q.bin.forEach((b) => (s += String.fromCharCode(b)));
    const j = {
      ...json,
      buffers: [{ byteLength: q.bin.length, uri: 'data:application/octet-stream;base64,' + btoa(s) }],
    };
    const r = parseModel('kare.gltf', new TextEncoder().encode(JSON.stringify(j)).buffer);
    expect(r.tris).toBe(2);
    // y ekseni 3 kat: en uzun yarı boy y, 0,5'e ölçeklenir; x 1/3'ü
    expect(ext(r.mesh.P, 1)).toEqual([-0.5, 0.5]);
    expect(ext(r.mesh.P, 0)[1]).toBeCloseTo(1 / 6);
  });

  it('ayna ölçekte sarımı çevirir, normal yönünü korur', () => {
    const { q, json } = quadJson({ nodes: [{ mesh: 0, scale: [-1, 1, 1] }] });
    const r = parseGltf(glb(json, q.bin));
    expect(r.mesh.I.slice(0, 3)).toEqual([0, 2, 1]);
    // ayna x'te: z normali (kofaktör) yine +z ile aynı doğrultuda kalır (işaret det ile)
    expect(Math.abs(r.mesh.N[2] ?? 0)).toBeCloseTo(1);
  });

  it('üçgen şeridi ve yelpaze', () => {
    const strip = quadJson({}, { mode: 5 });
    expect(parseGltf(glb(strip.json, strip.q.bin)).tris).toBe(4);
    const fan = quadJson({}, { mode: 6 });
    expect(parseGltf(glb(fan.json, fan.q.bin)).tris).toBe(4);
    const pts = quadJson({}, { mode: 0 });
    expect(() => parseGltf(glb(pts.json, pts.q.bin))).toThrow('empty');
  });

  it('sıkıştırılmış ve dış dosyalı glTF anlaşılır hatayla durur', () => {
    const c = quadJson({ extensionsRequired: ['KHR_draco_mesh_compression'] });
    expect(() => parseGltf(glb(c.json, c.q.bin))).toThrow('compressed');
    const e = quadJson();
    const j = { ...e.json, buffers: [{ byteLength: 10, uri: 'model.bin' }] };
    expect(() => parseGltf(JSON.stringify(j))).toThrow('external');
    expect(() => parseGltf('{"nope":1}')).toThrow('bad');
    expect(() => parseGltf('çöp')).toThrow('bad');
  });

  it('dönüş (dördey) matrisi', () => {
    // y ekseni etrafında 90°: x → -z
    const s = Math.SQRT1_2;
    const m = localMatrix({ rotation: [0, s, 0, s] });
    expect(m[0]).toBeCloseTo(0);
    expect(m[2]).toBeCloseTo(-1);
    expect(m[8]).toBeCloseTo(1);
  });

  it('OBJ yine OBJ olarak okunur', () => {
    const r = parseModel('a.obj', new TextEncoder().encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n').buffer);
    expect(r.tris).toBe(1);
  });
});
