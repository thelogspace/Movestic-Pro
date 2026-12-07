import { build, type Template } from './build';

/**
 * Render ışıkları ve gölgeleri: ana ışık + dolgu + nokta ışık, yumuşak gölge, zemin ve yalnız-gölge
 * (gölge yakalayıcı) kipiyle kurulan örnekler.
 */
export const LIGHT_TPL: Template[] = [
  {
    key: 'light_studio',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 1, kopya: 6, diz: 1, yay: 3.2, boy: 0.8, cesit: 0.7, dhiz: 0 }],
          ['md', 'geometri', 0, 260, { sek: 2, boy: 1.1, rx: 70, dhiz: 25, renk: '#e8e2d8' }],
          [
            'r',
            'render',
            220,
            120,
            {
              gol: 5,
              metal: 0.25,
              purus: 0.35,
              mes: 7.5,
              yor: 8,
              yuk: 24,
              arka: '#16131c',
              isik: 40,
              iyuk: 52,
              iguc: 1.25,
              ort: 0.16,
              kenar: 0.35,
              dguc: 0.35,
              golge: 1,
              gyum: 0.4,
              gkoyu: 0.85,
              zemin: 1,
              zrenk: '#3a3440',
            },
          ],
          ['o', 'cikis', 440, 120, {}],
        ],
        [
          ['ge', 'r', 0],
          ['md', 'r', 1],
          ['r', 'o', 0],
        ],
      ),
  },
  {
    key: 'light_point_orbit',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 0, kopya: 25, diz: 4, yay: 4, boy: 0.45, dhiz: 0, renk: '#c9c4d6' }],
          ['lx', 'lfo', 0, 260, { hiz: 0.15 }],
          ['lz', 'lfo', 0, 400, { hiz: 0.15, faz: 0.25 }],
          [
            'r',
            'render',
            220,
            120,
            {
              mes: 8,
              yuk: 34,
              arka: '#07060b',
              iguc: 0.25,
              ort: 0.05,
              kenar: 0.2,
              nguc: 3.5,
              nrenk: '#ff9a4d',
              ny: 0.7,
              nmen: 3.5,
              golge: 1,
              zemin: 1,
              zrenk: '#1c1922',
            },
          ],
          ['pr', 'parlama', 440, 120, { esik: 0.55, rad: 14, guc: 0.7 }],
          ['o', 'cikis', 660, 120, {}],
        ],
        [
          ['ge', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
          ['lx', 'r', 'nx', -2.4, 2.4],
          ['lz', 'r', 'nz', -2.4, 2.4],
        ],
      ),
  },
  {
    key: 'light_shadow_catcher',
    cat: 'd3',
    g: () =>
      build(
        [
          ['gr', 'gradyan', 0, 40, { tip: 1, c1: '#ffd9a8', c2: '#3c6e8f', ang: 90 }],
          ['ge', 'geometri', 0, 220, { sek: 2, kopya: 3, diz: 1, yay: 2.4, boy: 0.75, cesit: 0.4, dhiz: 40 }],
          [
            'r',
            'render',
            220,
            220,
            {
              gol: 5,
              mes: 6.5,
              yuk: 22,
              seffaf: 1,
              isik: -30,
              iyuk: 48,
              golge: 1,
              gyum: 0.55,
              gkoyu: 0.7,
              zemin: 2,
            },
          ],
          ['kr', 'karistir', 440, 120, { mod: 5, mik: 1 }],
          ['o', 'cikis', 660, 120, {}],
        ],
        [
          ['ge', 'r', 0],
          ['gr', 'kr', 0],
          ['r', 'kr', 1],
          ['kr', 'o', 0],
        ],
      ),
  },
  {
    key: 'light_sunset',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 0, kopya: 36, diz: 4, yay: 5, boy: 0.55, cesit: 0.15, dhiz: 0 }],
          [
            'r',
            'render',
            220,
            40,
            {
              mes: 9,
              yor: 10,
              yuk: 30,
              arka: '#1b2133',
              irenk: '#ffcf9e',
              ort: 0.12,
              kenar: 0.3,
              dguc: 0.3,
              drenk: '#7f9cff',
              golge: 1,
              gyum: 0.25,
              zemin: 1,
              zrenk: '#47404a',
            },
          ],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['ge', 'r', 0],
          ['r', 'o', 0],
        ],
        {
          len: 12,
          tracks: {
            'r|isik': [
              [0, -95, 1],
              [12, 95],
            ],
            'r|iyuk': [
              [0, 4, 3],
              [6, 62, 2],
              [12, 4],
            ],
            'r|iguc': [
              [0, 0.35, 3],
              [6, 1.4, 2],
              [12, 0.35],
            ],
          },
        },
      ),
  },
];
