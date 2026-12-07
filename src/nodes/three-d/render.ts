import type { Geo, GraphNode, NodeDef, Params, Runtime } from '../../core/types';
import { MAT_COUNT } from '../../shared/materials';
import { DEG, rgb } from '../../core/math';
import { IDX, RT, S as STATE, invalidate } from '../../core/state';
import { A, B, C, Grp, I, N, S, X } from '../../graph/params';
import { P, inTex, sel, tgt } from '../../graph/evaluate';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { renderScene, type Fx } from './scene-renderer';
import { meshData } from './meshes';
import { CAM_KEYS, fromOrbit, type ProjCam } from '../mapping/calib';

const GEOS: Geo[] = [];
const pbr = (p: Params) => Number(p.gol) === 5;
const matc = (p: Params) => Number(p.gol) === 6;
const orbit = (p: Params) => Number(p.kam) !== 1;
const proj = (p: Params) => Number(p.kam) === 1;
const fxOn = (p: Params) => Number(p.mfx) > 0;
const fxIn =
  (...k: number[]) =>
  (p: Params) =>
    k.includes(Number(p.mfx));
const hide = () => false;

/** Kalibre kamera ayarları (gizli; kalibrasyon tutamaçları yazar). */
export const CAM_PARAM: Record<(typeof CAM_KEYS)[number], string> = {
  x: 'cx',
  y: 'cy',
  z: 'cz',
  yaw: 'cyaw',
  pitch: 'cpit',
  roll: 'crol',
  fov: 'cfov',
  sx: 'csx',
  sy: 'csy',
};

export function camOf(n: GraphNode): ProjCam {
  const c = {} as ProjCam;
  for (const k of CAM_KEYS) c[k] = Number(n.p[CAM_PARAM[k]]) || 0;
  // henüz kalibre edilmedi: yörünge kamerasının görüntüsü
  return c.fov ? c : orbitCam(n);
}
export function setCam(n: GraphNode, c: ProjCam): void {
  for (const k of CAM_KEYS) n.p[CAM_PARAM[k]] = Math.round(c[k] * 1e5) / 1e5;
}
/** Yörünge kamerasının şu anki hâlinden projektör kamerası. */
const orbitCam = (n: GraphNode): ProjCam =>
  fromOrbit(Number(n.p.aci) || 0, Number(n.p.yuk) || 0, Number(n.p.mes) || 5.5, Number(n.p.fov) || 45);

/** Kalibrasyonun hedeflediği model: ilk bağlı geometrinin şekli ve ilk kopyasının dönüşümü. */
export function calibModel(n: GraphNode): { P: ArrayLike<number>; m: Float32Array; key: string } | null {
  const w = IDX.inWire.get(n.id + '|0');
  const g = w && RT.get(w.a)?.geo;
  const it = g?.inst[0];
  if (!g || !it) return null;
  return { P: meshData(g.shape).P, m: it.m, key: `${g.shape}|${Array.from(it.m, (v) => v.toFixed(3)).join(',')}` };
}

export const calibOn = (rt: Runtime | undefined): boolean => !!rt?.s.calib;

export const render: NodeDef = {
  key: 'render',
  cat: 'd3',
  ab: 'Re',
  ins: [I('geo'), I('geo'), I('geo'), I('img')],
  out: 'img',
  ps: [
    S('gol', 10),
    N('metal', 0, 1, 0.6, 0.01, pbr),
    N('purus', 0.02, 1, 0.3, 0.01, pbr),
    N('cevre', 0, 2, 1, 0.01, pbr),
    S('mal', MAT_COUNT, 0, matc),
    Grp('kamera'),
    S('kam', 2),
    N('mes', 1, 30, 5.5, 0.1, orbit),
    N('yor', -90, 90, 12, 1, orbit),
    N('aci', -180, 180, 0, 1, orbit),
    N('yuk', -80, 80, 18, 1, orbit),
    N('fov', 20, 100, 45, 1, orbit),
    A('kalibre', proj),
    A('kalsifirla', proj),
    N('cx', -100, 100, 0, 0.001, hide),
    N('cy', -100, 100, 0, 0.001, hide),
    N('cz', -100, 100, 0, 0.001, hide),
    N('cyaw', -720, 720, 0, 0.01, hide),
    N('cpit', -720, 720, 0, 0.01, hide),
    N('crol', -720, 720, 0, 0.01, hide),
    N('cfov', 0, 150, 0, 0.01, hide),
    N('csx', -2, 2, 0, 0.0001, hide),
    N('csy', -2, 2, 0, 0.0001, hide),
    X('pins', '', hide),
    Grp('mapping'),
    S('mfx', 9),
    C('mrenk', '#ffffff', fxOn),
    N('mhiz', -3, 3, 0.5, 0.01, fxOn),
    N('mkal', 0, 1, 0.15, 0.01, fxOn),
    S('meksen', 4, 0, fxIn(1, 2)),
    N('mdol', 0, 1, 0.5, 0.01, fxIn(2)),
    N('mbol', 0.05, 3, 0.5, 0.01, fxIn(3, 6)),
    N('mkar', 0, 1, 0, 0.01, fxOn),
    Grp('gorunurluk'),
    S('kap', 3),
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
    const kind = sel(n, 'mfx');
    const fx: Fx | null = kind
      ? {
          kind,
          col: rgb(n.p.mrenk),
          speed: P(n, 'mhiz'),
          width: P(n, 'mkal'),
          level: P(n, 'mdol'),
          grid: P(n, 'mbol'),
          dark: P(n, 'mkar'),
          axis: sel(n, 'meksen'),
        }
      : null;
    renderScene(
      tg,
      GEOS,
      {
        d: P(n, 'mes'),
        az: (P(n, 'aci') + STATE.time * P(n, 'yor')) * DEG,
        el: P(n, 'yuk') * DEG,
        fov: P(n, 'fov') * DEG,
        pc: sel(n, 'kam') === 1 ? camOf(n) : null,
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
        kap: sel(n, 'kap'),
        metal: P(n, 'metal'),
        rough: P(n, 'purus'),
        env: P(n, 'cevre'),
        mat: sel(n, 'mal'),
        fx,
        time: STATE.time,
      },
    );
    rt.out = tg.tex;
  },
  onParam(n, rt, key) {
    // projektör kamerasına ilk geçişte yörünge kamerasının o anki görüntüsünden başlanır
    if (key === 'kam' && Number(n.p.kam) === 1 && !Number(n.p.cfov)) setCam(n, orbitCam(n));
    if (key === 'kam' && Number(n.p.kam) !== 1) rt.s.calib = false;
  },
  act(n, rt, key) {
    if (key === 'kalibre') {
      if (!Number(n.p.cfov)) setCam(n, orbitCam(n));
      rt.s.calib = !rt.s.calib;
      if (rt.s.calib) ui.toast(t('nodes.render.calib_hint'), null, null, 7000);
    } else if (key === 'kalsifirla') {
      setCam(n, orbitCam(n));
      n.p.pins = '';
    }
    invalidate();
  },
  actLabel(n, rt, key) {
    return key === 'kalibre' && calibOn(rt) ? 'nodes.render.act.kalibre_bitir' : null;
  },
};
