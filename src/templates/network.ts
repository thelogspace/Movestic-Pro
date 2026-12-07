import { build, type Template } from './build';

/**
 * Ağ örnekleri (OSC, Art-Net): ilmek ışık masalarıyla, VJ programlarıyla, telefondaki kumanda
 * uygulamalarıyla ve LED denetleyicileriyle konuşur. Bilgisayarda köprü (ilmek-kopru.mjs) çalışmalı.
 */
export const NETWORK_TPL: Template[] = [
  {
    key: 'osc_in_faders',
    cat: 'canli',
    tags: ['ag'],
    g: () =>
      build(
        [
          ['o1', 'osc', 0, 240, { adres: '/1/fader1', kapi: 8000, yum: 0.3 }],
          ['o2', 'osc', 0, 420, { adres: '/1/fader2', kapi: 8000, yum: 0.3 }],
          ['sk', 'sekil', 0, 40, { sek: 3, boy: 0.3, kal: 0.03, renk: '#ffffff' }],
          ['gb', 'geribesleme', 220, 40, { son: 0.9, zoom: 1.03, don: 0.8, ton: 0 }],
          ['rh', 'renkharita', 440, 40, { pal: 1 }],
          ['pr', 'parlama', 660, 40, { esik: 0.3, guc: 1 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['sk', 'gb', 0],
          ['gb', 'rh', 0],
          ['rh', 'pr', 0],
          ['pr', 'o', 0],
          ['o1', 'sk', 'boy', 0.08, 0.6],
          ['o2', 'rh', 'kay', 0, 1],
        ],
      ),
  },
  {
    key: 'osc_out_audio',
    cat: 'ses',
    tags: ['ses', 'ag'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 40, { kaynak: 1 }],
          ['fb', 'frekans', 0, 240, { bant: 1, mod: 1, hass: 0.55, son: 0.22 }],
          ['ft', 'frekans', 0, 400, { bant: 6, son: 0.3 }],
          ['ob', 'osc', 220, 240, { yon: 1, adres: '/ilmek/bas', hedef: '127.0.0.1:9000' }],
          ['ot', 'osc', 220, 420, { yon: 1, adres: '/ilmek/tiz', hedef: '127.0.0.1:9000' }],
          ['sp', 'spektrum', 220, 40, { mod: 2, adet: 72, kaz: 1.2, c1: '#59c9ff', c2: '#e8f6ff' }],
          ['pr', 'parlama', 440, 40, { esik: 0.3, guc: 1 }],
          ['o', 'cikis', 660, 40, { bg: '#05040a' }],
        ],
        [
          ['ss', 'fb', 0],
          ['ss', 'ft', 0],
          ['ss', 'sp', 0],
          ['sp', 'pr', 0],
          ['pr', 'o', 0],
          ['fb', 'ob', 'deger', 0, 1],
          ['ft', 'ot', 'deger', 0, 1],
        ],
      ),
  },
  {
    key: 'artnet_matrix',
    cat: 'canli',
    tags: ['ag'],
    g: () =>
      build(
        [
          ['nz', 'gurultu', 0, 40, { olc: 2.5, spd: 0.4, tip: 1, kon: 1.5 }],
          ['rh', 'renkharita', 220, 40, { pal: 0, hiz: 0.08 }],
          ['an', 'artnet', 440, 40, { sutun: 16, satir: 16, yilan: 1, sira: 1, parlak: 0.4 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['nz', 'rh', 0],
          ['rh', 'an', 0],
          ['an', 'o', 0],
        ],
      ),
  },
  {
    key: 'artnet_strip_music',
    cat: 'ses',
    tags: ['ses', 'ag'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 40, { kaynak: 1 }],
          ['sp', 'spektrum', 220, 40, { mod: 2, adet: 60, kaz: 1.3, c1: '#ff3b6b', c2: '#ffd36b' }],
          ['fb', 'frekans', 220, 240, { bant: 1, mod: 1, hass: 0.55, son: 0.2 }],
          ['an', 'artnet', 440, 40, { sutun: 60, satir: 1, yilan: 0, sira: 1, parlak: 0.5 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ss', 'sp', 0],
          ['ss', 'fb', 0],
          ['sp', 'an', 0],
          ['an', 'o', 0],
          ['fb', 'an', 'parlak', 0.15, 0.7],
        ],
      ),
  },
  {
    key: 'artnet_camera_wall',
    cat: 'canli',
    tags: ['kamera', 'ag'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['an', 'artnet', 220, 40, { sutun: 32, satir: 18, yilan: 1, sira: 1, parlak: 0.35 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['k', 'an', 0],
          ['an', 'o', 0],
        ],
      ),
  },
  {
    key: 'remote_neon',
    cat: 'canli',
    tags: ['telefon'],
    g: () =>
      build(
        [
          ['ds', 'desen', 0, 40, { tip: 2, sik: 9, kal: 0.25, spd: 0.25, c1: '#3a1d6e', c2: '#07040f' }],
          ['uz', 'uzak', 0, 260, {}],
          ['kn', 'kenar', 230, 260, { guc: 4, esik: 0.12 }],
          ['pr', 'parlama', 460, 260, { esik: 0.15, rad: 18, guc: 2.2 }],
          ['kr', 'karistir', 690, 40, { mod: 1, mik: 1 }],
          ['o', 'cikis', 920, 40, {}],
        ],
        [
          ['ds', 'kr', 0],
          ['uz', 'kn', 0],
          ['kn', 'pr', 0],
          ['pr', 'kr', 1],
          ['kr', 'o', 0],
        ],
      ),
  },
  {
    key: 'dmx_console',
    cat: 'canli',
    tags: ['ag'],
    g: () =>
      build(
        [
          ['d1', 'dmxal', 0, 260, { kanal: 1, yum: 0.2 }],
          ['d2', 'dmxal', 0, 430, { kanal: 2, yum: 0.2 }],
          ['d3', 'dmxal', 0, 600, { kanal: 3, yum: 0.1 }],
          ['gr', 'gradyan', 0, 40, { tip: 1, c1: '#3b1a6b', c2: '#05040a', spd: 0.1 }],
          ['yz', 'yazi', 220, 40, { yazi: 'DMX', boy: 0.34 }],
          ['kr', 'karistir', 440, 40, {}],
          ['rh', 'renkharita', 660, 40, { pal: 1 }],
          ['pr', 'parlama', 880, 40, { esik: 0.3, guc: 1.2 }],
          ['o', 'cikis', 1100, 40, {}],
        ],
        [
          ['gr', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'rh', 0],
          ['rh', 'pr', 0],
          ['pr', 'o', 0],
          ['d1', 'pr', 'guc', 0.9, 4],
          ['d2', 'yz', 'boy', 0.26, 0.6],
          ['d3', 'rh', 'kay', 0, 1],
        ],
      ),
  },
];
