import type { Deform, Geo, NodeDef } from '../../core/types';
import { DEG } from '../../core/math';
import { IDX, RT, S as STATE, VISIBLE } from '../../core/state';
import { I, N, S } from '../../graph/params';
import { P, sel, tgt } from '../../graph/evaluate';
import { renderScene } from './scene-renderer';
import { denseOf } from './meshes';

/**
 * İki bükücü zincirlenirse etkiler toplanır; gürültünün ölçeği ve ekseni sonrakinden gelir.
 * Saf fonksiyon (test edilir).
 */
export function mergeDeform(a: Deform | null | undefined, b: Deform): Deform {
  if (!a) return b;
  return {
    amp: a.amp + b.amp,
    freq: b.amp > 0 ? b.freq : a.freq,
    t: b.amp > 0 ? b.t : a.t,
    inflate: a.inflate + b.inflate,
    twist: a.twist + b.twist,
    bend: a.bend + b.bend,
    axis: b.twist || b.bend ? b.axis : a.axis,
    explode: a.explode + b.explode,
    shrink: Math.min(1, Math.max(a.shrink, b.shrink)),
  };
}

/** Bükücünün modelin çevresine eklediği pay (önizleme kamerası ve Render'ın sahne yarıçapı için). */
export function deformReach(d: Deform, R: number): number {
  return Math.abs(d.inflate) + Math.abs(d.amp) + d.explode * 1.4 + R * Math.min(0.5, Math.abs(d.bend) * 0.3);
}

export const deform: NodeDef = {
  key: 'bukucu',
  cat: 'd3',
  ab: 'Bk',
  isNew: true,
  ins: [I('geo')],
  out: 'geo',
  ps: [
    N('gur', 0, 1, 0.15, 0.01),
    N('golc', 0.2, 10, 2, 0.05),
    N('ghiz', -3, 3, 0.4, 0.01),
    N('sis', -0.5, 1, 0, 0.01),
    S('eksen', 3, 1),
    N('burk', -720, 720, 0, 1),
    N('egim', -360, 360, 0, 1),
    N('pat', 0, 3, 0, 0.01),
    N('kucul', 0, 1, 0, 0.01),
  ],
  run(n, rt) {
    const w = IDX.inWire.get(n.id + '|0');
    const src = w ? RT.get(w.a)?.geo : null;
    if (!src) {
      delete rt.geo;
      rt.out = null;
      return;
    }
    const own: Deform = {
      amp: P(n, 'gur'),
      freq: P(n, 'golc'),
      t: STATE.time * P(n, 'ghiz'),
      inflate: P(n, 'sis'),
      twist: P(n, 'burk') * DEG,
      bend: P(n, 'egim') * DEG,
      axis: sel(n, 'eksen'),
      explode: P(n, 'pat'),
      shrink: P(n, 'kucul'),
    };
    const def = mergeDeform(src.def, own);
    const g: Geo = (rt.geo ??= { shape: 0, inst: [], R: 1 });
    // burma ve eğme için yerleşik şekillerin sık bölünmüş ağı (modeller olduğu gibi)
    g.shape = denseOf(src.shape);
    g.inst = src.inst;
    g.def = def;
    g.R = src.R + deformReach(def, src.R) - (src.def ? deformReach(src.def, src.R) : 0);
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
};
