import type { NodeDef, Params, Runtime } from '../../core/types';
import { S as STATE } from '../../core/state';
import { ui } from '../../core/bus';
import { t } from '../../core/i18n';
import {
  BAUDS,
  serialAuto,
  serialClose,
  serialConnect,
  serialInfo,
  serialOpen,
  serialSupported,
  serialValue,
  serialWrite,
} from '../../core/serial';
import { A, N, S } from '../../graph/params';
import { P, sel } from '../../graph/evaluate';
import { local } from '../../graph/local-state';

const readMode = (p: Params) => Number(p.yon) !== 1;
const sendMode = (p: Params) => Number(p.yon) === 1;
const st = (rt: Runtime) => local<{ v: number; sent: number }>(rt, () => ({ v: 0, sent: NaN }));
const baudOf = (p: Params) => BAUDS[Number(p.baud)] ?? 115200;

/** Okunan sayıyı alt–üst aralığından 0–1'e çevirir (aralık ters de olabilir). Saf fonksiyon. */
export function mapRange(x: number, lo: number, hi: number): number {
  if (!Number.isFinite(x) || hi === lo) return 0;
  return Math.min(Math.max((x - lo) / (hi - lo), 0), 1);
}

/**
 * Seri: Arduino gibi bir karttan gelen sayıyı 0–1 değere çevirir (sütun seçilir, alt–üst aralığı), ya da bir
 * sayıyı karta gönderir (ör. LED parlaklığı, motor). Kapı bütün Seri modüllerince paylaşılır.
 */
export const serialNode: NodeDef = {
  key: 'seri',
  cat: 'num',
  ab: 'Sr',
  isNew: true,
  pull: true,
  ins: [],
  out: 'num',
  ps: [
    S('yon', 2),
    S('baud', BAUDS.length, 4),
    N('sutun', 1, 16, 1, 1, readMode),
    N('alt', -100000, 100000, 0, 1, readMode),
    N('ust', -100000, 100000, 1023, 1, readMode),
    N('yum', 0, 0.95, 0.2, 0.01, readMode),
    N('deger', 0, 1, 0, 0.001, sendMode),
    N('olcek', 1, 10000, 255, 1, sendMode),
    A('bagla'),
    A('kes'),
  ],
  num(n, rt) {
    const s = st(rt);
    serialAuto(baudOf(n.p));
    if (sel(n, 'yon') === 1) {
      const v = Math.min(Math.max(P(n, 'deger'), 0), 1);
      const q = Math.round(v * P(n, 'olcek'));
      if (serialOpen() && !STATE.exporting && q !== s.sent) {
        serialWrite(q + '\n');
        s.sent = q;
      }
      return v;
    }
    const raw = serialValue(Math.round(P(n, 'sutun')));
    if (Number.isFinite(raw)) {
      const v = mapRange(raw, P(n, 'alt'), P(n, 'ust'));
      const k = P(n, 'yum');
      s.v = s.v * k + v * (1 - k);
    }
    return s.v;
  },
  onParam(n, rt, key) {
    if (key === 'baud' && serialOpen()) void serialConnect(baudOf(n.p), false);
    if (key === 'yon') st(rt).sent = NaN;
  },
  act(n, _rt, key) {
    if (key === 'kes') {
      void serialClose().then(() => ui.toast(t('toast.serial_closed'), null, null, 2500));
      return;
    }
    if (!serialSupported()) {
      ui.toast(t('toast.serial_unsupported'), null, null, 6000);
      return;
    }
    void serialConnect(baudOf(n.p), true).then((ok) => {
      if (!ok) {
        ui.toast(t('toast.serial_fail'), null, null, 5000);
        return;
      }
      ui.toast(t('toast.serial_ready', { b: baudOf(n.p) }), null, null, 3500);
      // birkaç saniye sonra ne geldiğini göster: hız yanlışsa anlaşılır
      setTimeout(() => {
        const i = serialInfo();
        if (!serialOpen()) return;
        ui.toast(
          i.lines ? t('toast.serial_data', { n: i.lines, l: i.last }) : t('toast.serial_nodata'),
          null,
          null,
          5000,
        );
      }, 2500);
    });
  },
};
