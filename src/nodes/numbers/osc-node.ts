import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { bridgeHelp } from '../../live/bridge-ui';
import { bridgeEnsure, bridgeListen, bridgeOk, bridgeSend, bridgeSubscribe, parseHost } from '../../live/bridge';
import { decodeOsc, encodeOsc, oscMatch } from '../../live/osc';
import { A, B, N, S, XL } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';
import { mapRange } from './serial-node';

const recvMode = (p: Params) => Number(p.yon) !== 1;
const sendMode = (p: Params) => Number(p.yon) === 1;

interface St {
  v: number;
  raw: number;
  sent: number;
  last: number;
  port: number;
  addr: string;
  argi: number;
  learning: boolean;
  learnNode: (a: string) => void;
  unsub: (() => void) | null;
}
const st = (rt: Runtime) =>
  local<St>(rt, () => ({
    v: 0,
    raw: NaN,
    sent: NaN,
    last: 0,
    port: 0,
    addr: '',
    argi: 1,
    learning: false,
    learnNode: () => {},
    unsub: null,
  }));

/** Gönderilecek sayı: 0–1 değer alt–üst aralığına yayılır. Saf fonksiyon. */
export const spread = (v: number, lo: number, hi: number): number => lo + Math.min(Math.max(v, 0), 1) * (hi - lo);

/**
 * OSC: ağdaki programlarla (Resolume, QLab, TouchOSC, ışık masaları, Max, Pure Data…) sayı alıp verir.
 * Al: belirtilen kapıya gelen, adresi eşleşen mesajın sayısını 0–1 değere çevirir. Gönder: bağlı değeri
 * alt–üst aralığına yayıp adrese yollar (değiştikçe, en az saniyede bir). Tarayıcı UDP gönderemediği için
 * aynı bilgisayarda çalışan küçük köprü (ilmek-kopru.mjs) aracılık eder.
 */
export const oscNode: NodeDef = {
  key: 'osc',
  hint: 'hint.bridge',
  cat: 'num',
  ab: 'Os',
  isNew: true,
  pull: true,
  ins: [],
  out: 'num',
  ps: [
    S('yon', 2),
    XL('adres', '/ilmek/1'),
    N('kapi', 1024, 65535, 8000, 1, recvMode),
    N('arg', 1, 16, 1, 1, recvMode),
    XL('hedef', '127.0.0.1:9000', sendMode),
    N('deger', 0, 1, 0, 0.001, sendMode),
    N('alt', -1000, 1000, 0, 0.01),
    N('ust', -1000, 1000, 1, 0.01),
    B('tam', 0, sendMode),
    N('yum', 0, 0.95, 0, 0.01, recvMode),
    A('ogren', recvMode),
    A('kopru'),
  ],
  num(n, rt) {
    const s = st(rt);
    bridgeEnsure();
    const addr = String(n.p.adres ?? '').trim() || '/';
    if (sel(n, 'yon') === 1) {
      const v = Math.min(Math.max(P(n, 'deger'), 0), 1);
      const tam = Number(n.p.tam) === 1;
      let out = spread(v, P(n, 'alt'), P(n, 'ust'));
      if (tam) out = Math.round(out);
      const now = performance.now();
      const h = parseHost(String(n.p.hedef ?? ''), 9000);
      if (h && bridgeOk() && !STATE.exporting && (Math.abs(out - s.sent) > 1e-6 || now - s.last > 1000)) {
        bridgeSend(h.host, h.port, encodeOsc(addr, [out], tam));
        s.sent = out;
        s.last = now;
      }
      return v;
    }
    s.addr = addr;
    s.argi = Math.round(P(n, 'arg'));
    s.port = Math.round(P(n, 'kapi'));
    bridgeListen(s.port);
    if (!s.unsub) {
      s.unsub = bridgeSubscribe((port, data) => {
        if (port !== s.port) return;
        for (const m of decodeOsc(data)) {
          if (s.learning) {
            s.learning = false;
            s.learnNode(m.addr);
          }
          if (!oscMatch(s.addr, m.addr)) continue;
          const a = m.args[s.argi - 1];
          if (typeof a === 'number') s.raw = a;
        }
      });
    }
    if (Number.isFinite(s.raw)) {
      const v = mapRange(s.raw, P(n, 'alt'), P(n, 'ust'));
      const k = P(n, 'yum');
      s.v = s.v * k + v * (1 - k);
    }
    return s.v;
  },
  onParam(_n, rt, key) {
    if (key === 'yon' || key === 'adres' || key === 'hedef') {
      const s = st(rt);
      s.sent = NaN;
      s.raw = NaN;
    }
  },
  act(n, rt, key) {
    if (key === 'kopru') {
      bridgeHelp();
      return;
    }
    const s = st(rt);
    if (s.learning) {
      s.learning = false;
      ui.renderPanel();
      return;
    }
    if (!bridgeOk()) {
      bridgeHelp();
      return;
    }
    s.learning = true;
    s.learnNode = (a) => {
      n.p.adres = a;
      s.raw = NaN;
      ui.renderPanel();
      ui.toast(t('toast.osc_learned', { a }), null, null, 3000);
    };
    ui.renderPanel();
  },
  actLabel(_n, rt, key) {
    if (key === 'ogren' && st(rt).learning) return 'nodes.osc.act_wait';
    if (key === 'kopru' && bridgeOk()) return 'nodes.osc.act_ok';
    return null;
  },
  dispose(rt) {
    st(rt).unsub?.();
  },
};
