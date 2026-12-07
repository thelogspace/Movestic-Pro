import { build, type Template } from './build';

/**
 * Seri (Arduino) örnekleri: karttaki düğme, potansiyometre ve sensörler görüntüyü sürer; ilmek de karta
 * değer gönderir (LED parlaklığı, servo açısı). Panelde "Karta bağlan" ile kapı seçilir.
 */
export const SERIAL_TPL: Template[] = [
  {
    key: 'serial_pot',
    cat: 'canli',
    tags: ['seri'],
    g: () =>
      build(
        [
          ['sr', 'seri', 0, 240, { sutun: 1, alt: 0, ust: 1023, yum: 0.3 }],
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
          ['sr', 'sk', 'boy', 0.08, 0.6],
          ['sr', 'rh', 'kay', 0, 1],
        ],
      ),
  },
  {
    key: 'serial_two_sensors',
    cat: 'canli',
    tags: ['seri'],
    g: () =>
      build(
        [
          ['s1', 'seri', 0, 240, { sutun: 1, alt: 0, ust: 1023, yum: 0.4 }],
          ['s2', 'seri', 0, 400, { sutun: 2, alt: 0, ust: 1023, yum: 0.4 }],
          ['pc', 'parcacik', 0, 40, { oran: 2500, eboy: 0.06 }],
          ['gb', 'geribesleme', 220, 40, { son: 0.86, zoom: 1.01, don: 0, ton: 1, mod: 1 }],
          ['pr', 'parlama', 440, 40, { esik: 0.35, guc: 1 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['pc', 'gb', 0],
          ['gb', 'pr', 0],
          ['pr', 'o', 0],
          ['s1', 'pc', 'ex', -1.4, 1.4],
          ['s2', 'pc', 'turb', 0.05, 0.9],
        ],
      ),
  },
  {
    key: 'serial_led_music',
    cat: 'ses',
    tags: ['ses', 'seri'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 40, { kaynak: 1 }],
          ['fb', 'frekans', 0, 240, { bant: 1, mod: 1, hass: 0.55, son: 0.22 }],
          ['sr', 'seri', 220, 240, { yon: 1, olcek: 255 }],
          ['sp', 'spektrum', 220, 40, { mod: 2, adet: 72, kaz: 1.2, c1: '#ff7a59', c2: '#ffd9a8' }],
          ['pr', 'parlama', 440, 40, { esik: 0.3, guc: 1 }],
          ['o', 'cikis', 660, 40, { bg: '#05040a' }],
        ],
        [
          ['ss', 'fb', 0],
          ['ss', 'sp', 0],
          ['sp', 'pr', 0],
          ['pr', 'o', 0],
          ['fb', 'sr', 'deger', 0, 1],
          ['fb', 'pr', 'guc', 0.6, 2.4],
        ],
      ),
  },
  {
    key: 'serial_track_servo',
    cat: 'takip',
    tags: ['kamera', 'seri'],
    g: () =>
      build(
        [
          ['k', 'kamera', 0, 40, {}],
          ['t', 'takip', 220, 40, { tip: 2, gor: 2, yum: 0.6 }],
          ['vx', 'takipv', 220, 220, { veri: 0 }],
          ['sr', 'seri', 440, 220, { yon: 1, olcek: 180 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['k', 't', 0],
          ['t', 'vx', 0],
          ['t', 'o', 0],
          ['vx', 'sr', 'deger', 0, 1],
        ],
      ),
  },
];
