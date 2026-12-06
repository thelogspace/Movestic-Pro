import type { NodeDef, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { A, I, N, S } from '../../graph/params';
import { P, inNum, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

interface Acc {
  v: number;
  dir: number;
}
const st = (rt: Runtime) => local<Acc>(rt, () => ({ v: 0, dir: 1 }));

/** Bir adım: v'ye hız·dt ekler ve kipe göre sarar (0–1 döngü), sınırlar ya da gidip gelir. Saf fonksiyon. */
export function accStep(a: Acc, speed: number, dt: number, mode: number): number {
  a.v += speed * dt * (mode === 2 ? a.dir : 1);
  if (mode === 0) a.v -= Math.floor(a.v);
  else if (mode === 1) a.v = Math.min(1, Math.max(0, a.v));
  else if (a.v > 1 || a.v < 0) {
    a.dir = -a.dir;
    a.v = a.v > 1 ? 2 - a.v : -a.v;
  }
  return a.v;
}

/**
 * Biriktir: girişteki sayıyı hız olarak toplar. Ses seviyesi bağlanırsa müzik yükseldikçe dönüş hızlanır,
 * durunca durur (sarsıntısız). Döngü (0→1 sarar), Sınırla (0–1 arası kalır), Gidip gel.
 */
export const accumulate: NodeDef = {
  key: 'biriktir',
  cat: 'num',
  ab: 'Bi',
  isNew: true,
  ins: [I('num')],
  out: 'num',
  ps: [N('hiz', -5, 5, 0.2), N('taban', -2, 2, 0), S('mod', 3), A('sifirla')],
  act(_n, rt) {
    const a = st(rt);
    a.v = 0;
    a.dir = 1;
  },
  num(n, rt) {
    const x = inNum(n, 0) ?? 1;
    return accStep(st(rt), (x + P(n, 'taban')) * P(n, 'hiz'), STATE.dt, sel(n, 'mod'));
  },
};
