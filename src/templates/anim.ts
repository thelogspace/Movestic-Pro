import { build, type Template } from './build';

/**
 * Zaman çizelgesi örnekleri: ayarlar anahtar karelerle zamana bağlı. Zaman çizelgesini açınca izler görünür;
 * anahtarlar sürüklenir, yumuşatması değiştirilir. Yumuşatma: 0 doğrusal, 1 yumuşak, 2 hızlanarak,
 * 3 yavaşlayarak, 4 basamak.
 */
export const ANIM_TPL: Template[] = [
  {
    key: 'anim_title',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['y', 'yazi', 0, 40, { yazi: 'ilmek', font: 3, boy: 0.24, zaman: 2, renk: '#fff4e6' }],
          ['pr', 'parlama', 220, 40, { esik: 0.35, rad: 16, guc: 0.6 }],
          ['o', 'cikis', 440, 40, { bg: '#0d0b12' }],
        ],
        [
          ['y', 'pr', 0],
          ['pr', 'o', 0],
        ],
        {
          len: 8,
          tracks: {
            'y|ilerleme': [
              [0.3, 0, 3],
              [1.8, 1, 4],
              [5.6, 1, 2],
              [7, 0, 4],
            ],
            'y|boy': [
              [0, 0.22, 0],
              [8, 0.3],
            ],
            'pr|guc': [
              [1.2, 0.4, 1],
              [2.2, 2.4, 3],
              [4, 0.8],
            ],
          },
        },
      ),
  },
  {
    key: 'anim_camera',
    cat: 'd3',
    g: () =>
      build(
        [
          ['g', 'geometri', 0, 40, { sek: 2, dhiz: 0, ry: 0, renk: '#ffb38a', boy: 1.4 }],
          ['r', 'render', 220, 40, { gol: 5, yor: 0, aci: -60, yuk: 12, mes: 6, arka: '#0f0d14' }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'o', 0],
        ],
        {
          len: 10,
          tracks: {
            'r|aci': [
              [0, -60],
              [5, 60],
              [10, -60],
            ],
            'r|yuk': [
              [0, 10],
              [2.5, 45],
              [5, 10],
              [7.5, -20],
              [10, 10],
            ],
            'r|mes': [
              [0, 6.5],
              [5, 3.4],
              [10, 6.5],
            ],
          },
        },
      ),
  },
  {
    key: 'anim_mapping_show',
    cat: 'mapping',
    g: () =>
      build(
        [
          ['g', 'geometri', 0, 40, { sek: 0, dhiz: 0, ry: 0, renk: '#ffffff', boy: 1.5 }],
          [
            'r',
            'render',
            220,
            40,
            {
              kam: 1,
              aci: 32,
              yuk: 24,
              mes: 4.6,
              arka: '#000000',
              ort: 0.08,
              kenar: 0,
              mfx: 2,
              mrenk: '#57d7ff',
              meksen: 1,
              mkar: 1,
            },
          ],
          ['pr', 'parlama', 440, 40, { esik: 0.3, rad: 12, guc: 1.2 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['g', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
        ],
        {
          len: 8,
          tracks: {
            'r|mdol': [
              [0, 0, 3],
              [2.5, 1, 4],
              [4, 1, 2],
              [6.5, 0, 4],
            ],
            'r|mkal': [
              [0, 0.05],
              [4, 0.3],
              [8, 0.05],
            ],
            'pr|guc': [
              [2.3, 1, 3],
              [2.6, 3],
              [3.4, 1.2],
            ],
          },
        },
      ),
  },
  {
    key: 'anim_noise_pulse',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['gu', 'gurultu', 0, 40, { tip: 1, olc: 2, spd: 0.2, renk: 1 }],
          ['pr', 'parlama', 220, 40, { esik: 0.5, rad: 18, guc: 1 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['gu', 'pr', 0],
          ['pr', 'o', 0],
        ],
        {
          len: 6,
          mode: 2,
          tracks: {
            'gu|olc': [
              [0, 2],
              [6, 9],
            ],
            'gu|spd': [
              [0, 0.1, 2],
              [6, 1.2],
            ],
            'pr|guc': [
              [0, 0.6],
              [3, 2.2],
              [6, 0.6],
            ],
          },
        },
      ),
  },
];
