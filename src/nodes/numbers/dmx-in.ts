import type { NodeDef, Params, Runtime } from '../../core/types';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import { bridgeHelp } from '../../live/bridge-ui';
import { bridgeEnsure, bridgeListen, bridgeOk, bridgeSubscribe, bridgeVersion } from '../../live/bridge';
import { ARTNET_PORT_IN, SACN_PORT, channelValue, parseArtDmx, parseSacn, sacnGroup } from '../../live/dmx-in';
import { A, B, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

const isArt = (p: Params) => Number(p.proto) !== 1;
const isSacn = (p: Params) => Number(p.proto) === 1;

/**
 * Gelen DMX evrenleri (bütün DMX Al modülleri paylaşır): "art:3" / "sacn:1" → son veri. sACN'de aynı evreni
 * birden çok kaynak yollarsa yüksek öncelikli kazanır; o kaynak 2,5 sn susarsa düşük öncelikli devralır.
 */
const FRAMES = new Map<string, { data: Uint8Array; at: number; prio: number }>();
let subscribed = false;

function receive(): void {
  if (subscribed) return;
  subscribed = true;
  bridgeSubscribe((port, data) => {
    const f = port === SACN_PORT ? parseSacn(data) : port === ARTNET_PORT_IN ? parseArtDmx(data) : null;
    if (!f) return;
    const key = `${port === SACN_PORT ? 'sacn' : 'art'}:${f.universe}`;
    const now = performance.now();
    const old = FRAMES.get(key);
    if (old && f.priority < old.prio && now - old.at < 2500) return;
    FRAMES.set(key, { data: f.data, at: now, prio: f.priority });
  });
}

const frameKey = (p: Params) =>
  isSacn(p) ? `sacn:${Math.round(Number(p.evrens) || 1)}` : `art:${Math.round(Number(p.evren) || 0)}`;

/** Bu modülün evreninden son 2 sn içinde veri geldi mi. */
const live = (p: Params): boolean => {
  const f = FRAMES.get(frameKey(p));
  return !!f && performance.now() - f.at < 2000;
};

interface St {
  v: number;
  warned: boolean;
}
const st = (rt: Runtime) => local<St>(rt, () => ({ v: 0, warned: false }));

/**
 * DMX Al: ışık masasından (grandMA, ETC, Chamsys, QLC+, Avolites, Hog… ya da bir DMX→ağ düğümü) Art-Net ya
 * da sACN ile gelen bir kanalı 0–1 sayıya çevirir; çıkış herhangi bir ayara bağlanır. İnce (16 bit) kipte
 * kanal ve bir sonraki kanal birlikte okunur. UDP'yi aynı bilgisayardaki ilmek köprüsü dinler.
 */
export const dmxInNode: NodeDef = {
  key: 'dmxal',
  hint: 'hint.bridge',
  cat: 'num',
  ab: 'Dx',
  isNew: true,
  pull: true,
  ins: [],
  out: 'num',
  ps: [
    S('proto', 2),
    N('evren', 0, 32767, 0, 1, isArt),
    N('evrens', 1, 63999, 1, 1, isSacn),
    N('kanal', 1, 512, 1, 1),
    B('ince', 0),
    N('yum', 0, 0.95, 0, 0.01),
    A('kopru'),
  ],
  num(n, rt) {
    const s = st(rt);
    bridgeEnsure();
    receive();
    if (sel(n, 'proto') === 1) {
      const u = Math.round(P(n, 'evrens'));
      bridgeListen(SACN_PORT, sacnGroup(u));
      // eski köprü çoklu yayın grubuna katılamaz: bir kez uyar
      const v = bridgeVersion();
      if (v && v < 3 && !s.warned) {
        s.warned = true;
        ui.toast(t('toast.bridge_old'), null, null, 9000);
      }
    } else bridgeListen(ARTNET_PORT_IN);
    const f = FRAMES.get(frameKey(n.p));
    if (f) {
      const v = channelValue(f.data, P(n, 'kanal'), Number(n.p.ince) === 1);
      const k = P(n, 'yum');
      s.v = s.v * k + v * (1 - k);
    }
    return s.v;
  },
  act(_n, _rt, key) {
    if (key === 'kopru') bridgeHelp();
  },
  actLabel(n, _rt, key) {
    if (key !== 'kopru' || !bridgeOk()) return null;
    return live(n.p) ? 'nodes.dmxal.act_live' : 'nodes.dmxal.act_wait';
  },
};
