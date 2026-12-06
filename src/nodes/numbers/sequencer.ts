import type { NodeDef, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { Grp, I, N } from '../../graph/params';
import { P, inNum } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

export const SEQ_STEPS = 8;
const DEF = [1, 0.15, 0.6, 0.15, 0.85, 0.3, 0.5, 0.05];

/** Kaçıncı adımda olunduğu (giriş yoksa zamana göre). Saf fonksiyon. */
export const stepAt = (time: number, rate: number, count: number): number =>
  ((Math.floor(Math.max(time, 0) * rate) % count) + count) % count;

interface SeqState {
  i: number;
  prev: number;
  v: number;
}
const st = (rt: Runtime) => local<SeqState>(rt, () => ({ i: 0, prev: 0, v: 0 }));

/**
 * Adımlayıcı: 8 adımlı değer dizisi. Girişe bir saat (Ritim, Tetik) bağlanırsa her vuruşta bir adım ilerler;
 * bağlı değilse saniyede "Hız" kadar adım. Kaydırma ile adımlar arasında yumuşak geçiş.
 */
export const sequencer: NodeDef = {
  key: 'adimla',
  cat: 'num',
  ab: 'Ad',
  isNew: true,
  ins: [I('num')],
  out: 'num',
  ps: [
    N('adet', 2, SEQ_STEPS, SEQ_STEPS, 1),
    N('hiz', 0.1, 16, 2, 0.1),
    N('kay', 0, 0.98, 0.3),
    Grp('adimlar'),
    ...DEF.map((v, i) => N('s' + (i + 1), 0, 1, v)),
  ],
  num(n, rt) {
    const s = st(rt);
    const count = Math.round(P(n, 'adet'));
    const clock = inNum(n, 0);
    if (clock === null) s.i = stepAt(STATE.time, P(n, 'hiz'), count);
    else {
      if (s.prev < 0.45 && clock >= 0.5) s.i = (s.i + 1) % count;
      s.prev = clock;
    }
    const target = P(n, 's' + ((s.i % count) + 1));
    const k = P(n, 'kay');
    s.v = s.v * k + target * (1 - k);
    return s.v;
  },
};
