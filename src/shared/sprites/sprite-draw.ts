import { gl, EMPTY } from '../../core/gl/context';
import { lookAt, mat4, orbitEye, perspective } from '../../core/gl/mat4';
import { u1, u2, ui, um4, type Program } from '../../core/gl/program';
import { blend } from '../../core/gl/target';
import { DEG } from '../../core/math';
import { S as STATE } from '../../core/state';
import type { GraphNode, ParamDef, Target } from '../../core/types';
import { Grp, N } from '../../graph/params';
import { P } from '../../graph/evaluate';

/** Ortak kamera ayarları (Parçacık ve Nokta Bulutu). */
export function cameraParams(dist = 3.2): ParamDef[] {
  return [
    Grp('kamera', true),
    N('kmes', 0.5, 20, dist, 0.05),
    N('kyor', -90, 90, 0, 1),
    N('kaci', -180, 180, 0, 1),
    N('kyuk', -80, 80, 0, 1),
    N('kfov', 15, 100, 45, 1),
    N('dof', 0, 1, 0),
    N('odak', -5, 5, 0, 0.05, (p) => Number(p.dof) > 0),
  ];
}

const VIEW = mat4();
const PROJ = mat4();

/** Kamera matrislerini ve sprite uniform'larını kurar. */
export function setCamera(pg: Program, n: GraphNode, tg: Target, motionBlur: number): void {
  const d = P(n, 'kmes');
  const fov = P(n, 'kfov') * DEG;
  const eye = orbitEye((P(n, 'kaci') + STATE.time * P(n, 'kyor')) * DEG, P(n, 'kyuk') * DEG, d);
  lookAt(VIEW, eye, [0, 0, 0], [0, 1, 0]);
  perspective(PROJ, fov, tg.w / tg.h, 0.02, 200);
  um4(pg, 'uView', VIEW);
  um4(pg, 'uProj', PROJ);
  u2(pg, 'uRes', tg.w, tg.h);
  u1(pg, 'uSizeK', tg.h / 2 / Math.tan(fov / 2));
  u1(pg, 'uMB', motionBlur);
  u1(pg, 'uFocus', Math.max(0.05, d + P(n, 'odak')));
  u1(pg, 'uDof', P(n, 'dof'));
  u1(pg, 'uTime', STATE.timeW);
}

/** Kamera uzayındaki bir yönü dünya uzayına çevirir (son setCamera'nın görünümüne göre). */
export function viewToWorld(x: number, y: number, z: number): [number, number, number] {
  const V = VIEW;
  return [
    x * (V[0] ?? 0) + y * (V[1] ?? 0) + z * (V[2] ?? 0),
    x * (V[4] ?? 0) + y * (V[5] ?? 0) + z * (V[6] ?? 0),
    x * (V[8] ?? 0) + y * (V[9] ?? 0) + z * (V[10] ?? 0),
  ];
}

let VAO: WebGLVertexArrayObject | null = null;

/** Köşe dizisi (-1..1 dörtgen, üçgen şeridi). */
function cornerVao(): WebGLVertexArrayObject | null {
  if (VAO) return VAO;
  VAO = gl.createVertexArray();
  gl.bindVertexArray(VAO);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return VAO;
}

/**
 * Örnekli dörtgenleri hedefe çizer. clear ise hedef önce saydam temizlenir (aynı hedefe katmanlı çizim için false);
 * sprite dokusu birim 3'e bağlanır. additive: toplamalı ışık; değilse premultiplied normal karışım.
 */
export function drawSprites(
  pg: Program,
  tg: Target,
  count: number,
  shape: number,
  additive: boolean,
  sprite: WebGLTexture | null,
  clear = true,
): void {
  gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb);
  gl.viewport(0, 0, tg.w, tg.h);
  if (clear) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  if (count <= 0) return;
  ui(pg, 'uShape', shape);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, sprite ?? EMPTY);
  ui(pg, 'uSprite', 3);
  blend(additive ? 'add' : 'normal');
  gl.bindVertexArray(cornerVao());
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  gl.bindVertexArray(null);
  blend('off');
}
