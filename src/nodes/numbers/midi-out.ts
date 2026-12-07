import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import {
  CLOCK_START,
  CLOCK_STOP,
  CLOCK_TICK,
  ccMsg,
  midiOutputs,
  midiReady,
  midiSend,
  noteOff,
  noteOn,
} from '../../core/midi';
import { A, B, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { connect } from './midi-in';

/** Saat vuruşlarını en az bu kadar ms ileriye planlar; kareler seyrekse iki kare aralığı kadar (en çok MAX_AHEAD). */
const LOOKAHEAD = 120;
const MAX_AHEAD = 500;

interface OutState {
  /** son gönderilen CC değeri (0..127), -1 hiç */
  cc: number;
  /** çalan nota: kanal, numara (yoksa null) */
  note: [number, number] | null;
  /** saat: akıyor mu, sonraki vuruşun zamanı (ms) */
  run: boolean;
  next: number;
  port: number;
  /** son hesaplama zamanı (ms): planlama penceresi kare aralığına göre */
  last: number;
}
const st = (rt: Runtime) => local<OutState>(rt, () => ({ cc: -1, note: null, run: false, next: 0, port: 0, last: 0 }));
const noteMode = (p: Params) => Number(p.tip) === 1;
const clockOn = (p: Params) => !!Number(p.saat);

/**
 * Bir sonraki saat vuruşu zamanlarını verir: [şimdi, şimdi + ileri] aralığına düşenler. Geride kaldıysa
 * şimdiden başlar. Saf fonksiyon (test edilir).
 */
export function clockTicks(next: number, now: number, bpm: number, ahead = LOOKAHEAD): { at: number[]; next: number } {
  const step = 60000 / (Math.min(Math.max(bpm, 20), 300) * 24);
  let n = next < now - step ? now : next;
  const at: number[] = [];
  while (n < now + ahead && at.length < 96) {
    at.push(n);
    n += step;
  }
  return { at, next: n };
}

function stopAll(s: OutState): void {
  if (s.note) midiSend(s.port, noteOff(s.note[0], s.note[1]));
  if (s.run) midiSend(s.port, [CLOCK_STOP]);
  s.note = null;
  s.run = false;
}

/**
 * MIDI Çıkış: bir sayıyı (LFO, ses, takip, zaman çizelgesi…) başka bir programa ya da aygıta gönderir:
 * CC olarak ya da eşiği geçince nota olarak. İstenirse MIDI saati (24 vuruş / dörtlük) gönderir; oynat /
 * duraklat başla / dur mesajı olur.
 */
export const midiOut: NodeDef = {
  key: 'midiout',
  cat: 'num',
  ab: 'Mo',
  isNew: true,
  pull: true,
  ins: [],
  out: 'num',
  ps: [
    N('deger', 0, 1, 0, 0.001),
    S('tip', 2),
    N('kanal', 1, 16, 1, 1),
    N('no', 0, 127, 1, 1),
    N('esik', 0.01, 0.99, 0.5, 0.01, noteMode),
    N('hiz', 1, 127, 100, 1, noteMode),
    N('port', 0, 16, 0, 1),
    B('saat'),
    N('sbpm', 40, 240, 120, 0.1, clockOn),
    A('bagla'),
  ],
  num(n, rt) {
    const s = st(rt);
    const v = Math.min(Math.max(P(n, 'deger'), 0), 1);
    if (!midiReady() || STATE.exporting) return v;
    const port = Math.round(P(n, 'port'));
    if (port !== s.port) {
      stopAll(s);
      s.port = port;
    }
    const ch = Math.round(P(n, 'kanal'));
    const no = Math.round(P(n, 'no'));
    if (sel(n, 'tip') === 1) {
      // nota: eşiği yukarı geçince çal, aşağı inince sustur
      const on = v >= P(n, 'esik');
      if (s.note && (!on || s.note[0] !== ch || s.note[1] !== no)) {
        midiSend(port, noteOff(s.note[0], s.note[1]));
        s.note = null;
      }
      if (on && !s.note) {
        midiSend(port, noteOn(ch, no, P(n, 'hiz')));
        s.note = [ch, no];
      }
      s.cc = -1;
    } else {
      if (s.note) {
        midiSend(port, noteOff(s.note[0], s.note[1]));
        s.note = null;
      }
      const q = Math.round(v * 127);
      if (q !== s.cc) {
        midiSend(port, ccMsg(ch, no, v));
        s.cc = q;
      }
    }
    // saat: oynarken akar
    const clock = !!sel(n, 'saat') && STATE.playing;
    const now = performance.now();
    if (clock) {
      if (!s.run) {
        midiSend(port, [CLOCK_START], now);
        s.run = true;
        s.next = now;
      }
      const ahead = Math.min(Math.max(LOOKAHEAD, (now - (s.last || now)) * 2), MAX_AHEAD);
      const c = clockTicks(s.next, now, P(n, 'sbpm'), ahead);
      for (const at of c.at) midiSend(port, [CLOCK_TICK], at);
      s.next = c.next;
    } else if (s.run) {
      midiSend(port, [CLOCK_STOP]);
      s.run = false;
    }
    s.last = now;
    return v;
  },
  act() {
    void connect().then((ok) => {
      if (!ok) return;
      const outs = midiOutputs();
      ui.toast(
        outs.length
          ? t('toast.midi_out', { n: outs.length, list: outs.slice(0, 3).join(', ') })
          : t('toast.midi_no_out'),
        null,
        null,
        5000,
      );
    });
  },
  dispose(rt) {
    stopAll(st(rt));
  },
};
