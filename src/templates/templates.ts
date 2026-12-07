import { S } from '../core/state';
import { t } from '../core/i18n';
import { restore } from '../graph/project';
import { commit, undo } from '../graph/history';
import { ui } from '../core/bus';

import { build, type Template } from './build';
import { MORE } from './more';
import { markBaseline } from '../library/library';
import { LIVE_MORE } from './live-more';
import { MAPPING, MULTI, TRACKING } from './mapping';
import { ANIM_TPL } from './anim';
import { LIGHT_TPL } from './light';
import { DEFORM_TPL } from './deform';
import { MIDI_TPL } from './midi';
import { SERIAL_TPL } from './serial';
import { NETWORK_TPL } from './network';
import { COMP_TPL } from './comp';
import { toggleTimeline } from '../live/timeline';

export { build } from './build';
export type { Template } from './build';

/** Örnek projeler; son kayıt her zaman "Boş proje". */
export const TEMPLATES: Template[] = [
  {
    key: 'kinetic',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['gr', 'gradyan', 0, 30, { tip: 1, c1: '#2a1648', c2: '#07050c', spd: 0 }],
          [
            'yz',
            'yazi',
            0,
            230,
            {
              yazi: 'HAREKETLİ\nYAZI',
              font: 3,
              boy: 0.2,
              anim: 4,
              ortus: 0.22,
              sure: 1.1,
              bekle: 1.8,
              dolgu: 1,
              renk: '#ffffff',
              renk2: '#ff7a59',
              golge: 0.5,
            },
          ],
          ['kr', 'karistir', 230, 120, { mod: 5, mik: 1 }],
          ['pr', 'parlama', 450, 120, { esik: 0.62, guc: 0.7, rad: 18 }],
          ['o', 'cikis', 670, 120, {}],
        ],
        [
          ['gr', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'decode',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['ds', 'desen', 0, 30, { tip: 3, sik: 26, kal: 0.06, c1: '#0f2a1c', c2: '#030805' }],
          [
            'yz',
            'yazi',
            0,
            230,
            {
              yazi: 'SİSTEM HAZIR\n> ilmek 2.0_',
              font: 2,
              boy: 0.12,
              anim: 11,
              ortus: 0.55,
              sure: 2.4,
              bekle: 2.5,
              renk: '#7dffb0',
              isima: 0.7,
              hiza: 0,
            },
          ],
          ['kr', 'karistir', 230, 120, { mod: 5, mik: 1 }],
          ['rg', 'rgb', 450, 120, { mik: 0.004, tar: 0.45, gren: 0.12 }],
          ['o', 'cikis', 670, 120, {}],
        ],
        [
          ['ds', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'rg', 0],
          ['rg', 'o', 0],
        ],
      ),
  },
  {
    key: 'neon',
    cat: 'yazi',
    g: () =>
      build(
        [
          [
            'yz',
            'yazi',
            0,
            60,
            {
              yazi: 'Neon Gece',
              font: 4,
              boy: 0.28,
              anim: 12,
              sure: 2.2,
              bekle: 3,
              ortus: 0.7,
              renk: '#ff5fd2',
              isima: 1,
              kontur: 0.25,
              krenk: '#ffffff',
              titre: 0.08,
              shiz: 0.6,
            },
          ],
          ['pr', 'parlama', 230, 60, { esik: 0.25, rad: 26, guc: 1.6 }],
          ['o', 'cikis', 450, 60, { bg: '#0a0610' }],
        ],
        [
          ['yz', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'text_particles',
    cat: 'parcacik',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'ilmek', font: 0, boy: 0.36, anim: 0, renk: '#ffffff', dolgu: 3 }],
          [
            'pc',
            'parcacik',
            230,
            40,
            {
              yayici: 5,
              eboy: 1,
              esik: 0.3,
              oran: 9000,
              hiz: 0.04,
              hizrast: 1,
              omur: 2.6,
              turb: 0.25,
              turbolc: 3,
              turbhiz: 0.5,
              boyut: 2.2,
              renkmod: 5,
              opakomur: 2,
              sekil: 1,
              surt: 1.6,
              ruzy: 0.05,
            },
          ],
          ['lf', 'lfo', 0, 240, { hiz: 0.12 }],
          ['pr', 'parlama', 450, 40, { esik: 0.4, guc: 1.1 }],
          ['o', 'cikis', 670, 40, {}],
        ],
        [
          ['yz', 'pc', 0],
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
          ['lf', 'pc', 'turb', 0.05, 0.7],
        ],
      ),
  },
  {
    key: 'storm',
    cat: 'parcacik',
    g: () =>
      build(
        [
          [
            'pc',
            'parcacik',
            0,
            40,
            {
              yayici: 1,
              eboy: 0.35,
              oran: 4000,
              opak: 0.6,
              hiz: 0.25,
              omur: 4,
              turb: 2.2,
              turbolc: 1.1,
              turbhiz: 0.4,
              renkmod: 2,
              renk1: '#7ad7ff',
              renk2: '#ff6fb5',
              sekil: 1,
              boyut: 2.4,
              hb: 0.4,
              kyor: 10,
              kyuk: 15,
              dof: 0.35,
              girdap: 0.6,
            },
          ],
          ['fb', 'geribesleme', 230, 40, { son: 0.78, zoom: 1.002, don: 0, ton: 0.6, mod: 1 }],
          ['pr', 'parlama', 450, 40, { esik: 0.5, guc: 0.8 }],
          ['o', 'cikis', 670, 40, {}],
        ],
        [
          ['pc', 'fb', 0],
          ['fb', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'fireworks',
    cat: 'parcacik',
    g: () =>
      build(
        [
          [
            'pc',
            'parcacik',
            230,
            40,
            {
              emit: 1,
              patlama: 3500,
              aralik: 1.1,
              ey: 0.35,
              yon: 0,
              hiz: 1.0,
              hizrast: 0.25,
              yercek: 0.55,
              surt: 1.3,
              turb: 0.15,
              omur: 2.2,
              omurrast: 0.3,
              renkmod: 3,
              palet: 1,
              sekil: 1,
              boyut: 2.4,
              hb: 0.7,
              opakomur: 1,
              onisit: 0,
            },
          ],
          ['lf', 'lfo', 0, 40, { dalga: 4, hiz: 0.9 }],
          ['lf2', 'lfo', 0, 220, { dalga: 4, hiz: 0.9, faz: 0.37 }],
          ['pr', 'parlama', 450, 40, { esik: 0.3, guc: 1.4, rad: 20 }],
          ['o', 'cikis', 670, 40, { bg: '#05040c' }],
        ],
        [
          ['lf', 'pc', 'ex', -1.3, 1.3],
          ['lf2', 'pc', 'ey', 0, 0.7],
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'milyon',
    cat: 'parcacik',
    tags: ['webgpu'],
    g: () =>
      build(
        [
          [
            'gp',
            'gpuparca',
            230,
            40,
            { sayi: 2, bicim: 1, hiz: 0.8, parlak: 0.22, renk1: '#ff9a5c', renk2: '#5fb8ff', iz: 0.55, uzak: 4 },
          ],
          ['lf', 'lfo', 0, 40, { dalga: 0, hiz: 0.12 }],
          ['pr', 'parlama', 450, 40, { esik: 0.35, guc: 1.1, rad: 16 }],
          ['o', 'cikis', 670, 40, { bg: '#020208' }],
        ],
        [
          ['lf', 'gp', 'turb', 0.3, 1.4],
          ['gp', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'cloud_wave',
    cat: 'bulut',
    g: () =>
      build(
        [
          [
            'bl',
            'bulut',
            0,
            40,
            {
              nx: 180,
              ny: 100,
              genx: 4.2,
              geny: 2.4,
              rx: -62,
              fgen: 0.18,
              folc: 0.9,
              dalgag: 0.28,
              dalgaf: 5,
              dalgah: 2.2,
              cizim: 1,
              renkmod: 3,
              palet: 0,
              boyut: 3,
              kmes: 3.4,
              kyor: 6,
            },
          ],
          ['pr', 'parlama', 230, 40, { esik: 0.35, guc: 1.2 }],
          ['o', 'cikis', 450, 40, {}],
        ],
        [
          ['bl', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'cloud_image',
    cat: 'bulut',
    tags: ['dosya'],
    g: () =>
      build(
        [
          ['gv', 'gorsel', 0, 40, {}],
          [
            'bl',
            'bulut',
            230,
            40,
            {
              nx: 240,
              ny: 135,
              genx: 3.6,
              geny: 2.03,
              myer: 0.9,
              mrenk: 1,
              mboyut: 0.4,
              fgen: 0.03,
              sekil: 2,
              boyut: 3.4,
              karisim: 1,
              kyor: 14,
              kyuk: 8,
            },
          ],
          ['o', 'cikis', 450, 40, { bg: '#0a0910' }],
        ],
        [
          ['gv', 'bl', 0],
          ['bl', 'o', 0],
        ],
      ),
  },
  {
    key: 'cloud_text',
    cat: 'bulut',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'ilmek', font: 0, boy: 0.5, anim: 0 }],
          [
            'bl',
            'bulut',
            230,
            40,
            {
              nx: 260,
              ny: 146,
              nz: 1,
              genx: 3.6,
              geny: 2.03,
              mkes: 0.3,
              mrenk: 0,
              renkmod: 1,
              renk1: '#7ad7ff',
              renk2: '#ff6fb5',
              fgen: 0.04,
              folc: 1.6,
              fhiz: 0.4,
              myer: 0.15,
              boyut: 4,
              sekil: 1,
              kyor: 0,
            },
          ],
          ['lf', 'lfo', 0, 240, { hiz: 0.15 }],
          ['pr', 'parlama', 450, 40, { esik: 0.35, guc: 1.1 }],
          ['o', 'cikis', 670, 40, {}],
        ],
        [
          ['yz', 'bl', 0],
          ['lf', 'bl', 'fgen', 0, 0.12],
          ['lf', 'bl', 'ry', -25, 25],
          ['bl', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'shape_form',
    cat: 'parcacik',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'ilmek', font: 0, boy: 0.34, anim: 0 }],
          ['zm', 'zaman', 0, 250, { sure: 4, mod: 1, yumus: 0 }],
          [
            'pc',
            'parcacik',
            230,
            40,
            {
              yayici: 1,
              eboy: 2.2,
              oran: 5000,
              omur: 6,
              omurrast: 0.3,
              hiz: 0.2,
              turb: 0.25,
              surt: 0.5,
              hboy: 1,
              hgirdap: 0.6,
              renkmod: 4,
              palet: 1,
              boyut: 2.2,
              sekil: 1,
              opakomur: 2,
            },
          ],
          ['pr', 'parlama', 450, 40, { esik: 0.35, guc: 1.1 }],
          ['o', 'cikis', 670, 40, {}],
        ],
        [
          ['yz', 'pc', 2],
          ['zm', 'pc', 'hedef', 0, 5],
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'music_video',
    cat: 'ses',
    tags: ['ses'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 250, { kaynak: 1, bant: 1, kaz: 3 }],
          ['tt', 'tetik', 0, 420, { esik: 0.55, birak: 0.35 }],
          [
            'pc',
            'parcacik',
            0,
            40,
            {
              yayici: 3,
              eboy: 0.35,
              oran: 600,
              yon: 2,
              hiz: 0.9,
              omur: 2.2,
              turb: 0.6,
              renkmod: 4,
              palet: 0,
              sekil: 4,
              boyut: 3,
              hb: 0.6,
            },
          ],
          ['hb', 'hizbul', 230, 40, { tip: 0, mik: 0.1 }],
          ['pr', 'parlama', 450, 40, { esik: 0.3, guc: 1 }],
          ['sn', 'sinema', 670, 40, { serit: 0.1, vin: 0.4 }],
          ['o', 'cikis', 890, 40, {}],
        ],
        [
          ['pc', 'hb', 0],
          ['hb', 'pr', 0],
          ['pr', 'sn', 0],
          ['sn', 'o', 0],
          ['ss', 'tt', 0],
          ['tt', 'pc', 'oran', 600, 14000],
          ['tt', 'hb', 'mik', 0.05, 0.45],
          ['tt', 'pr', 'guc', 0.8, 2.2],
        ],
      ),
  },
  {
    key: 'halftone',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['gv', 'gorsel', 0, 40, {}],
          ['rs', 'raster', 230, 40, { mod: 0, boy: 9, ang: 45, kon: 1.4 }],
          [
            'yz',
            'yazi',
            0,
            250,
            { yazi: 'POSTER', font: 3, boy: 0.22, py: 0.55, renk: '#ff5a3c', anim: 5, birim: 0, sira: 4 },
          ],
          ['kr', 'karistir', 450, 120, { mod: 5, mik: 1 }],
          ['sn', 'sinema', 670, 120, { vin: 0.25, gren: 0.15, serit: 0, isi: 0.2 }],
          ['o', 'cikis', 890, 120, {}],
        ],
        [
          ['gv', 'rs', 0],
          ['rs', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'sn', 0],
          ['sn', 'o', 0],
        ],
      ),
  },
  {
    key: 'hyperspace',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['nz', 'gurultu', 0, 40, { olc: 3, spd: 0.6, tip: 1, kon: 1.6 }],
          ['rh', 'renkharita', 220, 40, { pal: 0, hiz: 0.1 }],
          ['po', 'polar', 440, 40, { yon: 0, tek: 3, zoom: 1, hiz: 0.6 }],
          ['hb', 'hizbul', 660, 40, { tip: 0, mik: 0.55 }],
          ['pr', 'parlama', 880, 40, { esik: 0.4, guc: 1.2 }],
          ['o', 'cikis', 1100, 40, {}],
        ],
        [
          ['nz', 'rh', 0],
          ['rh', 'po', 0],
          ['po', 'hb', 0],
          ['hb', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'cine_title',
    cat: 'yazi',
    g: () =>
      build(
        [
          [
            'bl',
            'bulut',
            0,
            40,
            {
              form: 4,
              nx: 300,
              ny: 200,
              genx: 4,
              geny: 1,
              renkmod: 3,
              palet: 1,
              boyut: 1.6,
              sekil: 1,
              dhiz: 6,
              kyuk: 25,
            },
          ],
          [
            'yz',
            'yazi',
            0,
            250,
            {
              yazi: 'BİR ZAMANLAR',
              font: 1,
              boy: 0.13,
              aralik: 0.25,
              anim: 10,
              birim: 0,
              sira: 2,
              ortus: 0.6,
              sure: 2.4,
              bekle: 3,
              isima: 0.4,
            },
          ],
          ['kr', 'karistir', 230, 130, { mod: 5, mik: 1 }],
          ['sn', 'sinema', 450, 130, { serit: 0.12, vin: 0.5, gren: 0.16, isi: 0.35, kroma: 0.2 }],
          ['o', 'cikis', 670, 130, {}],
        ],
        [
          ['bl', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'sn', 0],
          ['sn', 'o', 0],
        ],
      ),
  },
  {
    key: 'dna',
    cat: 'bulut',
    g: () =>
      build(
        [
          [
            'bl',
            'bulut',
            0,
            40,
            {
              form: 6,
              nx: 320,
              ny: 2,
              nz: 1,
              genx: 2.6,
              geny: 3.4,
              dhiz: 30,
              rz: 90,
              renkmod: 1,
              renk1: '#4fc1c9',
              renk2: '#ff6fb5',
              sekil: 1,
              boyut: 5,
              fgen: 0.04,
            },
          ],
          ['pr', 'parlama', 230, 40, { esik: 0.3, guc: 1.3 }],
          ['o', 'cikis', 450, 40, { bg: '#06050a' }],
        ],
        [
          ['bl', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'render3d',
    cat: 'd3',
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 2, kopya: 10, diz: 1, yay: 3.4, boy: 0.85, cesit: 0.55, dhiz: 45 }],
          ['nz', 'gurultu', 0, 250, { olc: 3, spd: 0.2, kon: 1.8 }],
          ['rh', 'renkharita', 220, 250, { pal: 1, hiz: 0.05 }],
          ['r', 'render', 440, 90, { mes: 6.5, yor: 14, yuk: 24, kenar: 0.8 }],
          ['lf', 'lfo', 440, 320, { hiz: 0.12 }],
          ['fb', 'geribesleme', 660, 90, { son: 0.86, zoom: 1.006, don: 0, ton: 1, mod: 1 }],
          ['pr', 'parlama', 880, 90, {}],
          ['o', 'cikis', 1100, 90, {}],
        ],
        [
          ['ge', 'r', 0],
          ['nz', 'rh', 0],
          ['rh', 'r', 3],
          ['r', 'fb', 0],
          ['fb', 'pr', 0],
          ['pr', 'o', 0],
          ['lf', 'r', 'mes', 5, 8.5],
        ],
      ),
  },
  {
    key: 'tunnel',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['sh', 'sekil', 0, 60, { sek: 3, ken: 6, boy: 0.35, cizgi: 1, kal: 0.012, renk: '#4fc1c9' }],
          ['lf', 'lfo', 0, 260, { hiz: 0.3 }],
          ['fb', 'geribesleme', 220, 60, { son: 0.95, zoom: 1.03, don: 0.8, ton: 3, mod: 0 }],
          ['ra', 'renkayar', 440, 60, { doy: 1.3, kon: 1.1 }],
          ['pr', 'parlama', 660, 60, { esik: 0.35, guc: 1.6 }],
          ['o', 'cikis', 880, 60, {}],
        ],
        [
          ['sh', 'fb', 0],
          ['fb', 'ra', 0],
          ['ra', 'pr', 0],
          ['pr', 'o', 0],
          ['lf', 'sh', 'boy', 0.18, 0.42],
          ['lf', 'sh', 'don', -45, 45],
        ],
      ),
  },
  {
    key: 'kaleido',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['nz', 'gurultu', 0, 60, { olc: 2.5, spd: 0.15, tip: 2, kon: 1.4 }],
          ['rh', 'renkharita', 220, 60, { pal: 0, tek: 2, hiz: 0.08 }],
          ['dl', 'dalga', 440, 60, { tip: 1, mik: 0.25, sik: 4, hiz: 0.6 }],
          ['kl', 'kaleydo', 660, 60, { dil: 8, hiz: 0.08 }],
          ['sl', 'kaydirici', 440, 250, { deger: 0.35 }],
          ['o', 'cikis', 880, 60, {}],
        ],
        [
          ['nz', 'rh', 0],
          ['rh', 'dl', 0],
          ['dl', 'kl', 0],
          ['kl', 'o', 0],
          ['sl', 'kl', 'zoom', 0.6, 2],
        ],
      ),
  },
  {
    key: 'text_glitch',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['ds', 'desen', 0, 40, { tip: 4, sik: 14, spd: 0.4, kal: 0.35 }],
          ['yz', 'yazi', 0, 230, { yazi: 'ilmek', boy: 0.36, anim: 6, yumus: 3, birim: 0, sira: 2 }],
          ['kr', 'karistir', 220, 130, { mod: 5, mik: 1 }],
          ['rg', 'rgb', 440, 130, { mik: 0.008, gli: 0.35, tar: 0.4, gren: 0.15 }],
          ['lf', 'lfo', 220, 330, { dalga: 4, hiz: 1.5 }],
          ['o', 'cikis', 660, 130, {}],
        ],
        [
          ['ds', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'rg', 0],
          ['rg', 'o', 0],
          ['lf', 'rg', 'gli', 0, 0.6],
        ],
      ),
  },
  {
    key: 'photo',
    cat: 'efekt',
    tags: ['dosya'],
    g: () =>
      build(
        [
          ['gv', 'gorsel', 0, 110, {}],
          ['kn', 'kenar', 220, 20, { mod: 2, guc: 4, esik: 0.08 }],
          ['px', 'piksel', 220, 210, { boy: 8, sek: 1 }],
          ['kr', 'karistir', 440, 110, { mod: 1, mik: 1 }],
          ['o', 'cikis', 660, 110, {}],
        ],
        [
          ['gv', 'kn', 0],
          ['gv', 'px', 0],
          ['px', 'kr', 0],
          ['kn', 'kr', 1],
          ['kr', 'o', 0],
        ],
      ),
  },
  {
    key: 'audio',
    cat: 'ses',
    tags: ['ses'],
    g: () =>
      build(
        [
          ['ge', 'geometri', 0, 40, { sek: 0, kopya: 25, diz: 0, yay: 4, boy: 0.5, cesit: 0.8, dhiz: 60 }],
          ['ss', 'ses', 0, 250, { kaynak: 1 }],
          ['r', 'render', 220, 40, { gol: 1, mes: 7.5, yor: 8, yuk: 12 }],
          ['pr', 'parlama', 440, 40, {}],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ge', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
          ['ss', 'ge', 'boy', 0.35, 0.95],
          ['ss', 'ge', 'dalga', 0, 1.5],
        ],
      ),
  },
  ...MORE,
  ...LIVE_MORE,
  ...MAPPING,
  ...MULTI,
  ...TRACKING,
  ...ANIM_TPL,
  ...LIGHT_TPL,
  ...DEFORM_TPL,
  ...MIDI_TPL,
  ...SERIAL_TPL,
  ...NETWORK_TPL,
  ...COMP_TPL,
  { key: 'empty', cat: 'efekt', g: () => build([['o', 'cikis', 0, 0, {}]], []) },
];

export function loadProject(g: unknown): void {
  restore(g, true);
  markBaseline(); // değiştirilene kadar geçmişe eklenmez
  ui.fit();
  commit();
}

export function loadTemplate(i: number): void {
  const tp = TEMPLATES[i];
  if (!tp) return;
  ui.select(null);
  document.body.classList.remove('sheet', 'tall');
  S.time = 0;
  const g = tp.g();
  loadProject({ ...g, name: tp.key === 'empty' ? '' : t(`tpl.${tp.key}.name`) });
  // anahtar kareli örnekte zaman çizelgesi açılır (izler görünsün)
  if (g.anim && Object.keys(g.anim.tracks).length) toggleTimeline(true);
  // boş projede bildirim yerine başlangıç kartı çıkar (geri al üst çubukta)
  if (tp.key === 'empty') ui.onBlank();
  else ui.toast(t('toast.loaded', { name: t(`tpl.${tp.key}.name`) }), t('common.undo'), undo);
}
