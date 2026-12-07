import { build, type Template } from './build';

/** Bükücü örnekleri: gürültü, burma, eğme ve patlatma; gölgeler bozulmuş biçime uyar. */
export const DEFORM_TPL: Template[] = [
  {
    key: 'deform_blob',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 1, boy: 1.4, dhiz: 10, renk: '#d9dde6' }],
          ['bk', 'bukucu', 220, 40, { gur: 0.32, golc: 1.7, ghiz: 0.45 }],
          [
            'r',
            'render',
            440,
            40,
            {
              gol: 5,
              metal: 0.95,
              purus: 0.12,
              mes: 5.2,
              yuk: 16,
              yor: 6,
              arka: '#0e0c13',
              golge: 1,
              gyum: 0.5,
              zemin: 1,
              zrenk: '#2a2632',
            },
          ],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ge', 'bk', 0],
          ['bk', 'r', 0],
          ['r', 'o', 0],
        ],
      ),
  },
  {
    key: 'deform_twist',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 0, boy: 1.5, dhiz: 0, renk: '#ffffff' }],
          ['lf', 'lfo', 0, 240, { hiz: 0.12 }],
          ['bk', 'bukucu', 220, 40, { gur: 0, eksen: 1, burk: 0 }],
          [
            'r',
            'render',
            440,
            40,
            { gol: 6, mal: 1, mes: 5.5, yuk: 20, yor: 10, arka: '#14110d', golge: 1, zemin: 1, zrenk: '#2b241c' },
          ],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ge', 'bk', 0],
          ['bk', 'r', 0],
          ['r', 'o', 0],
          ['lf', 'bk', 'burk', -220, 220],
        ],
      ),
  },
  {
    key: 'deform_explode',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 1, boy: 1.3, dhiz: 20, renk: '#ff7a59', cesit: 0 }],
          ['bk', 'bukucu', 220, 40, { gur: 0, pat: 0, kucul: 0.25 }],
          [
            'r',
            'render',
            440,
            40,
            { gol: 0, mes: 5, yuk: 18, yor: 12, arka: '#0b0a10', kenar: 1, golge: 1, dguc: 0.5, zemin: 1 },
          ],
          ['pr', 'parlama', 660, 40, { esik: 0.5, rad: 12, guc: 0.6 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['ge', 'bk', 0],
          ['bk', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
        {
          len: 6,
          mode: 0,
          tracks: {
            'bk|pat': [
              [0.4, 0, 3],
              [2.2, 1.4, 1],
              [4.2, 0, 4],
            ],
            'bk|kucul': [
              [0.4, 0.1, 1],
              [2.2, 0.6, 1],
              [4.2, 0.1],
            ],
          },
        },
      ),
  },
  {
    key: 'deform_curtain',
    cat: 'd3',
    g: () =>
      build(
        [
          ['gu', 'gurultu', 0, 220, { tip: 1, olc: 3, spd: 0.15, renk: 1 }],
          ['ge', 'geometri', 0, 40, { sek: 5, boy: 2.2, dhiz: 0, renk: '#ffffff' }],
          ['lf', 'lfo', 0, 400, { hiz: 0.1 }],
          ['bk', 'bukucu', 220, 40, { gur: 0.06, golc: 2.5, ghiz: 0.6, eksen: 0, egim: 0 }],
          ['r', 'render', 440, 120, { gol: 4, mes: 4.2, yuk: 8, yor: 0, aci: 20, arka: '#08070c' }],
          ['o', 'cikis', 660, 120, {}],
        ],
        [
          ['ge', 'bk', 0],
          ['bk', 'r', 0],
          ['gu', 'r', 3],
          ['r', 'o', 0],
          ['lf', 'bk', 'egim', -130, 130],
        ],
      ),
  },
];
