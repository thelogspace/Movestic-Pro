import { gl } from './context';
import { VSQ, FH } from './glsl-common';

export interface Program {
  p: WebGLProgram;
  loc(name: string): WebGLUniformLocation | null;
}

function compile(type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('createShader failed');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) ?? '';
    gl.deleteShader(s);
    throw new Error('Shader: ' + log);
  }
  return s;
}

export function makeProgram(vs: string, fs: string): Program {
  const p = gl.createProgram();
  if (!p) throw new Error('createProgram failed');
  const v = compile(gl.VERTEX_SHADER, vs);
  const f = compile(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + (gl.getProgramInfoLog(p) ?? ''));
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    p,
    loc(name) {
      let l = cache.get(name);
      if (l === undefined) {
        l = gl.getUniformLocation(p, name);
        cache.set(name, l);
      }
      return l;
    },
  };
}

type Entry = { pg: Program } | { err: string };
const CACHE = new Map<string, Entry>();
/** tam ekran shader gövdeleri: modül anahtarı → kaynak (kayıt defteri doldurur) */
export const FS_BODIES = new Map<string, string>();

function cached(key: string, build: () => Program): Program {
  let e = CACHE.get(key);
  if (!e) {
    try {
      e = { pg: build() };
    } catch (err) {
      e = { err: err instanceof Error ? err.message : String(err) };
      console.error(key, e.err);
    }
    CACHE.set(key, e);
  }
  if ('err' in e) throw new Error(e.err);
  return e.pg;
}

/** Tam ekran üçgen + ortak başlıklı fragment shader programı. */
export function prog(key: string): Program {
  return cached(key, () => {
    const body = FS_BODIES.get(key);
    if (body === undefined) throw new Error('Unknown program: ' + key);
    return makeProgram(VSQ, FH + body);
  });
}

/** Özel vertex/fragment çifti (parçacık, yazı, 3D). */
export function progCustom(key: string, vs: () => string, fs: () => string): Program {
  return cached(key, () => makeProgram(vs(), fs()));
}

export const u1 = (pg: Program, n: string, v: number): void => {
  const l = pg.loc(n);
  if (l) gl.uniform1f(l, v);
};
export const u2 = (pg: Program, n: string, a: number, b: number): void => {
  const l = pg.loc(n);
  if (l) gl.uniform2f(l, a, b);
};
export const u3 = (pg: Program, n: string, a: number, b: number, c: number): void => {
  const l = pg.loc(n);
  if (l) gl.uniform3f(l, a, b, c);
};
export const u3v = (pg: Program, n: string, v: ArrayLike<number>): void => {
  const l = pg.loc(n);
  if (l) gl.uniform3f(l, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
};
export const u4 = (pg: Program, n: string, a: number, b: number, c: number, d: number): void => {
  const l = pg.loc(n);
  if (l) gl.uniform4f(l, a, b, c, d);
};
export const ui = (pg: Program, n: string, v: number): void => {
  const l = pg.loc(n);
  if (l) gl.uniform1i(l, v);
};
export const um4 = (pg: Program, n: string, m: Float32Array): void => {
  const l = pg.loc(n);
  if (l) gl.uniformMatrix4fv(l, false, m);
};
