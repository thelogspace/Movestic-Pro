import type { NodeDef, Params } from '../../core/types';
import { gl, EMPTY } from '../../core/gl/context';
import { progCustom, u1, u3, u3v, ui } from '../../core/gl/program';
import { COARSE } from '../../core/dom';
import { DEG, rgb } from '../../core/math';
import { paletteInto } from '../../core/palettes';
import { S as STATE } from '../../core/state';
import { B, C, Grp, I, N, S } from '../../graph/params';
import { P, inTex, sel, tgt } from '../../graph/evaluate';
import { cameraParams, drawSprites, setCamera } from '../../shared/sprites/sprite-draw';
import { CLOUD_FS, CLOUD_LINE_VS, CLOUD_VS } from './cloud-shaders';

/** Cihaz başına en fazla nokta (mobilde dörtte bir). */
export const MAX_POINTS = COARSE ? 65536 : 262144;
const PAL = new Float32Array(15);
const ROT = new Float32Array(9);
const is =
  (k: string, ...v: number[]) =>
  (p: Params) =>
    v.includes(Number(p[k]));

/** Y·X·Z sırasıyla döndürme matrisi (sütun öncelikli 3×3). */
export function rotation3(out: Float32Array, rx: number, ry: number, rz: number): Float32Array {
  const cx = Math.cos(rx),
    sx = Math.sin(rx),
    cy = Math.cos(ry),
    sy = Math.sin(ry),
    cz = Math.cos(rz),
    sz = Math.sin(rz);
  // R = Ry * Rx * Rz
  out[0] = cy * cz + sy * sx * sz;
  out[1] = cx * sz;
  out[2] = -sy * cz + cy * sx * sz;
  out[3] = -cy * sz + sy * sx * cz;
  out[4] = cx * cz;
  out[5] = sy * sz + cy * sx * cz;
  out[6] = sy * cx;
  out[7] = -sx;
  out[8] = cy * cx;
  return out;
}

/** Izgara boyutlarını nokta sınırına sığdırır. Saf fonksiyon. */
export function fitCounts(nx: number, ny: number, nz: number, max: number): [number, number, number] {
  let x = Math.max(2, Math.round(nx));
  let y = Math.max(1, Math.round(ny));
  let z = Math.max(1, Math.round(nz));
  const total = x * y * z;
  if (total > max) {
    const k = Math.cbrt(max / total);
    x = Math.max(2, Math.floor(x * (z > 1 ? k : Math.sqrt(max / total))));
    y = Math.max(1, Math.floor(y * (z > 1 ? k : Math.sqrt(max / total))));
    z = Math.max(1, Math.floor(z * (z > 1 ? k : 1)));
    while (x * y * z > max) x--;
  }
  return [x, y, z];
}

