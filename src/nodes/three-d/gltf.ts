import { OBJ_MAX_TRIS, finishMesh, type ObjResult } from './obj';

/**
 * glTF 2.0 okuyucu (kendi kodumuz; biçim Khronos'un açık, telifsiz standardı). İkili .glb ya da tamponları
 * dosyanın içine gömülü (data: URI) .gltf okunur. Sahnedeki bütün düğümler dönüşümleriyle (matris ya da
 * konum / dönüş / ölçek) tek ağda birleştirilir; üçgen, üçgen şeridi ve yelpaze ilkelleri, konum, normal ve
 * ilk doku koordinatı alınır. Malzeme, doku resmi, iskelet ve animasyon yok sayılır. Sıkıştırılmış ağlar
 * (Draco, meshopt) ve dış .bin dosyaları desteklenmez: anlaşılır hatayla durur.
 */

type Json = Record<string, unknown>;
type M4 = number[];

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const COMPS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

/** Hata kodları: arayüz bunlara göre ileti seçer. */
export type GltfError = 'compressed' | 'external' | 'empty' | 'size' | 'bad';
const fail = (code: GltfError): never => {
  throw new Error(code);
};

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Dosya .glb mi (ilk dört bayt "glTF"). */
export function isGlb(buf: ArrayBuffer): boolean {
  return buf.byteLength >= 12 && new DataView(buf).getUint32(0, true) === GLB_MAGIC;
}

function base64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function splitGlb(buf: ArrayBuffer): { json: Json; bin: Uint8Array | null } {
  const dv = new DataView(buf);
  if (dv.getUint32(4, true) !== 2) fail('bad');
  const total = Math.min(dv.getUint32(8, true), buf.byteLength);
  let off = 12;
  let json: Json | null = null;
  let bin: Uint8Array | null = null;
  while (off + 8 <= total) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const start = off + 8;
    if (start + len > total) fail('bad');
    if (type === CHUNK_JSON && !json) json = obj(JSON.parse(new TextDecoder().decode(new Uint8Array(buf, start, len))));
    else if (type === CHUNK_BIN && !bin) bin = new Uint8Array(buf, start, len);
    off = start + len + ((4 - (len % 4)) % 4);
  }
  if (!json) return fail('bad');
  return { json, bin };
}

/* ---------- 4×4 matris (sütun sıralı, glTF gibi) ---------- */
const ident = (): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul4(a: M4, b: M4): M4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
      o[c * 4 + r] = s;
    }
  return o;
}
/** Düğümün yerel dönüşümü: matris ya da T · R · S. */
export function localMatrix(n: Json): M4 {
  const m = arr(n.matrix);
  if (m.length === 16) return m.map((v) => num(v));
  const t = arr(n.translation);
  const q = arr(n.rotation);
  const s = arr(n.scale);
  const [x, y, z, w] = q.length === 4 ? q.map((v) => num(v)) : [0, 0, 0, 1];
  const [sx, sy, sz] = s.length === 3 ? s.map((v) => num(v, 1)) : [1, 1, 1];
  const X = x ?? 0;
  const Y = y ?? 0;
  const Z = z ?? 0;
  const W = w ?? 1;
  const SX = sx ?? 1;
  const SY = sy ?? 1;
  const SZ = sz ?? 1;
  return [
    (1 - 2 * (Y * Y + Z * Z)) * SX,
    2 * (X * Y + Z * W) * SX,
    2 * (X * Z - Y * W) * SX,
    0,
    2 * (X * Y - Z * W) * SY,
    (1 - 2 * (X * X + Z * Z)) * SY,
    2 * (Y * Z + X * W) * SY,
    0,
    2 * (X * Z + Y * W) * SZ,
    2 * (Y * Z - X * W) * SZ,
    (1 - 2 * (X * X + Y * Y)) * SZ,
    0,
    num(t[0]),
    num(t[1]),
    num(t[2]),
    1,
  ];
}

/** Erişimci: i. öğenin c. bileşeni (normalleştirilmiş tamsayılar 0–1 / -1–1 aralığına). */
interface Acc {
  count: number;
  comps: number;
  get(i: number, c: number): number;
}

