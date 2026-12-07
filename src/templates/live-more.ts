import { PRESETS } from '../nodes/particles/presets';
import { build, type Template } from './build';

/** Özel shader, projeksiyon, optik akış ve yeni parçacık davranışlarıyla kurulan örnekler. */
const preset = (i: number) => ({ ...PRESETS[i - 1], hazir: i });

export const LIVE_MORE: Template[] = [
  {
    key: 'motion_blur_real',
    cat: 'efekt',
    g: () =>
      build(
        // hızlı yıldız uzun iz, yavaş daire kısa iz bırakır; duran halka keskin kalır
        [
          ['sk', 'sekil', 0, 40, { sek: 4, ken: 5, boy: 0.28, py: 0.2, renk: '#ffd36b' }],
          ['dr', 'sekil', 0, 200, { sek: 0, boy: 0.12, px: 0.55, renk: '#4fc1c9' }],
          ['hl', 'sekil', 0, 360, { sek: 2, boy: 0.2, px: -0.5, py: -0.35, kal: 0.03, renk: '#ff7a59' }],
          ['lx', 'lfo', -220, 40, { dalga: 1, hiz: 0.8 }],
          ['lr', 'lfo', -220, 200, { dalga: 0, hiz: 0.6 }],
          ['ly', 'lfo', -220, 360, { dalga: 0, hiz: 0.3 }],
          ['m1', 'karistir', 220, 120, { mod: 3 }],
          ['m2', 'karistir', 440, 200, { mod: 3 }],
          ['hb', 'hizbul', 660, 200, { tip: 3, aci: 180 }],
          ['pr', 'parlama', 880, 200, { esik: 0.35, guc: 0.8 }],
          ['o', 'cikis', 1100, 200, { bg: '#0b0a12' }],
        ],
        [
          ['sk', 'm1', 0],
          ['dr', 'm1', 1],
          ['m1', 'm2', 0],
          ['hl', 'm2', 1],
          ['m2', 'hb', 0],
          ['hb', 'pr', 0],
          ['pr', 'o', 0],
          ['lx', 'sk', 'px', -0.7, 0.7],
          ['lr', 'sk', 'don', -180, 180],
          ['ly', 'dr', 'py', -0.55, 0.55],
        ],
      ),
  },
  {
    key: 'glsl_rings',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['gs', 'glsl', 0, 40, { a: 0.45, b: 0.7, c: 0.85, d: 1, renk: '#ff7a59' }],
          ['pr', 'parlama', 220, 40, { esik: 0.4, guc: 1.1, rad: 12 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['gs', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'projection_wall',
    cat: 'canli',
    g: () =>
      build(
        [
          ['hc', 'hucre', 0, 40, { mod: 2, olc: 6, hiz: 0.4 }],
          ['gs', 'glsl', 220, 40, { a: 0.2, b: 0.4, c: 0.6, d: 0 }],
          [
            'ks',
            'kose',
            440,
            40,
            { k1x: 0.14, k1y: 0.08, k2x: 0.88, k2y: 0.2, k3x: 0.84, k3y: 0.86, k4x: 0.2, k4y: 0.94, yum: 0.015 },
          ],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['hc', 'gs', 0],
          ['gs', 'ks', 0],
          ['ks', 'o', 0],
        ],
      ),
  },
  {
    key: 'flock_glow',
    cat: 'parcacik',
    g: () =>
      build(
        [
          ['pc', 'parcacik', 0, 40, { ...preset(12), boyut: 4.5, oran: 800, renk1: '#ffe9c2' }],
          ['pr', 'parlama', 220, 40, { esik: 0.25, guc: 1.4, rad: 12 }],
          ['o', 'cikis', 440, 40, { bg: '#07080d' }],
        ],
        [
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'ink_torus',
    cat: 'parcacik',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 2, dhiz: 25 }],
          ['pc', 'parcacik', 220, 40, { ...preset(13), yayici: 9, modelboy: 1.6, akis: 3, pgolge: 0.7 }],
          ['o', 'cikis', 440, 40, { bg: '#05060a' }],
        ],
        [
          ['ge', 'pc', 3],
          ['pc', 'o', 0],
        ],
      ),
  },
  {
    key: 'shadow_smoke',
    cat: 'parcacik',
    g: () =>
      build(
        [
          [
            'pc',
            'parcacik',
            0,
            40,
            { ...preset(5), pgolge: 1, pgolgeyog: 0.8, oran: 650, opak: 0.7, renk1: '#ffe2c0', renk2: '#5a4a52' },
          ],
          ['o', 'cikis', 220, 40, { bg: '#1a1714' }],
        ],
        [['pc', 'o', 0]],
      ),
  },
  {
    key: 'motion_smoke',
    cat: 'canli',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['km', 'kamera', 0, 40, {}],
          ['of', 'optik', 220, 40, { gor: 3, son: 0.965, iz: 1.6, hass: 3 }],
          ['ha', 'renkharita', 440, 40, {}],
          ['pr', 'parlama', 660, 40, { esik: 0.3, guc: 1.2, rad: 14 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['km', 'of', 0],
          ['of', 'ha', 0],
          ['ha', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'flow_liquid',
    cat: 'efekt',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['km', 'kamera', 0, 40, {}],
          ['of', 'optik', 220, 200, { gor: 1, hass: 4, yum: 0.85 }],
          ['yd', 'kaydir', 440, 40, { mod: 0, mik: 0.6 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['km', 'of', 0],
          ['km', 'yd', 0],
          ['of', 'yd', 1],
          ['yd', 'o', 0],
        ],
      ),
  },
];