export const pointCloud: NodeDef = {
  key: 'bulut',
  cat: 'pt',
  ab: 'Nb',
  isNew: true,
  ins: [I('img'), I('img')],
  out: 'img',
  ps: [
    Grp('taban'),
    S('form', 8),
    N('nx', 2, 512, 160, 1),
    N('ny', 1, 512, 90, 1),
    N('nz', 1, 64, 1, 1),
    N('genx', 0.1, 8, 3.2),
    N('geny', 0.1, 8, 1.8),
    N('genz', 0, 8, 1),
    N('rx', -180, 180, 0, 1),
    N('ry', -180, 180, 0, 1),
    N('rz', -180, 180, 0, 1),
    N('dhiz', -90, 90, 0, 1),
    Grp('harita'),
    B('mrenk', 1),
    N('mboyut', 0, 1, 0),
    N('myer', -2, 2, 0),
    N('mkes', 0, 1, 0),
    Grp('alan'),
    N('fgen', 0, 2, 0.12),
    N('folc', 0.1, 10, 1.3),
    N('fhiz', 0, 3, 0.25),
    N('fakis', -2, 2, 0),
    N('fokt', 1, 4, 2, 1),
    N('dagil', 0, 2, 0),
    N('bukul', -360, 360, 0, 1),
    N('kures', 0, 1, 0),
    N('ksx', -2, 2, 0, 0.01, (p) => Number(p.kures) > 0),
    N('ksy', -2, 2, 0, 0.01, (p) => Number(p.kures) > 0),
    N('ksr', 0.05, 3, 0.6, 0.01, (p) => Number(p.kures) > 0),
    N('dalgag', 0, 1, 0),
    N('dalgaf', 0.5, 30, 6, 0.1, (p) => Number(p.dalgag) > 0),
    N('dalgah', 0, 10, 2, 0.1, (p) => Number(p.dalgag) > 0),
    Grp('cizim'),
    S('cizim', 2),
    S('sekil', 8, 0, is('cizim', 0)),
    N('boyut', 0.1, 30, 2.5, 0.05),
    N('opak', 0, 1, 0.9),
    S('renkmod', 4, 1),
    C('renk1', '#4fc1c9', is('renkmod', 0, 1, 2)),
    C('renk2', '#ff7a59', is('renkmod', 1, 2)),
    S('palet', 5, 2, is('renkmod', 3)),
    S('karisim', 2),
    N('hb', 0, 1, 0),
    ...cameraParams(3.2),
  ],
  run(n, rt) {
    const [nx, ny, nz] = fitCounts(P(n, 'nx'), P(n, 'ny'), P(n, 'nz'), MAX_POINTS);
    const lines = sel(n, 'cizim') === 1;
    const pg = lines
      ? progCustom(
          '_cloudl',
          () => CLOUD_LINE_VS,
          () => CLOUD_FS,
        )
      : progCustom(
          '_cloud',
          () => CLOUD_VS,
          () => CLOUD_FS,
        );
    const tg = tgt(rt, 'o');
    gl.useProgram(pg.p);
    const l = pg.loc('uN');
    if (l) gl.uniform3i(l, nx, ny, nz);
    ui(pg, 'uForm', sel(n, 'form'));
    u3(pg, 'uGen', P(n, 'genx'), P(n, 'geny'), P(n, 'genz'));
    const spin = P(n, 'dhiz') * STATE.time;
    rotation3(ROT, P(n, 'rx') * DEG, (P(n, 'ry') + spin) * DEG, P(n, 'rz') * DEG);
    const lr = pg.loc('uRot');
    if (lr) gl.uniformMatrix3fv(lr, false, ROT);
    const map = inTex(n, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, map ?? EMPTY);
    ui(pg, 'uMap', 0);
    u1(pg, 'uHasMap', map ? 1 : 0);
    u1(pg, 'uMapCol', sel(n, 'mrenk'));
    u1(pg, 'uMapSize', P(n, 'mboyut'));
    u1(pg, 'uMapDisp', P(n, 'myer'));
    u1(pg, 'uMapCut', P(n, 'mkes'));
    u1(pg, 'uFAmp', P(n, 'fgen'));
    u1(pg, 'uFFreq', P(n, 'folc'));
    u1(pg, 'uFSpeed', P(n, 'fhiz'));
    u1(pg, 'uFFlow', P(n, 'fakis'));
    ui(pg, 'uFOct', Math.round(P(n, 'fokt')));
    u1(pg, 'uDisperse', P(n, 'dagil'));
    u1(pg, 'uTwist', P(n, 'bukul') * DEG);
    u1(pg, 'uSph', P(n, 'kures'));
    u3(pg, 'uSphPos', P(n, 'ksx'), P(n, 'ksy'), 0);
    u1(pg, 'uSphR', P(n, 'ksr'));
    u1(pg, 'uRipA', P(n, 'dalgag'));
    u1(pg, 'uRipF', P(n, 'dalgaf'));
    u1(pg, 'uRipS', P(n, 'dalgah'));
    u1(pg, 'uSize', P(n, 'boyut') * 0.002);
    u1(pg, 'uOpacity', P(n, 'opak'));
    ui(pg, 'uColMode', sel(n, 'renkmod'));
    u3v(pg, 'uC1', rgb(n.p.renk1));
    u3v(pg, 'uC2', rgb(n.p.renk2));
    const pl = pg.loc('uPal');
    if (pl) gl.uniform3fv(pl, paletteInto(PAL, sel(n, 'palet')));
    u1(pg, 'uLineW', 0.5);
    setCamera(pg, n, tg, lines ? 0 : P(n, 'hb') * 0.08);
    const count = lines ? (nx - 1) * ny * nz : nx * ny * nz;
    drawSprites(pg, tg, count, lines ? 8 : sel(n, 'sekil'), sel(n, 'karisim') === 0, inTex(n, 1));
    rt.out = tg.tex;
  },
};
