import { t } from '../core/i18n';
import { build, type Template } from './build';

/** Bileşen örneği: iki kapalı bileşen (kaleydo izi, VHS) ve ritimle oynayan bir sayı bileşeni. */
export const COMP_TPL: Template[] = [
  {
    key: 'comp_demo',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['ds', 'desen', 0, 40, { tip: 2, sik: 7, kal: 0.35, spd: 0.4, c1: '#ff4fd8', c2: '#120626' }],
          ['kl', 'kaleydo', 240, 40, { dil: 8, hiz: 0.15, zoom: 1.2 }],
          ['fb', 'geribesleme', 460, 40, { son: 0.9, zoom: 1.012, don: 0.6, ton: 2 }],
          ['an', 'analog', 700, 40, { tar: 0.4, egri: 0.3, titre: 0.2, bant: 0.35, kay: 0.3, gren: 0.2, vin: 0.45 }],
          ['rg', 'rgb', 920, 40, { mik: 0.008, gli: 0.1 }],
          ['o', 'cikis', 1160, 40, {}],
          ['rt', 'ritim', 240, 330, { bpm: 120 }],
          ['ym', 'yumusat', 460, 330, { sure: 0.18 }],
        ],
        [
          ['ds', 'kl', 0],
          ['kl', 'fb', 0],
          ['fb', 'an', 0],
          ['an', 'rg', 0],
          ['rg', 'o', 0],
          ['rt', 'ym', 0],
          ['ym', 'kl', 'zoom', 1.1, 1.6],
        ],
        undefined,
        [
          [
            t('comp.bi.kaleido.name'),
            ['kl', 'fb'],
            [
              ['kl', 'dil'],
              ['kl', 'hiz'],
              ['fb', 'son'],
            ],
          ],
          [
            t('comp.bi.vhs.name'),
            ['an', 'rg'],
            [
              ['an', 'bant'],
              ['rg', 'mik'],
            ],
          ],
          [
            t('comp.bi.beat.name'),
            ['rt', 'ym'],
            [
              ['rt', 'bpm'],
              ['ym', 'sure'],
            ],
          ],
        ],
      ),
  },
];