export function parseGltf(src: ArrayBuffer | string): ObjResult {
  let json: Json;
  let glbBin: Uint8Array | null = null;
  try {
    if (typeof src === 'string') json = obj(JSON.parse(src));
    else if (isGlb(src)) ({ json, bin: glbBin } = splitGlb(src));
    else json = obj(JSON.parse(new TextDecoder().decode(src)));
  } catch (e) {
    if (e instanceof Error && ['bad', 'compressed', 'external'].includes(e.message)) throw e;
    return fail('bad');
  }
  if (!json.asset) fail('bad');
  const req = arr(json.extensionsRequired).map(String);
  if (req.some((x) => /draco|meshopt|quantiz/i.test(x))) fail('compressed');

  const bufs = arr(json.buffers).map((b, i) => {
    const uri = obj(b).uri;
    if (uri === undefined) return i === 0 ? glbBin : null;
    const s = String(uri);
    const m = /^data:[^,]*;base64,(.*)$/s.exec(s);
    if (!m) return fail('external');
    return base64(m[1] ?? '');
  });
  const views = arr(json.bufferViews).map(obj);
  const accs = arr(json.accessors).map(obj);

  const accessor = (idx: unknown): Acc | null => {
    const a = accs[num(idx, -1)];
    if (!a) return null;
    if (a.sparse) fail('bad');
    const comps = COMPS[String(a.type)] ?? 0;
    const count = num(a.count);
    const ct = num(a.componentType);
    const size = ct === 5126 || ct === 5125 ? 4 : ct === 5122 || ct === 5123 ? 2 : ct === 5120 || ct === 5121 ? 1 : 0;
    if (!comps || !size) fail('bad');
    const v = views[num(a.bufferView, -1)];
    if (!v) {
      // görünümsüz erişimci: hepsi sıfır
      return { count, comps, get: () => 0 };
    }
    const b = bufs[num(v.buffer)];
    if (!b) return fail('external');
    const stride = num(v.byteStride) || comps * size;
    const base = b.byteOffset + num(v.byteOffset) + num(a.byteOffset);
    if (base - b.byteOffset + stride * (count - 1) + comps * size > b.byteLength) fail('bad');
    const dv = new DataView(b.buffer);
    const norm = !!a.normalized;
    const rd: (o: number) => number =
      ct === 5126
        ? (o) => dv.getFloat32(o, true)
        : ct === 5125
          ? (o) => dv.getUint32(o, true)
          : ct === 5123
            ? norm
              ? (o) => dv.getUint16(o, true) / 65535
              : (o) => dv.getUint16(o, true)
            : ct === 5122
              ? norm
                ? (o) => Math.max(dv.getInt16(o, true) / 32767, -1)
                : (o) => dv.getInt16(o, true)
              : ct === 5121
                ? norm
                  ? (o) => dv.getUint8(o) / 255
                  : (o) => dv.getUint8(o)
                : norm
                  ? (o) => Math.max(dv.getInt8(o) / 127, -1)
                  : (o) => dv.getInt8(o);
    return { count, comps, get: (i, c) => rd(base + i * stride + c * size) };
  };

  const meshes = arr(json.meshes).map(obj);
  const nodes = arr(json.nodes).map(obj);
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  let hasN = true;
  let tris = 0;

  const addMesh = (mi: number, M: M4) => {
    const mesh = meshes[mi];
    if (!mesh) return;
    // normal matrisi: üst 3×3'ün kofaktörü (ters-devrik ile orantılı); ayna dönüşümde sarım çevrilir
    const a = (r: number, c: number) => M[c * 4 + r] ?? 0;
    const cof = [
      a(1, 1) * a(2, 2) - a(1, 2) * a(2, 1),
      a(1, 2) * a(2, 0) - a(1, 0) * a(2, 2),
      a(1, 0) * a(2, 1) - a(1, 1) * a(2, 0),
      a(0, 2) * a(2, 1) - a(0, 1) * a(2, 2),
      a(0, 0) * a(2, 2) - a(0, 2) * a(2, 0),
      a(0, 1) * a(2, 0) - a(0, 0) * a(2, 1),
      a(0, 1) * a(1, 2) - a(0, 2) * a(1, 1),
      a(0, 2) * a(1, 0) - a(0, 0) * a(1, 2),
      a(0, 0) * a(1, 1) - a(0, 1) * a(1, 0),
    ];
    const det = a(0, 0) * (cof[0] ?? 0) + a(0, 1) * (cof[1] ?? 0) + a(0, 2) * (cof[2] ?? 0);
    const flip = det < 0;
    for (const pr0 of arr(mesh.primitives)) {
      const pr = obj(pr0);
      const mode = num(pr.mode, 4);
      if (mode < 4) continue; // nokta ve çizgi ilkelleri atlanır
      if (obj(pr.extensions).KHR_draco_mesh_compression) fail('compressed');
      const at = obj(pr.attributes);
      const pos = accessor(at.POSITION);
      if (!pos || pos.comps !== 3) continue;
      const nor = accessor(at.NORMAL);
      const uv = accessor(at.TEXCOORD_0);
      if (!nor) hasN = false;
      const b = P.length / 3;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.get(i, 0);
        const y = pos.get(i, 1);
        const z = pos.get(i, 2);
        for (let r = 0; r < 3; r++) P.push(a(r, 0) * x + a(r, 1) * y + a(r, 2) * z + a(r, 3));
        if (nor) {
          const nx = nor.get(i, 0);
          const ny = nor.get(i, 1);
          const nz = nor.get(i, 2);
          // kofaktör satır r: cof[r], cof[3+r], cof[6+r] ile çarpım = (adj)ᵀ·n
          for (let r = 0; r < 3; r++) N.push((cof[r] ?? 0) * nx + (cof[3 + r] ?? 0) * ny + (cof[6 + r] ?? 0) * nz);
        } else N.push(0, 0, 0);
        // glTF'de v aşağı doğru; OBJ / GL ile aynı olsun diye çevrilir
        U.push(uv ? uv.get(i, 0) : 0, uv ? 1 - uv.get(i, 1) : 0);
      }
      const idx = accessor(pr.indices);
      const n = idx ? idx.count : pos.count;
      const at0 = (k: number) => b + (idx ? idx.get(k, 0) : k);
      const tri = (i0: number, i1: number, i2: number) => {
        const p = at0(i0);
        const q = at0(i1);
        const r = at0(i2);
        if (p >= b + pos.count || q >= b + pos.count || r >= b + pos.count) fail('bad');
        if (flip) I.push(p, r, q);
        else I.push(p, q, r);
        if (++tris > OBJ_MAX_TRIS) fail('size');
      };
      if (mode === 4) for (let k = 0; k + 2 < n; k += 3) tri(k, k + 1, k + 2);
      else if (mode === 5)
        for (let k = 0; k + 2 < n; k++) {
          if (k % 2) tri(k + 1, k, k + 2);
          else tri(k, k + 1, k + 2);
        }
      else if (mode === 6) for (let k = 1; k + 1 < n; k++) tri(0, k, k + 1);
    }
  };

  const visit = (ni: number, parent: M4, depth: number) => {
    const n = nodes[ni];
    if (!n || depth > 64) return;
    const M = mul4(parent, localMatrix(n));
    if (n.mesh !== undefined) addMesh(num(n.mesh, -1), M);
    for (const c of arr(n.children)) visit(num(c, -1), M, depth + 1);
  };
  const scenes = arr(json.scenes).map(obj);
  const scene = scenes[num(json.scene, 0)] ?? scenes[0];
  if (scene) for (const r of arr(scene.nodes)) visit(num(r, -1), ident(), 0);
  else if (nodes.length) {
    // sahne yoksa: hiçbir düğümün çocuğu olmayan kökler
    const kids = new Set(nodes.flatMap((n) => arr(n.children).map((c) => num(c, -1))));
    nodes.forEach((_, i) => {
      if (!kids.has(i)) visit(i, ident(), 0);
    });
  } else meshes.forEach((_, i) => addMesh(i, ident()));

  if (!tris) fail('empty');
  return { mesh: finishMesh(P, N, U, I, hasN), tris };
}
