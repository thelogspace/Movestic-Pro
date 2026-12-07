import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { A, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { midiClock } from '../../core/midi';
import { connect } from './midi-in';

export const BEAT_MULT = [0.25, 0.5, 1, 2, 4] as const;

/** Ritim çıktısı. beats: geçen vuruş sayısı (kesirli). Saf fonksiyon. */
export function beatValue(mode: number, beats: number, perBar: number, decay: number): number {
  const ph = beats - Math.floor(beats);
  switch (mode) {
    case 0:
      return Math.exp((-ph / Math.max(decay, 0.01)) * 3);
    case 1:
      return ph;
    case 2: {
      const b = beats / perBar;
      return b - Math.floor(b);
    }
    case 3:
      return perBar > 1 ? (Math.floor(beats) % perBar) / (perBar - 1) : 0;
    default:
      return ph < 0.5 ? 1 : 0;
  }
}

/** Vuruş zamanlarından (sn) tempo: son aralıkların ortalaması. 2 sn'den uzun boşluk dizini sıfırlar. Saf fonksiyon. */
export function tapTempo(times: number[]): number | null {
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const g = (times[i] ?? 0) - (times[i - 1] ?? 0);
    if (g > 0.2 && g < 2) gaps.push(g);
    else gaps.length = 0;
  }
  if (!gaps.length) return null;
  const avg = gaps.slice(-4).reduce((a, b) => a + b, 0) / Math.min(gaps.length, 4);
  return Math.round((60 / avg) * 10) / 10;
}

interface BeatState {
  taps: number[];
  /** faz kaydırma (vuruşa eşitleme) */
  off: number;
}
const st = (rt: Runtime) => local<BeatState>(rt, () => ({ taps: [], off: 0 }));
const envMode = (p: Params) => Number(p.mod) === 0;
const internal = (p: Params) => Number(p.senk) !== 1;

/** Ritim: BPM saati. Vuruş zarfı, vuruş / ölçü fazı, sayaç ya da kare dalga; "Vuruşa dokun" ile tempo. */
export const beat: NodeDef = {
  key: 'ritim',
  cat: 'num',
  ab: 'Rt',
  isNew: true,
  ins: [],
  out: 'num',
  ps: [
    S('senk', 2),
    N('bpm', 40, 240, 120, 0.1, internal),
    S('mod', 5),
    S('carpan', BEAT_MULT.length, 2),
    N('olcu', 2, 8, 4, 1),
    N('son', 0.05, 1, 0.35, 0.01, envMode),
    A('tap', internal),
  ],
  num(n, rt) {
    const s = st(rt);
    if (sel(n, 'senk') === 1) {
      // dış saat (DAW, davul makinesi): vuruşlar gelen MIDI saatinden
      const c = midiClock();
      const beats = c.beats * (BEAT_MULT[sel(n, 'carpan')] ?? 1);
      return beatValue(sel(n, 'mod'), Math.max(beats, 0), Math.round(P(n, 'olcu')), P(n, 'son'));
    }
    if (s.off > STATE.time) s.off = 0; // zaman başa sarıldı
    const beats = ((STATE.time - s.off) * P(n, 'bpm') * (BEAT_MULT[sel(n, 'carpan')] ?? 1)) / 60;
    return beatValue(sel(n, 'mod'), Math.max(beats, 0), Math.round(P(n, 'olcu')), P(n, 'son'));
  },
  onParam(n, _rt, key) {
    if (key === 'senk' && Number(n.p.senk) === 1) void connect();
  },
  act(n, rt) {
    const s = st(rt);
    const now = performance.now() / 1000;
    s.taps.push(now);
    if (s.taps.length > 8) s.taps.shift();
    const bpm = tapTempo(s.taps);
    s.off = STATE.time; // bu dokunuş vuruşun başı
    if (bpm) {
      n.p.bpm = Math.min(240, Math.max(40, bpm));
      ui.renderPanel();
      ui.toast(t('toast.bpm', { n: n.p.bpm }), null, null, 1200);
    }
  },
};
