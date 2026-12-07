import type { CompSnap } from '../graph/comps';

/**
 * Hazır bileşenler: sık kurulan küçük zincirler, ayarları panelde hazır. Adları ve açıklamaları i18n'de
 * (comp.bi.<anahtar>.name / .desc); eklenince kullanıcının diline göre adlandırılır.
 */
export interface BuiltinComp {
  key: string;
  s: Omit<CompSnap, 'name'>;
}

export const BUILTIN_COMPS: BuiltinComp[] = [
  {
    key: 'vhs',
    s: {
      nodes: [
        {
          k: 'a',
          type: 'analog',
          x: 0,
          y: 0,
          p: { tar: 0.5, egri: 0.35, titre: 0.3, bant: 0.45, kay: 0.4, gren: 0.25, vin: 0.45 },
        },
        { k: 'b', type: 'rgb', x: 220, y: 0, p: { mik: 0.008, gli: 0.12, tar: 0.2 } },
      ],
      wires: [{ a: 'a', b: 'b', i: 0 }],
      pub: [
        { n: 'a', k: 'bant' },
        { n: 'a', k: 'kay' },
        { n: 'b', k: 'mik' },
        { n: 'b', k: 'gli' },
      ],
    },
  },
  {
    key: 'neon',
    s: {
      nodes: [
        { k: 'a', type: 'kenar', x: 0, y: 0, p: { guc: 4, esik: 0.12 } },
        { k: 'b', type: 'parlama', x: 220, y: 0, p: { esik: 0.15, rad: 18, guc: 2.2 } },
      ],
      wires: [{ a: 'a', b: 'b', i: 0 }],
      pub: [
        { n: 'a', k: 'guc' },
        { n: 'b', k: 'rad' },
        { n: 'b', k: 'guc' },
      ],
    },
  },
  {
    key: 'kaleido',
    s: {
      nodes: [
        { k: 'a', type: 'kaleydo', x: 0, y: 0, p: { dil: 8, hiz: 0.15 } },
        { k: 'b', type: 'geribesleme', x: 220, y: 0, p: { son: 0.9, zoom: 1.012, don: 0.6, ton: 2 } },
      ],
      wires: [{ a: 'a', b: 'b', i: 0 }],
      pub: [
        { n: 'a', k: 'dil' },
        { n: 'a', k: 'hiz' },
        { n: 'b', k: 'son' },
      ],
    },
  },
  {
    key: 'beat',
    s: {
      nodes: [
        { k: 'a', type: 'ritim', x: 0, y: 0, p: { bpm: 120 } },
        { k: 'b', type: 'yumusat', x: 220, y: 0, p: { sure: 0.18 } },
      ],
      wires: [{ a: 'a', b: 'b', i: 0 }],
      pub: [
        { n: 'a', k: 'bpm' },
        { n: 'b', k: 'sure' },
      ],
    },
  },
];
