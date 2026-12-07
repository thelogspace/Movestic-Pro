import { build, type Template } from './build';

/**
 * MIDI çıkışı ve MIDI saati örnekleri: ilmek başka programları (DAW, ışık masası, synth) sürer ya da
 * onların saatine uyar. Panelde "MIDI aygıtlarını bağla" ile izin verilir.
 */
export const MIDI_TPL: Template[] = [
  {
    key: 'midi_lfo_cc',
    cat: 'canli',
    tags: ['midi'],
    g: () =>
      build(
        [
          ['l1', 'lfo', 0, 240, { hiz: 0.2 }],
          ['l2', 'lfo', 0, 400, { dalga: 1, hiz: 0.07 }],
          ['gr', 'gradyan', 0, 40, { tip: 2, c1: '#1b1446', c2: '#4fc1c9', rep: 2 }],
          ['m1', 'midiout', 220, 240, { tip: 0, kanal: 1, no: 1 }],
          ['m2', 'midiout', 220, 400, { tip: 0, kanal: 1, no: 74 }],
          ['pr', 'parlama', 220, 40, { esik: 0.4, guc: 0.8 }],
          ['o', 'cikis', 440, 40, {}],
        ],
        [
          ['gr', 'pr', 0],
          ['pr', 'o', 0],
          ['l1', 'm1', 'deger', 0, 1],
          ['l2', 'm2', 'deger', 0, 1],
          ['l1', 'gr', 'ang', 0, 360],
          ['l2', 'pr', 'guc', 0.3, 2],
        ],
      ),
  },
  {
    key: 'midi_clock_sync',
    cat: 'canli',
    tags: ['midi'],
    g: () =>
      build(
        [
          ['rt', 'ritim', 0, 260, { senk: 1, mod: 0, son: 0.4 }],
          ['ol', 'ritim', 0, 420, { senk: 1, mod: 3, olcu: 4 }],
          ['sk', 'sekil', 0, 40, { sek: 3, boy: 0.3, kal: 0.02, renk: '#ffffff' }],
          ['gb', 'geribesleme', 220, 40, { son: 0.9, zoom: 1.04, don: 1.2, ton: 0 }],
          ['rh', 'renkharita', 440, 40, { pal: 2 }],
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
    key: 'midi_clock_out',
    cat: 'canli',
    tags: ['midi'],
    g: () =>
      build(
        [
          ['rt', 'ritim', 0, 260, { bpm: 124, mod: 4 }],
          ['re', 'ritim', 0, 420, { bpm: 124, mod: 0, son: 0.3 }],
          ['mo', 'midiout', 220, 260, { tip: 1, kanal: 10, no: 36, hiz: 110, saat: 1, sbpm: 124 }],
          ['sk', 'sekil', 0, 40, { sek: 1, boy: 0.32, renk: '#ff7a59' }],
          ['kd', 'kaleydo', 220, 40, { dil: 8 }],
          ['pr', 'parlama', 440, 40, { esik: 0.35, guc: 1 }],
          ['o', 'cikis', 660, 40, {}],
        ],
        [
          ['sk', 'kd', 0],
          ['kd', 'pr', 0],
          ['pr', 'o', 0],
          ['rt', 'mo', 'deger', 0, 1],
          ['re', 'sk', 'boy', 0.2, 0.45],
          ['re', 'pr', 'guc', 0.5, 2.2],
        ],
      ),
  },
  {
    key: 'midi_audio_notes',
    cat: 'ses',
    tags: ['ses', 'midi'],
    g: () =>
      build(
        [
          ['ss', 'ses', 0, 40, { kaynak: 1 }],
          ['fb', 'frekans', 0, 240, { bant: 1, mod: 1, hass: 0.55, son: 0.22 }],
          ['ft', 'frekans', 0, 420, { bant: 6, mod: 0, kaz: 3, birak: 0.4 }],
          ['mn', 'midiout', 220, 240, { tip: 1, kanal: 10, no: 36, esik: 0.5, hiz: 120 }],
          ['mc', 'midiout', 220, 420, { tip: 0, kanal: 1, no: 74 }],
          ['sp', 'spektrum', 220, 40, { mod: 0, adet: 64, kaz: 1.2, c1: '#4fc1c9', c2: '#ff7a59' }],
          ['pr', 'parlama', 440, 40, { esik: 0.3, guc: 1 }],
          ['o', 'cikis', 660, 40, { bg: '#05040a' }],
        ],
        [
          ['ss', 'fb', 0],
          ['ss', 'ft', 0],
          ['ss', 'sp', 0],
          ['sp', 'pr', 0],
          ['pr', 'o', 0],
          ['fb', 'mn', 'deger', 0, 1],
          ['ft', 'mc', 'deger', 0, 1],
          ['fb', 'pr', 'guc', 0.6, 2.4],
        ],
      ),
  },
];
