import type { NodeDef, Runtime } from '../../core/types';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { midiInputs, midiLearn, midiLearning, midiStart, midiSupported, midiValue } from '../../core/midi';
import { A, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

const st = (rt: Runtime) => local<{ v: number; learning: boolean }>(rt, () => ({ v: 0, learning: false }));

export async function connect(): Promise<boolean> {
  if (!midiSupported()) {
    ui.toast(t('toast.midi_unsupported'), null, null, 5000);
    return false;
  }
  const ok = await midiStart();
  ui.toast(ok ? t('toast.midi_ready', { n: midiInputs() }) : t('toast.midi_fail'), null, null, 4000);
  return ok;
}

/** MIDI: denetleyicideki düğme / sürgü (CC) ya da nota hızını 0–1 değere çevirir. "Öğren" ile eşleştirme. */
export const midiIn: NodeDef = {
  key: 'midi',
  cat: 'num',
  ab: 'Mi',
  isNew: true,
  ins: [],
  out: 'num',
  ps: [S('tip', 2), N('kanal', 0, 16, 0, 1), N('no', 0, 127, 1, 1), N('yum', 0, 0.95, 0.3), A('ogren'), A('bagla')],
  num(n, rt) {
    const s = st(rt);
    const v = midiValue(sel(n, 'tip'), Math.round(P(n, 'kanal')), Math.round(P(n, 'no')));
    const k = P(n, 'yum');
    s.v = s.v * k + v * (1 - k);
    return s.v;
  },
  act(n, rt, key) {
    const s = st(rt);
    if (key === 'bagla') {
      void connect();
      return;
    }
    if (s.learning) {
      s.learning = false;
      midiLearn(null);
      ui.renderPanel();
      return;
    }
    void connect().then((ok) => {
      if (!ok) return;
      s.learning = true;
      ui.renderPanel();
      midiLearn((m) => {
        s.learning = false;
        n.p.tip = m.kind;
        n.p.kanal = m.ch;
        n.p.no = m.num;
        ui.renderPanel();
        ui.toast(t(m.kind ? 'toast.midi_note' : 'toast.midi_cc', { n: m.num, ch: m.ch }), null, null, 2500);
      });
    });
  },
  actLabel: (_n, rt, key) => (key === 'ogren' && st(rt).learning && midiLearning() ? 'nodes.midi.act_wait' : null),
  dispose(rt) {
    if (st(rt).learning) midiLearn(null);
  },
};
