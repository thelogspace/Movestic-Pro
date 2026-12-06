import type { Geo, NodeDef, Params } from '../../core/types';
import { MAT_COUNT } from '../../shared/materials';
import { DEG, rgb } from '../../core/math';
import { IDX, RT, S as STATE } from '../../core/state';
import { B, C, I, N, S } from '../../graph/params';
import { P, inTex, sel, tgt } from '../../graph/evaluate';
import { renderScene } from './scene-renderer';

const GEOS: Geo[] = [];
const pbr = (p: Params) => Number(p.gol) === 5;
const matc = (p: Params) => Number(p.gol) === 6;

export const render: NodeDef = {
  key: 'render',
  cat: 'd3',
  ab: 'Re',
  ins: [I('geo'), I('geo'), I('geo'), I('img')],
  out: 'img',
  ps: [
    S('gol', 7),
    N('metal', 0, 1, 0.6, 0.01, pbr),
    N('purus', 0.02, 1, 0.3, 0.01, pbr),
    N('cevre', 0, 2, 1, 0.01, pbr),
    S('mal', MAT_COUNT, 0, matc),
    N('mes', 1, 30, 5.5, 0.1),
    N('yor', -90, 90, 12, 1),
    N('aci', -180, 180, 0, 1),
    N('yuk', -80, 80, 18, 1),
    N('fov', 20, 100, 45, 1),
    N('isik', -180, 180, 35, 1),
    C('irenk', '#fff4e6'),
    N('ort', 0, 1, 0.22),
    N('kenar', 0, 2, 0.6),
    N('sis', 0, 1, 0),
    C('arka', '#120f17'),
    B('seffaf'),
  ],
  run(n, rt) {
    GEOS.length = 0;
    for (let i = 0; i < 3; i++) {
      const w = IDX.inWire.get(n.id + '|' + i);
      const g = w && RT.get(w.a)?.geo;
      if (g) GEOS.push(g);
    }
    const tg = tgt(rt, 'o', true);
    renderScene(
      tg,
      GEOS,
      {
        d: P(n, 'mes'),
        az: (P(n, 'aci') + STATE.time * P(n, 'yor')) * DEG,
        el: P(n, 'yuk') * DEG,
        fov: P(n, 'fov') * DEG,
      },
      {
        mode: sel(n, 'gol'),
        bg: rgb(n.p.arka),
        bgA: sel(n, 'seffaf') ? 0 : 1,
        lc: rgb(n.p.irenk),
        amb: P(n, 'ort'),
        rim: P(n, 'kenar'),
        fog: P(n, 'sis'),
        la: P(n, 'isik') * DEG,
        tex: inTex(n, 3),
        metal: P(n, 'metal'),
        rough: P(n, 'purus'),
        env: P(n, 'cevre'),
        mat: sel(n, 'mal'),
      },
    );
    rt.out = tg.tex;
  },
};
