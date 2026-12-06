import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { hash1 } from '../../core/math';
import { A, I, N, S } from '../../graph/params';
import { P, inNum, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/** Tetikten bu yana geçen süreye göre zarf (atak → üstel bırakma). Saf fonksiyon. */
export function envelopeAt(since: number, attack: number, release: number): number {
  if (since < 0) return 0;
  const at = Math.max(attack, 1e-4);
  if (since < at) return since / at;
  return Math.exp(((since - at) / Math.max(release, 1e-3)) * -3);
}

/** Yükselen kenar: önceki değer eşiğin altındayken şimdiki eşiğe ulaştı mı (küçük histerezisle). Saf fonksiyon. */
export const risingEdge = (prev: number, cur: number, th: number): boolean => prev < th - 0.02 && cur >= th;

interface TrigState {
  prev: number;
  at: number;
  count: number;
  rnd: number;
  fired: boolean;
  manual: boolean;
}
const ts = (rt: Runtime) =>
  local<TrigState>(rt, () => ({ prev: 0, at: -1e9, count: 0, rnd: 0, fired: false, manual: false }));

const is = (k: string, v: number) => (p: Params) => Number(p[k]) === v;

/** Tetik: giriş eşiği geçince zarf, adım sayacı ya da yeni rastgele değer üretir (vuruş/ritim için). */
export const trigger: NodeDef = {
  key: 'tetik',
  cat: 'num',
  ab: 'Tt',
  isNew: true,
  ins: [I('num')],
  out: 'num',
  ps: [
    S('mod', 3),
    N('esik', 0, 1, 0.5),
    N('atak', 0, 1, 0.02, 0.005, is('mod', 0)),
    N('birak', 0.02, 4, 0.45, 0.01, is('mod', 0)),
    N('adim', 2, 32, 4, 1, is('mod', 1)),
    A('tetikle'),
  ],
  num(n, rt) {
    const s = ts(rt);
    if (s.at > STATE.time) {
      s.at = -1e9; // zaman başa sarıldı
      s.count = 0;
    }
    const x = inNum(n, 0) ?? 0;
    const edge = risingEdge(s.prev, x, P(n, 'esik'));
    s.prev = x;
    if (edge || s.manual) {
      s.manual = false;
      s.at = STATE.time;
      s.count++;
      s.rnd = hash1(s.count * 7.31 + STATE.time);
    }
    const mode = sel(n, 'mod');
    if (mode === 1) {
      const steps = Math.max(2, Math.round(P(n, 'adim')));
      return (s.count % steps) / (steps - 1);
    }
    if (mode === 2) return s.rnd;
    return envelopeAt(STATE.time - s.at, P(n, 'atak'), P(n, 'birak'));
  },
  act(_n, rt) {
    ts(rt).manual = true;
  },
};
