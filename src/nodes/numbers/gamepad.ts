import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE, invalidate } from '../../core/state';
import { N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

/**
 * Oyun kumandası (tarayıcının Gamepad API'si, standart düzen). Çubuklar 0–1'e eşlenir (orta 0.5, yukarı 1),
 * tetikler 0–1, düğmeler basılıyken 1 / aç-kapa / basınca sönen zarf. Tarayıcı kumandayı ancak bir tuşa
 * basılınca tanır. Seçenek sırası: 4 eksen, 2 tetik, 12 düğme.
 */
export const PAD_INPUTS: { axis?: number; btn?: number; inv?: boolean }[] = [
  { axis: 0 },
  { axis: 1, inv: true },
  { axis: 2 },
  { axis: 3, inv: true },
  { btn: 6 },
  { btn: 7 },
  { btn: 0 },
  { btn: 1 },
  { btn: 2 },
  { btn: 3 },
  { btn: 4 },
  { btn: 5 },
  { btn: 12 },
  { btn: 13 },
  { btn: 14 },
  { btn: 15 },
  { btn: 8 },
  { btn: 9 },
];
const DEAD = 0.08;

/** Ham eksen değerini (-1…1) ölü bölge ile 0–1'e çevirir. Saf fonksiyon. */
export function axis01(v: number, inv = false): number {
  const x = Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD);
  return (1 + (inv ? -x : x)) / 2;
}

interface PadState {
  was: boolean;
  on: boolean;
  at: number;
  v: number;
  last: number;
}
const st = (rt: Runtime) => local<PadState>(rt, () => ({ was: false, on: false, at: -1e9, v: 0, last: -1 }));
const isBtn = (p: Params) => (PAD_INPUTS[Number(p.giris)]?.btn ?? -1) >= 0 && Number(p.giris) >= 6;
const env = (p: Params) => isBtn(p) && Number(p.mod) === 2;

export const gamepad: NodeDef = {
  key: 'kumanda',
  cat: 'num',
  ab: 'Ku',
  isNew: true,
  ins: [],
  out: 'num',
  ps: [
    S('giris', PAD_INPUTS.length),
    N('kol', 1, 4, 1, 1),
    S('mod', 3, 0, isBtn),
    N('birak', 0.05, 3, 0.4, 0.01, env),
    N('yum', 0, 0.95, 0.3),
  ],
  hint: 'hint.gamepad',
  num(n, rt) {
    const s = st(rt);
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = pads[Math.round(P(n, 'kol')) - 1] ?? null;
    const inp = PAD_INPUTS[sel(n, 'giris')] ?? { axis: 0 };
    let target = 0;
    if (pad) {
      if (inp.axis !== undefined) target = axis01(pad.axes[inp.axis] ?? 0, inp.inv);
      else {
        const b = pad.buttons[inp.btn ?? 0];
        const val = b ? Math.max(b.value, b.pressed ? 1 : 0) : 0;
        const down = val > 0.5;
        if (down && !s.was) {
          s.on = !s.on;
          s.at = STATE.time;
        }
        s.was = down;
        if (s.at > STATE.time) s.at = -1e9;
        const mode = sel(n, 'giris') < 6 ? 0 : sel(n, 'mod');
        target = mode === 0 ? val : mode === 1 ? (s.on ? 1 : 0) : Math.exp(((s.at - STATE.time) / P(n, 'birak')) * 3);
        if (mode === 2) return Math.min(1, target);
      }
    } else if (inp.axis !== undefined) target = 0.5;
    const y = P(n, 'yum');
    s.v = s.v * y + target * (1 - y);
    // duraklatılmışken de kumanda hareketi görüntüyü güncellesin
    if (Math.abs(s.v - s.last) > 1e-4) invalidate();
    s.last = s.v;
    return s.v;
  },
};

/** Kumanda bağlanınca durumu izlenir; değişince (duraklatılmışken de) yeniden çizim istenir. */
let polling = 0;
function poll(): void {
  const pads = navigator.getGamepads();
  let any = false;
  let stamp = 0;
  for (const p of pads)
    if (p) {
      any = true;
      stamp += p.timestamp;
    }
  if (stamp !== lastStamp) invalidate();
  lastStamp = stamp;
  polling = any ? requestAnimationFrame(poll) : 0;
}
let lastStamp = 0;
if (typeof window !== 'undefined' && typeof navigator.getGamepads === 'function')
  addEventListener('gamepadconnected', () => {
    if (!polling) polling = requestAnimationFrame(poll);
  });
