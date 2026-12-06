import { build, type Template } from './build';

/**
 * Hücre, fraktal, ışın sahnesi, tepkime-yayılım, zaman tüneli, spektrum, MIDI / klavye / ritim
 * modülleriyle kurulan örnekler. Galeride kategorilerine göre listelenir.
 */
export const MORE: Template[] = [
  /* ---------- generatif ---------- */
  {
    key: 'voronoi_glass',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['hc', 'hucre', 0, 40, { mod: 1, olc: 7, hiz: 0.5, kal: 0.05, c1: '#07060c' }],
          ['mr', 'mercek', 220, 40, { boz: 0.3, kroma: 0.5, vin: 0.35 }],
          ['pr', 'parlama', 440, 40, { esik: 0.45, guc: 1.1, rad: 12 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['hc', 'mr', 0],
          ['mr', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'stained',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['hc', 'hucre', 0, 40, { mod: 0, olc: 5, hiz: 0.25, renkli: 1 }],
          ['ke', 'hucre', 0, 230, { mod: 1, olc: 5, hiz: 0.25, kal: 0.04, renkli: 0, c1: '#ffffff', c2: '#000000' }],
          ['kr', 'karistir', 220, 120, { mod: 2, mik: 1 }],
          ['ha', 'huzme', 440, 120, { esik: 0.7, guc: 0.5, uzun: 0.5, cy: 0.9 }],
          ['o', 'cikis', 660, 120, {}],
        ],
        [
          ['hc', 'kr', 0],
          ['ke', 'kr', 1],
          ['kr', 'ha', 0],
          ['ha', 'o', 0],
        ],
      ),
  },
  {
    key: 'julia',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['fr', 'fraktal', 0, 40, { tip: 0, jre: -0.8, jim: 0.156, hiz: 0.3, iter: 128, tek: 2.5, ton: 0.55 }],
          ['lf', 'lfo', 0, 260, { hiz: 0.05 }],
          ['sn', 'sinema', 220, 40, { vin: 0.45, serit: 0, gren: 0.08 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['fr', 'sn', 0],
          ['sn', 'o', 0],
          ['lf', 'fr', 'don', -30, 30],
        ],
      ),
  },
  {
    key: 'mandel_zoom',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['fr', 'fraktal', 0, 40, { tip: 1, px: -0.7436, py: 0.1318, iter: 180, tek: 4, ton: 0.1 }],
          ['zm', 'zaman', 0, 260, { sure: 24, mod: 1, yumus: 0 }],
          ['pr', 'parlama', 220, 40, { esik: 0.6, guc: 0.6 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['fr', 'pr', 0],
          ['pr', 'o', 0],
          ['zm', 'fr', 'zoom', 0, 11],
        ],
      ),
  },
  {
    key: 'kaleido_fractal',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['fr', 'fraktal', 0, 40, { tip: 0, jre: -0.4, jim: 0.6, hiz: 0.4, iter: 96, tek: 3, ton: 0.8 }],
          ['kl', 'kaleydo', 220, 40, { dil: 8, hiz: 0.08, zoom: 1.3 }],
          ['pr', 'parlama', 440, 40, { esik: 0.5, guc: 1 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['fr', 'kl', 0],
          ['kl', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'coral',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'ilmek', font: 3, boy: 0.34, anim: 0 }],
          ['ty', 'tepkime', 220, 40, { hazir: 0, adim: 12, c1: '#06121f', c2: '#7fe3d6', besle: 0.8 }],
          ['kb', 'kabartma', 440, 40, { mod: 1, guc: 5, par: 0.8, gen: 1.5 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['yz', 'ty', 0],
          ['ty', 'kb', 0],
          ['kb', 'o', 0],
        ],
      ),
  },
  {
    key: 'maze',
    cat: 'generatif',
    tags: ['dokun'],
    g: () =>
      build(
        [
          ['ty', 'tepkime', 0, 40, { hazir: 1, adim: 14, c1: '#120a06', c2: '#ffb45e' }],
          ['rh', 'renkharita', 220, 40, { pal: 3, karis: 0.6 }],
          ['pr', 'parlama', 440, 40, { esik: 0.55, guc: 0.9 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ty', 'rh', 0],
          ['rh', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'ray_tunnel',
    cat: 'generatif',
    g: () =>
      build(
        [
          ['is', 'isinsahne', 0, 40, { sek: 0, hiz: 1.6, don: 0.15, ton: 0.6, parla: 0.7, c1: '#ff5fa2', sis: 0.8 }],
          ['mr', 'mercek', 220, 40, { boz: 0.2, kroma: 0.5, vin: 0.3 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['is', 'mr', 0],
          ['mr', 'o', 0],
        ],
      ),
  },
  {
    key: 'gyroid',
    cat: 'generatif',
    g: () =>
      build(
        [
          [
            'is',
            'isinsahne',
            0,
            40,
            { sek: 2, hiz: 0.6, don: 0.05, sis: 1.4, c1: '#4fc1c9', c2: '#05070c', ton: 0.3, isik: 1.2 },
          ],
          ['pr', 'parlama', 220, 40, { esik: 0.45, guc: 1.1 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['is', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  /* ---------- 3D ---------- */
  {
    key: 'orbs',
    cat: 'd3',
    g: () =>
      build(
        [
          ['is', 'isinsahne', 0, 40, { sek: 3, hiz: 0.8, c1: '#ffd39a', c2: '#0b0612', isik: 1.4, ton: 0.2 }],
          ['sn', 'sinema', 220, 40, { vin: 0.4, gren: 0.1, serit: 0.1 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['is', 'sn', 0],
          ['sn', 'o', 0],
        ],
      ),
  },
  {
    key: 'box_city',
    cat: 'd3',
    g: () =>
      build(
        [
          ['is', 'isinsahne', 0, 40, { sek: 4, hiz: 1, don: 0.08, c1: '#9fb4ff', c2: '#0a0814', sis: 0.9, ton: -0.4 }],
          ['hz', 'huzme', 220, 40, { esik: 0.5, guc: 1, uzun: 0.4, cy: 0 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['is', 'hz', 0],
          ['hz', 'o', 0],
        ],
      ),
  },
  {
    key: 'step_seq',
    cat: 'd3',
    g: () =>
      build(
        [
          ['rt', 'ritim', 0, 300, { bpm: 110, mod: 0, son: 0.3 }],
          ['ad', 'adimla', 0, 470, { adet: 8, kay: 0.6 }],
          ['ge', 'geometri', 0, 40, { sek: 0, kopya: 16, diz: 0, yay: 3.5, boy: 0.5, cesit: 0.6, dhiz: 25 }],
          ['r', 'render', 220, 40, { gol: 1, mes: 7, yor: 10, yuk: 22 }],
          ['pr', 'parlama', 440, 40, { esik: 0.4 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ge', 'r', 0],
          ['r', 'pr', 0],
          ['pr', 'o', 0],
          ['rt', 'ad', 0],
          ['ad', 'ge', 'boy', 0.3, 0.9],
          ['rt', 'ge', 'dalga', 0, 0.8],
        ],
      ),
  },
  /* ---------- efekt ---------- */
  {
    key: 'slitscan',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'ZAMAN', font: 3, boy: 0.3, anim: 0, renk: '#ffe2b8' }],
          ['dn', 'donustur', 220, 40, { dhiz: 50 }],
          ['gc', 'gecikme', 440, 40, { mod: 2, yon: 2 }],
          ['rh', 'renkharita', 660, 40, { pal: 1, karis: 0.7 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['yz', 'dn', 0],
          ['dn', 'gc', 0],
          ['gc', 'rh', 0],
          ['rh', 'o', 0],
        ],
      ),
  },
  {
    key: 'echo_trails',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['sk', 'sekil', 0, 40, { sek: 4, boy: 0.16, renk: '#ff7a59' }],
          ['l1', 'lfo', 0, 250, { hiz: 0.31 }],
          ['l2', 'lfo', 0, 400, { hiz: 0.47, faz: 0.25 }],
          ['gc', 'gecikme', 220, 40, { mod: 1, yanki: 12, aralik: 2, son: 0.86 }],
          ['pr', 'parlama', 440, 40, { esik: 0.3, guc: 1.4 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['sk', 'gc', 0],
          ['gc', 'pr', 0],
          ['pr', 'o', 0],
          ['l1', 'sk', 'px', -0.7, 0.7],
          ['l2', 'sk', 'py', -0.6, 0.6],
          ['l1', 'sk', 'don', -180, 180],
        ],
      ),
  },
  {
    key: 'ascii_cloud',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['bl', 'bulut', 0, 40, { form: 4, rx: 62, dhiz: 20, renkmod: 3, palet: 0, boyut: 4 }],
          ['as', 'ascii', 220, 40, { boy: 8, renkli: 1, kon: 1.6 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['bl', 'as', 0],
          ['as', 'o', 0],
        ],
      ),
  },
  {
    key: 'dither_poster',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['gz', 'gurultu', 0, 40, { olc: 2.5, spd: 0.3 }],
          ['yz', 'yazi', 0, 230, { yazi: '1-BIT', font: 3, boy: 0.3, anim: 4 }],
          ['kr', 'karistir', 220, 120, { mod: 3, mik: 1 }],
          ['dt', 'dither', 440, 120, { mod: 0, renk: 2, boy: 3, c1: '#1b1530', c2: '#f6e7c8' }],
          ['o', 'cikis', 660, 120, {}],
        ],
        [
          ['gz', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'dt', 0],
          ['dt', 'o', 0],
        ],
      ),
  },
  {
    key: 'mirror_pattern',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['ds', 'desen', 0, 40, { tip: 4, sik: 8, spd: 0.4 }],
          ['ay', 'aynala', 220, 40, { mod: 4, tekrar: 4, kx: 0.3, ky: 0.15 }],
          ['rh', 'renkharita', 440, 40, { pal: 1, hiz: 0.05 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ds', 'ay', 0],
          ['ay', 'rh', 0],
          ['rh', 'o', 0],
        ],
      ),
  },
  {
    key: 'random_glitch',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['gr', 'gradyan', 0, 40, { tip: 1, c1: '#1d1240', c2: '#05040a' }],
          ['yz', 'yazi', 0, 220, { yazi: 'GLITCH', font: 3, boy: 0.28, anim: 0, renk: '#e8fbff' }],
          ['r1', 'rastgele', 0, 400, { mod: 1, hiz: 6 }],
          ['r2', 'rastgele', 0, 540, { mod: 1, hiz: 3, tohum: 7 }],
          ['kr', 'karistir', 220, 120, { mod: 5, mik: 1 }],
          ['px', 'piksel', 440, 120, { boy: 4 }],
          ['rg', 'rgb', 660, 120, { mik: 0.01 }],
          ['o', 'cikis', 880, 120, {}],
        ],
        [
          ['gr', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'px', 0],
          ['px', 'rg', 0],
          ['rg', 'o', 0],
          ['r1', 'rg', 'gli', 0, 0.9],
          ['r2', 'px', 'boy', 2, 18],
        ],
      ),
  },
  {
    key: 'vhs_title',
    cat: 'efekt',
    g: () =>
      build(
        [
          ['gr', 'gradyan', 0, 40, { tip: 0, c1: '#2b0f3a', c2: '#ff7a59', ang: 90 }],
          ['yz', 'yazi', 0, 230, { yazi: 'KASET\n1987', font: 3, boy: 0.22, anim: 2, golge: 0.6 }],
          ['kr', 'karistir', 220, 120, { mod: 5, mik: 1 }],
          ['an', 'analog', 440, 120, {}],
          ['o', 'cikis', 660, 120, {}],
        ],
        [
          ['gr', 'kr', 0],
          ['yz', 'kr', 1],
          ['kr', 'an', 0],
          ['an', 'o', 0],
        ],
      ),
  },
  /* ---------- yazı ---------- */
  {
    key: 'god_rays',
    cat: 'yazi',
    tags: ['dokun'],
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'IŞIK', font: 3, boy: 0.32, renk: '#fff1d6', anim: 10 }],
          ['d1', 'dokunma', 0, 240, { eksen: 0 }],
          ['d2', 'dokunma', 0, 380, { eksen: 1 }],
          ['hz', 'huzme', 220, 40, { esik: 0.55, guc: 0.9, uzun: 0.45, renk: '#ffcf96' }],
          ['sn', 'sinema', 440, 40, { vin: 0.4, isi: 0.3 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['yz', 'hz', 0],
          ['hz', 'sn', 0],
          ['sn', 'o', 0],
          ['d1', 'hz', 'cx', -1, 1],
          ['d2', 'hz', 'cy', -1, 1],
        ],
      ),
  },
  {
    key: 'liquid_text',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'SIVI', font: 3, boy: 0.34, dolgu: 2, renk: '#4fc1c9', renk2: '#f1faff' }],
          ['ky', 'kaydir', 220, 40, { mik: 0.35, olc: 2, hiz: 0.4 }],
          ['pr', 'parlama', 440, 40, { esik: 0.4, guc: 1 }],
          ['o', 'cikis', 660, 40, { bg: '#04121a' }],
        ],
        [
          ['yz', 'ky', 0],
          ['ky', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'emboss_metal',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['yz', 'yazi', 0, 40, { yazi: 'METAL', font: 3, boy: 0.3, anim: 8 }],
          ['bl', 'bulanik', 220, 40, { rad: 4 }],
          ['kb', 'kabartma', 440, 40, { mod: 1, guc: 10, renkli: 0, par: 1.3, gen: 2 }],
          ['ra', 'renkayar', 660, 40, { ton: 25, doy: 1.2 }],
          ['o', 'cikis', 880, 40, { bg: '#0d0b10' }],
        ],
        [
          ['yz', 'bl', 0],
          ['bl', 'kb', 0],
          ['kb', 'ra', 0],
          ['ra', 'o', 0],
        ],
      ),
  },
  {
    key: 'matte_reveal',
    cat: 'yazi',
    g: () =>
      build(
        [
          ['gz', 'gurultu', 0, 40, { tip: 1, olc: 3, spd: 0.8 }],
          ['rh', 'renkharita', 220, 40, { pal: 3 }],
          ['gr', 'gradyan', 220, 200, { tip: 1, c1: '#1a0b05', c2: '#000000' }],
          ['yz', 'yazi', 0, 330, { yazi: 'ATEŞ', font: 3, boy: 0.4, anim: 4 }],
          ['mk', 'maske', 440, 120, { mod: 1 }],
          ['pr', 'parlama', 660, 120, { esik: 0.4, guc: 1.3 }],
          ['o', 'cikis', 880, 120, {}],
        ],
        [
          ['gz', 'rh', 0],
          ['rh', 'mk', 0],
          ['gr', 'mk', 1],
          ['yz', 'mk', 2],
          ['mk', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  /* ---------- parçacık / bulut ---------- */
  {
    key: 'particle_rays',
    cat: 'parcacik',
    g: () =>
      build(
        [
          [
            'pc',
            'parcacik',
            0,
            40,
            { yayici: 0, emit: 0, oran: 2500, hiz: 0.8, turb: 1.2, renkmod: 4, palet: 1, omur: 2.5 },
          ],
          ['hz', 'huzme', 220, 40, { esik: 0.2, guc: 2, uzun: 0.7, cy: 0 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['pc', 'hz', 0],
          ['hz', 'o', 0],
        ],
      ),
  },
  {
    key: 'lens_galaxy',
    cat: 'bulut',
    g: () =>
      build(
        [
          ['bl', 'bulut', 0, 40, { form: 4, rx: 58, dhiz: 12, renkmod: 3, palet: 0, boyut: 3 }],
          ['mr', 'mercek', 220, 40, { boz: 0.6, kroma: 0.6, vin: 0.3 }],
          ['hz', 'huzme', 440, 40, { esik: 0.45, guc: 1.2, uzun: 0.5, cy: 0 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['bl', 'mr', 0],
          ['mr', 'hz', 0],
          ['hz', 'o', 0],
        ],
      ),
  },
  /* ---------- ses ---------- */
  {
    key: 'spectrum_bars',
    cat: 'ses',
    tags: ['ses'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 300, { kaynak: 1 }],
          ['sp', 'spektrum', 0, 40, { mod: 1, adet: 64 }],
          ['gb', 'geribesleme', 220, 40, { son: 0.8, zoom: 1.02, don: 0, ton: 2, mod: 1 }],
          ['pr', 'parlama', 440, 40, { esik: 0.5, guc: 0.8 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ss', 'sp', 0],
          ['sp', 'gb', 0],
          ['gb', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'spectrum_ring',
    cat: 'ses',
    tags: ['ses'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 300, { kaynak: 1, bant: 1, kaz: 3 }],
          ['sp', 'spektrum', 0, 40, { mod: 2, adet: 96, c1: '#ff4f8b', c2: '#ffd39a' }],
          ['dn', 'donustur', 220, 40, { dhiz: 12 }],
          ['pr', 'parlama', 440, 40, { esik: 0.25, guc: 1.6 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ss', 'sp', 0],
          ['sp', 'dn', 0],
          ['dn', 'pr', 0],
          ['pr', 'o', 0],
          ['ss', 'dn', 'olc', 0.9, 1.25],
        ],
      ),
  },
  {
    key: 'wave_line',
    cat: 'ses',
    tags: ['ses'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 300, { kaynak: 1 }],
          ['sp', 'spektrum', 0, 40, { mod: 3, kaz: 2, c1: '#4fc1c9', c2: '#f1faff' }],
          ['gc', 'gecikme', 220, 40, { mod: 1, yanki: 10, aralik: 2, son: 0.8 }],
          ['pr', 'parlama', 440, 40, { esik: 0.2, guc: 1.5 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['ss', 'sp', 0],
          ['sp', 'gc', 0],
          ['gc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'band_react',
    cat: 'ses',
    tags: ['ses'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 40, { kaynak: 1 }],
          ['fb', 'frekans', 0, 240, { bant: 1, mod: 1, hass: 0.55, son: 0.22 }],
          ['ft', 'frekans', 0, 420, { bant: 6, mod: 0, kaz: 3, birak: 0.4 }],
          ['sp', 'spektrum', 220, 40, { mod: 2, adet: 72, kaz: 1.2, c1: '#4fc1c9', c2: '#ff7a59' }],
          ['sk', 'sekil', 220, 240, { sek: 4, ken: 6, boy: 0.3, renk: '#ffd9a8' }],
          ['kr', 'karistir', 440, 40, { mod: 1, mik: 1 }],
          ['pr', 'parlama', 660, 40, { esik: 0.25, guc: 1.4 }],
          ['o', 'cikis', 880, 40, { bg: '#05040a' }],
        ],
        [
          ['ss', 'fb', 0],
          ['ss', 'ft', 0],
          ['ss', 'sp', 0],
          ['fb', 'sk', 'boy', 0.18, 0.62],
          ['ft', 'sk', 'don', -40, 40],
          ['sp', 'kr', 0],
          ['sk', 'kr', 1],
          ['kr', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  /* ---------- canlı / VJ ---------- */
  {
    key: 'bpm_pulse',
    cat: 'canli',
    g: () =>
      build(
        [
          ['rt', 'ritim', 0, 260, { bpm: 124, mod: 0, son: 0.4 }],
          ['ol', 'ritim', 0, 420, { bpm: 124, mod: 3, olcu: 4 }],
          ['sk', 'sekil', 0, 40, { sek: 2, boy: 0.3, kal: 0.02, renk: '#ffffff' }],
          ['gb', 'geribesleme', 220, 40, { son: 0.9, zoom: 1.04, don: 1.2, ton: 0 }],
          ['rh', 'renkharita', 440, 40, { pal: 0 }],
          ['pr', 'parlama', 660, 40, { esik: 0.3 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['sk', 'gb', 0],
          ['gb', 'rh', 0],
          ['rh', 'pr', 0],
          ['pr', 'o', 0],
          ['rt', 'sk', 'boy', 0.18, 0.42],
          ['rt', 'pr', 'guc', 0.6, 2.4],
          ['ol', 'rh', 'kay', 0, 0.75],
        ],
      ),
  },
  {
    key: 'key_vj',
    cat: 'canli',
    tags: ['klavye'],
    g: () =>
      build(
        [
          ['is', 'isinsahne', 0, 40, { sek: 1, hiz: 1, c1: '#4fc1c9' }],
          ['k1', 'klavye', 0, 260, { tus: '1', mod: 2, birak: 0.3 }],
          ['k2', 'klavye', 0, 400, { tus: '2', mod: 1 }],
          ['k3', 'klavye', 0, 540, { tus: '3', mod: 0 }],
          ['kl', 'kaleydo', 220, 160, { dil: 6, hiz: 0.2 }],
          ['kr', 'karistir', 440, 40, { mod: 0, mik: 0 }],
          ['rg', 'rgb', 660, 40, { mik: 0.004 }],
          ['pr', 'parlama', 880, 40, { esik: 0.4 }],
          ['o', 'cikis', 1100, 40, {}],
        ],
        [
          ['is', 'kl', 0],
          ['is', 'kr', 0],
          ['kl', 'kr', 1],
          ['kr', 'rg', 0],
          ['rg', 'pr', 0],
          ['pr', 'o', 0],
          ['k1', 'pr', 'guc', 0.8, 4],
          ['k2', 'kr', 'mik', 0, 1],
          ['k3', 'rg', 'gli', 0, 1],
        ],
      ),
  },
  {
    key: 'midi_desk',
    cat: 'canli',
    tags: ['midi'],
    g: () =>
      build(
        [
          ['gz', 'gurultu', 0, 40, { tip: 2, olc: 3, spd: 0.4 }],
          ['m1', 'midi', 0, 240, { no: 1 }],
          ['m2', 'midi', 0, 380, { no: 2 }],
          ['m3', 'midi', 0, 520, { no: 3 }],
          ['gb', 'geribesleme', 220, 40, { son: 0.88, ton: 1, mod: 1 }],
          ['kl', 'kaleydo', 440, 40, { dil: 6 }],
          ['rh', 'renkharita', 660, 40, { pal: 0 }],
          ['o', 'cikis', 880, 40, {}],
        ],
        [
          ['gz', 'gb', 0],
          ['gb', 'kl', 0],
          ['kl', 'rh', 0],
          ['rh', 'o', 0],
          ['m1', 'gb', 'zoom', 1, 1.06],
          ['m2', 'kl', 'dil', 3, 16],
          ['m3', 'rh', 'kay', 0, 1],
        ],
      ),
  },
  {
    key: 'ascii_cam',
    cat: 'canli',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['km', 'kamera', 0, 40, {}],
          ['as', 'ascii', 220, 40, { boy: 8, renkli: 0, kon: 1.5 }],
          ['an', 'analog', 440, 40, { egri: 0.2, bant: 0.2 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['km', 'as', 0],
          ['as', 'an', 0],
          ['an', 'o', 0],
        ],
      ),
  },
  {
    key: 'cam_slitscan',
    cat: 'canli',
    tags: ['kamera'],
    g: () =>
      build(
        [
          ['km', 'kamera', 0, 40, {}],
          ['gc', 'gecikme', 220, 40, { mod: 2, yon: 0 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['km', 'gc', 0],
          ['gc', 'o', 0],
        ],
      ),
  },
  {
    key: 'fireworks_show',
    cat: 'parcacik',
    g: () =>
      build(
        [
          ['lf', 'lfo', 0, 40, { dalga: 4, hiz: 2.4 }],
          [
            'pc',
            'parcacik',
            220,
            40,
            {
              yayici: 0,
              emit: 0,
              oran: 2.4,
              ey: -1.3,
              yon: 1,
              yaci: 90,
              yayilim: 14,
              hiz: 2.5,
              hizrast: 0.15,
              omur: 1.3,
              omurrast: 0.25,
              yercek: 0.9,
              surt: 0.35,
              turb: 0,
              sekil: 1,
              boyut: 6,
              opak: 1,
              hb: 0.5,
              boyutrast: 0.2,
              boyutomur: 0,
              opakomur: 1,
              renkmod: 3,
              palet: 1,
              sayi: 0,
              onisit: 0,
              iz: 1,
              izuzun: 14,
              izkal: 0.5,
              izsiv: 0.9,
              altmod: 2,
              altadet: 4,
              althiz: 1.1,
              altmiras: 0.1,
              altomur: 2,
              altboyut: 0.8,
              altrenkmod: 0,
              kmes: 3,
            },
          ],
          ['pr', 'parlama', 440, 40, { esik: 0.15, guc: 1.8, rad: 22 }],
          ['o', 'cikis', 660, 40, { bg: '#04030a' }],
        ],
        [
          ['lf', 'pc', 'ex', -1.2, 1.2],
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'comets',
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
              eboy: 0.6,
              emit: 0,
              oran: 6,
              hiz: 0.35,
              hizrast: 0.5,
              omur: 7,
              omurrast: 0.3,
              turb: 1.4,
              turbolc: 0.8,
              turbhiz: 0.2,
              surt: 0.2,
              sekil: 1,
              boyut: 14,
              opak: 1,
              boyutomur: 3,
              opakomur: 2,
              renkmod: 1,
              renk1: '#fff1d6',
              renk2: '#4fc1c9',
              sayi: 0,
              onisit: 3,
              iz: 1,
              izuzun: 16,
              izaralik: 3,
              izkal: 0.45,
              izsiv: 1,
              altmod: 1,
              altadet: 2,
              altoran: 14,
              althiz: 0.08,
              altmiras: 0,
              altomur: 1.4,
              altboyut: 0.2,
              kyor: 8,
            },
          ],
          ['pr', 'parlama', 220, 40, { esik: 0.3, guc: 1.1, rad: 16 }],
          ['o', 'cikis', 440, 40, { bg: '#03030a' }],
        ],
        [
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
  {
    key: 'flow_lines',
    cat: 'generatif',
    g: () =>
      build(
        [
          [
            'pc',
            'parcacik',
            0,
            40,
            {
              yayici: 2,
              eboy: 1.6,
              emit: 0,
              oran: 1800,
              hiz: 0.05,
              hizrast: 0.3,
              omur: 4,
              omurrast: 0.5,
              turb: 2.2,
              turbolc: 1.1,
              turbhiz: 0.08,
              surt: 1.2,
              sekil: 2,
              boyut: 0.8,
              opakomur: 2,
              renkmod: 3,
              palet: 3,
              sayi: 1,
              onisit: 3,
              iz: 1,
              izuzun: 14,
              izaralik: 2,
              izkal: 1.2,
              izsiv: 0.3,
              kyor: 4,
            },
          ],
          ['o', 'cikis', 220, 40, { bg: '#07060d' }],
        ],
        [['pc', 'o', 0]],
      ),
  },
  {
    key: 'spark_rain',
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
              yayici: 0,
              ex: -1.2,
              ey: 0.5,
              emit: 0,
              oran: 420,
              yon: 1,
              yaci: -20,
              yayilim: 25,
              hiz: 1.6,
              hizrast: 0.5,
              omur: 1.6,
              yercek: 2.2,
              surt: 0.6,
              turb: 0.1,
              zemin: 1,
              zeminy: -0.9,
              sekme: 0.35,
              sekil: 1,
              boyut: 1.6,
              boyutomur: 1,
              opakomur: 1,
              renkmod: 1,
              renk1: '#fff2c4',
              renk2: '#ff5a1f',
              sayi: 0,
              hb: 0.3,
              iz: 1,
              izuzun: 8,
              izkal: 0.6,
              altmod: 1,
              altadet: 2,
              altoran: 18,
              althiz: 0.12,
              altmiras: 0.1,
              altomur: 0.5,
              altboyut: 0.45,
              altrenkmod: 2,
              altrenk: '#ff8a3d',
            },
          ],
          ['pr', 'parlama', 220, 40, { esik: 0.3, guc: 1.2, rad: 14 }],
          ['o', 'cikis', 440, 40, { bg: '#060404' }],
        ],
        [
          ['pc', 'pr', 0],
          ['pr', 'o', 0],
        ],
      ),
  },
];
