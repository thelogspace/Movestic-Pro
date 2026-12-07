import type { NodeDef } from '../../core/types';
import { RT } from '../../core/state';
import { I, N, S } from '../../graph/params';
import { inSource, sel, P } from '../../graph/evaluate';
import { trackOut } from './tracker';

/**
 * Takip Verisi: bağlı Takip modülünün sonucunu 0–1 sayıya çevirir (sol alt 0,0). Herhangi bir ayara bağlanır:
 * ör. el X → parçacık yayıcı X, kişi boyutu → yakınlaştırma, hareket miktarı → parlama.
 * Nesne kaybolursa konum son değerinde kalır; "Var mı" 0 olur.
 */
export const TRACK_VALUES = [
  'x',
  'y',
  'boyut',
  'var',
  'gen',
  'yuk',
  'ustx',
  'usty',
  'solx',
  'soly',
  'sagx',
  'sagy',
  'toplam',
] as const;

const POSITIONAL = new Set<string>(['x', 'y', 'ustx', 'usty', 'solx', 'soly', 'sagx', 'sagy']);

export const trackValue: NodeDef = {
  key: 'takipv',
  cat: 'trk',
  ab: 'Tv',
  isNew: true,
  pull: true,
  ins: [I('img')],
  out: 'num',
  ps: [S('veri', TRACK_VALUES.length), N('nesne', 1, 4, 1, 1), N('carp', 0.2, 4, 1, 0.01)],
  num(n, rt) {
    const src = inSource(n, 0);
    const tr = src ? trackOut(RT.get(src)) : null;
    const k = TRACK_VALUES[sel(n, 'veri')] ?? 'x';
    // henüz hiçbir şey bulunmadıysa konumlar ortada (0.5) başlar: bağlı şey köşeye kaçmasın
    const idle = POSITIONAL.has(k) ? 0.5 : 0;
    if (!tr) return idle;
    const b = tr.blobs[Math.round(P(n, 'nesne')) - 1];
    const g = P(n, 'carp');
    if (k === 'toplam') return Math.min(1, tr.fill * g);
    if (k === 'var') return b ? 1 : 0;
    if (!b) return rt.s.seen ? rt.val : idle; // kayıpken son değer
    rt.s.seen = true;
    const v: Record<(typeof TRACK_VALUES)[number], number> = {
      x: b.x,
      y: b.y,
      boyut: Math.min(1, Math.sqrt(b.area) * g),
      var: 1,
      gen: Math.min(1, (b.x1 - b.x0) * g),
      yuk: Math.min(1, (b.y1 - b.y0) * g),
      ustx: b.top[0],
      usty: b.top[1],
      solx: b.left[0],
      soly: b.left[1],
      sagx: b.right[0],
      sagy: b.right[1],
      toplam: tr.fill,
    };
    return v[k];
  },
};
