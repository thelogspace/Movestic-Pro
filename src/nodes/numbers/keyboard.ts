import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { keyDown, keyPresses, normKey } from '../../core/keys';
import { N, S, X } from '../../graph/params';
import { P, sel, str } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

interface KeyState {
  seen: number;
  on: boolean;
  at: number;
  v: number;
}
const st = (rt: Runtime) => local<KeyState>(rt, () => ({ seen: -1, on: false, at: -1e9, v: 0 }));
const env = (p: Params) => Number(p.mod) === 2;

/** Klavye: bir tuşa basılıyken 1, aç-kapa ya da basınca sönen zarf. Canlı performansta sahne tetiklemek için. */
export const keyboard: NodeDef = {
  key: 'klavye',
  cat: 'num',
  ab: 'Kv',
  isNew: true,
  ins: [],
  out: 'num',
  ps: [X('tus', '1'), S('mod', 3), N('birak', 0.05, 3, 0.4, 0.01, env), N('yum', 0, 0.95, 0.4)],
  num(n, rt) {
    const s = st(rt);
    const k = normKey(str(n, 'tus') || '1');
    const c = keyPresses(k);
    if (s.seen < 0) s.seen = c;
    if (c !== s.seen) {
      s.seen = c;
      s.on = !s.on;
      s.at = STATE.time;
    }
    if (s.at > STATE.time) s.at = -1e9;
    const mode = sel(n, 'mod');
    const target =
      mode === 0
        ? keyDown(k)
          ? 1
          : 0
        : mode === 1
          ? s.on
            ? 1
            : 0
          : Math.exp(((s.at - STATE.time) / P(n, 'birak')) * 3);
    if (mode === 2) return Math.min(1, target);
    const y = P(n, 'yum');
    s.v = s.v * y + target * (1 - y);
    return s.v;
  },
};
