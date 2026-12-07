import type { GraphNode, Geo, NodeDef, Runtime } from '../../core/types';
import { DEG, TAU, hueRotate, rgb, seeded } from '../../core/math';
import { trs, type V3 } from '../../core/gl/mat4';
import { S as STATE, VISIBLE } from '../../core/state';
import { C, F, N, S } from '../../graph/params';
import { P, sel, tgt } from '../../graph/evaluate';
import { invalidate } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { toast } from '../../editor/toast';
import { renderScene } from './scene-renderer';
import { freeMesh, registerMesh } from './meshes';
import { parseObj, type ObjResult } from './obj';
import { isGlb, parseGltf } from './gltf';

/** Dosya türü içeriğe göre: "glTF" imzası → .glb; adı .gltf ya da { ile başlıyorsa glTF JSON; değilse OBJ. */
export function parseModel(name: string, buf: ArrayBuffer): ObjResult {
  if (isGlb(buf)) return parseGltf(buf);
  const txt = new TextDecoder().decode(buf);
  if (/\.gltf$/i.test(name) || txt.trimStart().startsWith('{')) return parseGltf(txt);
  return parseObj(txt);
}

/** Şekil seçeneği "Model (OBJ)". */
export const SHAPE_MODEL = 6;
const OBJ_MAX_BYTES = 80 * 1024 * 1024;
/** Modül başına yüklenen modelin şekil kimliği. */
const MODEL = new WeakMap<Runtime, number>();

/** Kopyaları dizer; örnek dizisi modül başına yeniden kullanılır (karede bellek ayırmaz). */
export function buildGeo(n: GraphNode, rt: Runtime): Geo {
  const count = Math.max(1, Math.round(P(n, 'kopya')));
  const lay = sel(n, 'diz');
  const sp = P(n, 'yay');
  const wav = P(n, 'dalga');
  const sz = P(n, 'boy');
  const ces = P(n, 'cesit');
  const base = rgb(n.p.renk);
  const spin = P(n, 'dhiz') * DEG * STATE.time;
  const rot: V3 = [P(n, 'rx') * DEG + spin * 0.6, P(n, 'ry') * DEG + spin, P(n, 'rz') * DEG];
  const geo = (rt.geo ??= { shape: 0, inst: [], R: 1 });
  while (geo.inst.length < count) geo.inst.push({ m: new Float32Array(16), c: [1, 1, 1] });
  geo.inst.length = count;
  const rnd = seeded(12345);
  const p: V3 = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const it = geo.inst[i];
    if (!it) continue;
    p[0] = p[1] = p[2] = 0;
    const f = count > 1 ? i / (count - 1) : 0;
    if (count > 1) {
      if (lay === 0 || lay === 4) {
        // 0: dikey ızgara (duvar), 4: zemin ızgarası (yere yayılır, ışık/gölge sahneleri için)
        const side = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / side);
        const st = sp / Math.max(side - 1, 1);
        p[0] = ((i % side) - (side - 1) / 2) * st;
        p[lay === 4 ? 2 : 1] = ((rows - 1) / 2 - Math.floor(i / side)) * st;
      } else if (lay === 1) {
        const a = (i / count) * TAU;
        p[0] = Math.cos(a) * sp * 0.5;
        p[2] = Math.sin(a) * sp * 0.5;
      } else if (lay === 2) {
        const a = f * TAU * 2.5;
        p[0] = Math.cos(a) * sp * 0.35;
        p[1] = (f - 0.5) * sp;
        p[2] = Math.sin(a) * sp * 0.35;
      } else {
        p[0] = (rnd() - 0.5) * sp;
        p[1] = (rnd() - 0.5) * sp;
        p[2] = (rnd() - 0.5) * sp;
      }
    }
    if (wav) p[1] += Math.sin(STATE.time * 2 + i * 0.6) * wav * 0.4;
    trs(it.m, p, rot, sz);
    it.c = ces ? hueRotate(base, ces * 360 * (count > 1 ? i / count : 0)) : base;
  }
  const sek = sel(n, 'sek');
  // Model seçili ama dosya yoksa küp çizilir (panelde "Dosya seç" görünür)
  geo.shape = sek === SHAPE_MODEL ? (MODEL.get(rt) ?? 0) : sek;
  geo.R = sz * 0.6 + (count > 1 ? sp * (lay === 3 ? 0.7 : 0.55) : 0);
  return geo;
}

export const geometry: NodeDef = {
  key: 'geometri',
  cat: 'd3',
  ab: 'Ge',
  ins: [],
  out: 'geo',
  ps: [
    S('sek', 7),
    F(
      'model',
      '.obj,.glb,.gltf,model/obj,model/gltf-binary,model/gltf+json,text/plain',
      (p) => Number(p.sek) === SHAPE_MODEL,
    ),
    N('boy', 0.1, 3, 1),
    N('rx', -180, 180, 0, 1),
    N('ry', -180, 180, 0, 1),
    N('rz', -180, 180, 0, 1),
    N('dhiz', -180, 180, 30, 1),
    C('renk', '#ff7a59'),
    N('cesit', 0, 1, 0),
    N('kopya', 1, 150, 1, 1),
    S('diz', 5),
    N('yay', 0.5, 12, 3, 0.1),
    N('dalga', 0, 2, 0),
  ],
  run(n, rt) {
    const g = buildGeo(n, rt);
    if (VISIBLE.has(n.id) || STATE.viewTarget === n.id) {
      const tg = tgt(rt, 'o', true);
      renderScene(
        tg,
        [g],
        { d: g.R * 2.6 + 1.2, az: 0.6, el: 0.35, fov: 45 * DEG },
        { mode: 0, bg: [0.05, 0.045, 0.065], bgA: 1, lc: [1, 0.97, 0.92], amb: 0.25, rim: 0.5, fog: 0, la: 0.7 },
      );
      rt.out = tg.tex;
    }
  },
  onFile(n, rt, f) {
    if (f.size > OBJ_MAX_BYTES) {
      toast(t('nodes.geometri.too_big'), null, null, 5000);
      return;
    }
    void f.arrayBuffer().then((buf) => {
      try {
        const { mesh, tris } = parseModel(f.name, buf);
        const old = MODEL.get(rt);
        if (old !== undefined) freeMesh(old);
        MODEL.set(rt, registerMesh(mesh));
        rt.fname = `${f.name} · ${t('nodes.geometri.tris', { n: tris.toLocaleString() })}`;
        rt.err = null;
        n.p.sek = SHAPE_MODEL;
      } catch (e) {
        const code = e instanceof Error ? e.message : '';
        const key = code === 'compressed' || code === 'external' || code === 'size' ? code : 'bad_obj';
        toast(t('nodes.geometri.' + key), null, null, 6000);
      }
      invalidate();
      ui.renderPanel();
    });
  },
  dispose(rt) {
    const id = MODEL.get(rt);
    if (id !== undefined) freeMesh(id);
    MODEL.delete(rt);
  },
};
