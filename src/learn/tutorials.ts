import type { TNode, TWire } from '../templates/build';

/**
 * Eğitimler video değil, koddur: her adım ekranda bir yeri gösterir, bir koşulu bekler
 * ve istenirse işi kendisi yapar ("Bana göster"). Metinler i18n'de: learn.tut.<key>.steps[i].
 * Uygulamaya dokunan her şey TutApi üzerinden geçer; böylece eğitimler testte sahte API ile de doğrulanır.
 */
export interface TutApi {
  /** Eğitim için yeni sahne kurar (motor önceki projeyi saklar, sonda geri yüklemeyi önerir). */
  fresh(nodes: TNode[], wires: TWire[]): void;
  /** Türdeki ilk modülün kutusu ya da içindeki bir öğe. */
  el(type: string, sub?: string): Element | null;
  q(sel: string): Element | null;
  /** Seçici görünür bir öğe bulursa onu, yoksa null. */
  vis(sel: string): Element | null;
  has(type: string): boolean;
  count(type: string): number;
  /** a türünden b türüne kablo: k sayıysa o giriş, metinse o ayar, '*' herhangi biri, verilmezse herhangi bir giriş. */
  wired(a: string, b: string, k?: string | number): boolean;
  /** b türünün k ayarına herhangi bir şey bağlı mı. */
  linked(b: string, k: string): boolean;
  /** Modül ekler: after verilirse onun arkasına zincirler, yoksa boş yere koyar. */
  add(type: string, after?: string): void;
  /** Belirli yere modül koyar (bağlamadan). */
  place(type: string, x: number, y: number): void;
  link(a: string, b: string, slot: number | string, lo?: number, hi?: number): void;
  select(type: string | null): void;
  selected(): string | null;
  /** Ayar türü: 'num' | 'sel' | 'bool' | 'col' | 'text'…; bilinmiyorsa null. */
  kind(type: string, k: string): string | null;
  setP(type: string, k: string, v: number | string): void;
  p(type: string, k: string): unknown;
  picker(after?: string): void;
  pickerOpen(): boolean;
  popOpen(): boolean;
  click(sel: string): void;
  /** Öğeyi işaretçiyle sürükler (önizlemedeki tutamaçlar için "Bana göster"). */
  drag(sel: string, dx: number, dy: number): void;
  exportOpen(): boolean;
  openExport(): void;
  playing(): boolean;
  /** oynatma hızı (yavaş çekim); verilirse ayarlar */
  rate(r?: number): number;
  /** bir kare ileri / geri */
  stepFrame(dir: 1 | -1): void;
  /** Sahne hafızası: dolu yuva sayısı, çubuk açık mı, aç, kaydet, çağır. */
  cues(): number;
  cuesOpen(): boolean;
  openCues(): void;
  saveCue(i: number): void;
  recallCue(i: number): void;
  togglePlay(): void;
  /** Ses modülü çalıyor mu (çözümleyicisi var mı). */
  listening(type: string): boolean;
  /** Zaman çizelgesi: ayarın anahtar sayısı, zamanı oku / taşı, o anki zamana anahtar yaz. */
  keys(type: string, k: string): number;
  time(t?: number): number;
  addKey(type: string, k: string, v: number): void;
  /** Bileşenler: sayı, seçme kipi, seçme kipinde modül seçili mi / seç-bırak, açık bileşen var mı. */
  comps(): number;
  picking(): boolean;
  picked(type: string): boolean;
  pickToggle(type: string): void;
  compOpen(): boolean;
  /** son bileşeni seçer */
  selectComp(): void;
  /** türün k ayarı bileşen panelinde mi; yayımla */
  pubbed(type: string, k: string): boolean;
  pub(type: string, k: string): void;
  /** kütüphanedeki bileşen sayısı */
  libComps(): number;
  /** cihaz eşleme penceresi açık mı */
  rtcOpen(): boolean;
}

export interface Step {
  /** Parlayan çerçevenin gösterdiği yer: seçici ya da öğe bulan işlev. Yoksa kart köşede durur. */
  at?: string | (() => Element | null | undefined);
  /** Adım açılınca bir kez çalışır. */
  enter?: () => void;
  /** true olunca adım kendiliğinden geçer. */
  done?: () => boolean;
  /** "Bana göster": eylemi uygulama yapar. */
  show?: () => void;
}

export type Level = 'temel' | 'proje';

export interface Tutorial {
  key: string;
  level: Level;
  /** Kullandığı modül türleri (testte kayıt defteriyle karşılaştırılır). */
  uses: string[];
  steps: (a: TutApi) => Step[];
  /** Bileşenleri öğretir (bileşen yardımında listelenir). */
  comp?: boolean;
}

/* ---------- adım kalıpları ---------- */

/** Modül ekle: önce + düğmesini (ya da zincir +'sını), seçici açılınca doğru kutucuğu gösterir. */
export function addStep(a: TutApi, type: string, after?: string): Step {
  let c0 = 0;
  return {
    at: () =>
      a.pickerOpen()
        ? a.q(`#pkgrid [data-type="${type}"]`)
        : after
          ? (a.el(after, '.chain') ?? a.el(after))
          : (a.vis('#fab') ?? a.q('#bTpl')),
    enter: () => {
      c0 = a.count(type);
      if (after) a.select(after);
    },
    done: () => a.count(type) > c0,
    show: () => a.add(type, after),
  };
}

/**
 * Ayarı değiştir: seçenek / aç-kapa ayarlarında tam değeri, kaydırıcılarda herhangi bir değişikliği bekler.
 * Ayar kapalı bir grubun içindeyse motor grubun başlığını gösterir.
 */
export function setStep(a: TutApi, type: string, k: string, v: number | string): Step {
  let v0: unknown;
  const exact = () => {
    const kd = a.kind(type, k);
    return kd === 'sel' || kd === 'bool';
  };
  return {
    at: () => (a.selected() === type ? a.q(`#panel .row[data-k="${k}"]`) : a.el(type)),
    enter: () => {
      a.select(type);
      v0 = a.p(type, k);
    },
    done: () => (exact() ? Number(a.p(type, k)) === Number(v) : a.p(type, k) !== v0),
    show: () => a.setP(type, k, v),
  };
}

/** Bağla: kaynağın çıkışını gösterir. slot sayıysa görüntü / sayı girişi, metinse ayar (lo..hi aralığıyla). */
export function linkStep(a: TutApi, src: string, dst: string, slot: number | string, lo?: number, hi?: number): Step {
  return {
    at: () => a.el(src, '.pout') ?? a.el(src),
    done: () => a.wired(src, dst, slot),
    show: () => a.link(src, dst, slot, lo, hi),
  };
}

/** Adımdan önce eğitim sahnesini kurar (adımın kendi hazırlığı da çalışır). */
export function withScene(scene: () => void, s: Step): Step {
  return {
    ...s,
    enter: () => {
      scene();
      s.enter?.();
    },
  };
}

/** Sadece göster: açıklama adımı. */
const look = (at?: Step['at']): Step => ({ at });

const OUT: TNode = ['o', 'cikis', 560, 60, {}];

/* ---------- temel eğitimler ---------- */
const BASIC: Tutorial[] = [
  {
    key: 'nasil',
    level: 'temel',
    uses: [],
    steps: (a) => {
      let p0 = false;
      return [
        look(),
        { at: '#bPlay', enter: () => (p0 = a.playing()), done: () => a.playing() !== p0, show: a.togglePlay },
        { at: '#bPlay', done: () => a.playing() === p0, show: a.togglePlay },
        look('#tut .tutb'),
        look('#tut [data-act="auto"]'),
        look('#bTpl'),
      ];
    },
  },
  {
    key: 'ilk',
    level: 'temel',
    uses: ['cikis', 'gurultu'],
    steps: (a) => [
      {
        at: () => a.vis('#fab'),
        enter: () => a.fresh([OUT], []),
        done: () => a.pickerOpen() || a.has('gurultu'),
        show: () => a.picker(),
      },
      { at: '#pkgrid [data-type="gurultu"]', done: () => a.has('gurultu'), show: () => a.add('gurultu') },
      linkStep(a, 'gurultu', 'cikis', 0),
      look('#vw'),
      look(() => a.el('cikis')),
    ],
  },
  {
    key: 'baglanti',
    level: 'temel',
    uses: ['gurultu', 'renkharita', 'lfo', 'geometri', 'render', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('renkharita', '.pin'),
        enter: () =>
          a.fresh(
            [
              ['gr', 'gurultu', 40, 60, {}],
              ['rh', 'renkharita', 290, 60, { pal: 2 }],
              ['lf', 'lfo', 40, 300, { hiz: 0.15 }],
              ['ge', 'geometri', 40, 470, {}],
              ['rn', 'render', 290, 470, {}],
              OUT,
            ],
            [
              ['gr', 'rh', 0],
              ['rh', 'o', 0],
              ['ge', 'rn', 0],
            ],
          ),
      },
      look(() => a.el('geometri', '.pout')),
      look(() => a.el('lfo', '.pout')),
      {
        at: () => (a.popOpen() ? a.q('#pop') : a.el('lfo', '.pout')),
        done: () => a.wired('lfo', 'gurultu', '*'),
        show: () => a.link('lfo', 'gurultu', 'olc', 2, 9),
      },
      look(() => a.el('gurultu', '.pp') ?? a.el('gurultu')),
      look('#wg'),
    ],
  },
  {
    key: 'ayar',
    level: 'temel',
    uses: ['gurultu', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('gurultu'),
        enter: () => {
          a.fresh([['gr', 'gurultu', 220, 60, {}], OUT], [['gr', 'o', 0]]);
          a.select(null);
        },
        done: () => a.selected() === 'gurultu',
        show: () => a.select('gurultu'),
      },
      setStep(a, 'gurultu', 'olc', 10),
      setStep(a, 'gurultu', 'tip', 2),
      look('#panel .row[data-k="olc"] output'),
      look('#panel [data-act="defaults"]'),
      look('#panel [data-act="view"]'),
    ],
  },
  {
    key: 'canlandir',
    level: 'temel',
    uses: ['sekil', 'lfo', 'cikis'],
    steps: (a) => [
      {
        at: '#panel .row[data-k="boy"] [data-act="link"]',
        enter: () => {
          a.fresh([['sk', 'sekil', 220, 60, { sek: 2 }], OUT], [['sk', 'o', 0]]);
          a.select('sekil');
        },
        done: () => a.popOpen() || a.linked('sekil', 'boy'),
        show: () => a.click('#panel .row[data-k="boy"] [data-act="link"]'),
      },
      {
        at: () => a.q('#pop') ?? a.q('#panel .row[data-k="boy"]'),
        done: () => a.linked('sekil', 'boy'),
        show: () => {
          if (!a.has('lfo')) a.place('lfo', 0, 300);
          a.link('lfo', 'sekil', 'boy', 0.2, 0.9);
        },
      },
      // LFO menüden eklenince seçim LFO'ya geçer: aralık satırı şeklin panelinde
      { at: '#panel .row[data-k="boy"] .lk2', enter: () => a.select('sekil') },
      { at: () => a.el('lfo') ?? a.el('sekil', '.pp'), enter: () => a.select('lfo') },
      look('#vw'),
    ],
  },
  {
    key: 'zincir',
    level: 'temel',
    uses: ['sekil', 'parlama', 'geribesleme', 'cikis'],
    steps: (a) => [
      {
        ...withScene(
          () => a.fresh([['sk', 'sekil', 60, 60, { sek: 1, cizgi: 1, don: 20 }], OUT], [['sk', 'o', 0]]),
          addStep(a, 'parlama', 'sekil'),
        ),
        done: () => a.pickerOpen() || a.has('parlama'),
        show: () => a.picker('sekil'),
      },
      { at: '#pkgrid [data-type="parlama"]', done: () => a.has('parlama'), show: () => a.add('parlama', 'sekil') },
      addStep(a, 'geribesleme', 'parlama'),
      look('#vw'),
      look(() => a.el('parlama')),
    ],
  },
  {
    key: 'ses',
    level: 'temel',
    uses: ['ses', 'spektrum', 'sekil', 'karistir', 'frekans', 'cikis'],
    steps: (a) => [
      {
        at: '#panel [data-act="act"]',
        enter: () => {
          a.fresh(
            [
              ['ss', 'ses', 20, 330, {}],
              ['sk', 'sekil', 20, 60, { sek: 0, renk: '#ffd9a8' }],
              ['sp', 'spektrum', 260, 330, { mod: 2 }],
              ['kr', 'karistir', 300, 60, { mod: 1, mik: 1 }],
              OUT,
            ],
            [
              ['sk', 'kr', 0],
              ['sp', 'kr', 1],
              ['kr', 'o', 0],
            ],
          );
          a.select('ses');
        },
        done: () => a.listening('ses'),
        show: () => a.click('#panel [data-act="act"]'),
      },
      {
        at: () => a.el('spektrum', '.pin'),
        done: () => a.wired('ses', 'spektrum'),
        show: () => a.link('ses', 'spektrum', 0),
      },
      {
        at: () =>
          a.popOpen()
            ? a.q('#pop')
            : a.selected() === 'sekil'
              ? a.q('#panel .row[data-k="boy"] [data-act="link"]')
              : a.el('sekil'),
        done: () => a.linked('sekil', 'boy'),
        show: () => {
          if (!a.has('frekans')) a.place('frekans', 20, 540);
          a.link('ses', 'frekans', 0);
          a.link('frekans', 'sekil', 'boy', 0.25, 0.75);
        },
      },
      setStep(a, 'frekans', 'mod', 1),
      look('#bExport'),
    ],
  },
  {
    key: 'parcacik',
    level: 'temel',
    uses: ['parcacik', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('parcacik'),
        enter: () => {
          a.fresh([['pc', 'parcacik', 220, 60, {}], OUT], [['pc', 'o', 0]]);
          a.select('parcacik');
        },
      },
      setStep(a, 'parcacik', 'iz', 1),
      setStep(a, 'parcacik', 'altmod', 2),
      look('#vw'),
      setStep(a, 'parcacik', 'hazir', 2),
      setStep(a, 'parcacik', 'sis', 0.6),
      look('#bTpl'),
    ],
  },
  {
    key: 'renk',
    level: 'temel',
    uses: ['fraktal', 'seviye', 'renkteker', 'lut', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['fr', 'fraktal', 60, 60, { hiz: 0.3 }], OUT], [['fr', 'o', 0]]),
        addStep(a, 'seviye', 'fraktal'),
      ),
      setStep(a, 'seviye', 'gsiyah', 0.18),
      setStep(a, 'seviye', 'gam', 1.3),
      addStep(a, 'renkteker', 'seviye'),
      setStep(a, 'renkteker', 'golgeg', 0.6),
      addStep(a, 'lut', 'renkteker'),
      setStep(a, 'lut', 'gorunum', 6),
      look('#vw'),
    ],
  },
  {
    key: 'malzeme',
    level: 'temel',
    uses: ['yazi', 'malzeme', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['yz', 'yazi', 60, 60, { yazi: 'ilmek' }], OUT], [['yz', 'o', 0]]),
        addStep(a, 'malzeme', 'yazi'),
      ),
      setStep(a, 'malzeme', 'mal', 1),
      setStep(a, 'malzeme', 'pah', 12),
      setStep(a, 'malzeme', 'hiz', 0.5),
      setStep(a, 'malzeme', 'mal', 6),
      look('#vw'),
    ],
  },
  {
    key: 'canli',
    level: 'temel',
    uses: ['klavye', 'midi', 'ritim'],
    steps: (a) => [
      look('#vFs'),
      look(() => a.vis('#vOut') ?? a.q('#bMenu')),
      look(() => a.vis('#vRec') ?? a.vis('#bExport')),
      look(() => a.vis('#fab') ?? a.q('#bMenu')),
      look(() => a.vis('#tcode') ?? a.q('#bPlay')),
    ],
  },
  {
    key: 'kaydet',
    level: 'temel',
    uses: [],
    steps: (a) => [
      look('#bMenu'),
      { at: '#bExport', done: a.exportOpen, show: a.openExport },
      look('#exp [data-k="mode"]'),
      look('#exp [data-k="q"]'),
      look('#exp .expbody'),
    ],
  },
  {
    key: 'telefon',
    level: 'temel',
    uses: ['uzak', 'cikis'],
    steps: (a) => [
      withScene(() => a.fresh([OUT], []), addStep(a, 'uzak')),
      linkStep(a, 'uzak', 'cikis', 0),
      {
        at: () => (a.selected() === 'uzak' ? a.q('#panel .row[data-k="esle"] [data-act="act"]') : a.el('uzak')),
        enter: () => a.select('uzak'),
        done: () => a.rtcOpen(),
        show: () => {
          a.select('uzak');
          a.click('#panel .row[data-k="esle"] [data-act="act"]');
        },
      },
      look(() => a.q('#rtc .rtcqr') ?? a.q('#rtc .rtcbody')),
      look(() => a.q('#rtc .rtccam')),
      {
        at: () => a.q('#rtc [data-act="close"]'),
        done: () => !a.rtcOpen(),
        show: () => a.click('#rtc [data-act="close"]'),
      },
    ],
  },
];

/* ---------- proje eğitimleri: sıfırdan karmaşık sahne kurar ---------- */
const PROJECT: Tutorial[] = [
  {
    key: 'p_fisek',
    level: 'proje',
    uses: ['parcacik', 'parlama', 'geribesleme', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['pc', 'parcacik', 60, 60, { hiz: 0.6 }], OUT], [['pc', 'o', 0]]),
        setStep(a, 'parcacik', 'emit', 1),
      ),
      setStep(a, 'parcacik', 'hiz', 2.4),
      setStep(a, 'parcacik', 'yercek', -0.7),
      setStep(a, 'parcacik', 'surt', 1.2),
      setStep(a, 'parcacik', 'renkmod', 3),
      setStep(a, 'parcacik', 'iz', 1),
      setStep(a, 'parcacik', 'altmod', 2),
      addStep(a, 'parlama', 'parcacik'),
      addStep(a, 'geribesleme', 'parlama'),
      setStep(a, 'geribesleme', 'son', 0.8),
      look('#vw'),
    ],
  },
  {
    key: 'p_kinetik',
    level: 'proje',
    uses: ['yazi', 'geribesleme', 'parlama', 'sinema', 'lfo', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['yz', 'yazi', 60, 60, { yazi: 'ilmek' }], OUT], [['yz', 'o', 0]]),
        setStep(a, 'yazi', 'yazi', 'MERHABA'),
      ),
      setStep(a, 'yazi', 'anim', 9),
      setStep(a, 'yazi', 'sira', 4),
      setStep(a, 'yazi', 'dolgu', 1),
      addStep(a, 'geribesleme', 'yazi'),
      setStep(a, 'geribesleme', 'zoom', 1.03),
      addStep(a, 'parlama', 'geribesleme'),
      addStep(a, 'lfo'),
      linkStep(a, 'lfo', 'yazi', 'dalga', 0, 0.6),
      addStep(a, 'sinema', 'parlama'),
      look('#vw'),
    ],
  },
  {
    key: 'p_galaksi',
    level: 'proje',
    uses: ['bulut', 'lfo', 'parlama', 'mercek', 'cikis'],
    steps: (a) => [
      withScene(() => a.fresh([['bl', 'bulut', 60, 60, {}], OUT], [['bl', 'o', 0]]), setStep(a, 'bulut', 'form', 4)),
      setStep(a, 'bulut', 'renkmod', 3),
      setStep(a, 'bulut', 'dhiz', 14),
      setStep(a, 'bulut', 'fgen', 0.45),
      setStep(a, 'bulut', 'kyuk', 38),
      addStep(a, 'lfo'),
      linkStep(a, 'lfo', 'bulut', 'kmes', 2.2, 5),
      addStep(a, 'parlama', 'bulut'),
      addStep(a, 'mercek', 'parlama'),
      look('#vw'),
    ],
  },
  {
    key: 'p_yazidan',
    level: 'proje',
    uses: ['yazi', 'parcacik', 'lfo', 'parlama', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [
              ['yz', 'yazi', 20, 60, { yazi: 'ilmek', anim: 0, boy: 0.4 }],
              ['pc', 'parcacik', 300, 60, { oran: 6000 }],
              OUT,
            ],
            [['pc', 'o', 0]],
          ),
        linkStep(a, 'yazi', 'parcacik', 0),
      ),
      setStep(a, 'parcacik', 'yayici', 5),
      setStep(a, 'parcacik', 'renkmod', 5),
      setStep(a, 'parcacik', 'turb', 2.2),
      linkStep(a, 'yazi', 'parcacik', 2),
      setStep(a, 'parcacik', 'hedef', 4),
      addStep(a, 'lfo'),
      linkStep(a, 'lfo', 'parcacik', 'hedef', 0, 6),
      addStep(a, 'parlama', 'parcacik'),
      look('#vw'),
    ],
  },
  {
    key: 'p_muzik',
    level: 'proje',
    uses: ['ses', 'frekans', 'parcacik', 'geribesleme', 'renkharita', 'parlama', 'cikis'],
    steps: (a) => [
      {
        at: '#panel [data-act="act"]',
        enter: () => {
          a.fresh(
            [
              ['ss', 'ses', 20, 380, {}],
              ['pc', 'parcacik', 60, 60, { yayici: 3, hiz: 1.2, oran: 400, renkmod: 4 }],
              OUT,
            ],
            [['pc', 'o', 0]],
          );
          a.select('ses');
        },
        done: () => a.listening('ses'),
        show: () => a.click('#panel [data-act="act"]'),
      },
      addStep(a, 'frekans'),
      linkStep(a, 'ses', 'frekans', 0),
      setStep(a, 'frekans', 'mod', 1),
      linkStep(a, 'frekans', 'parcacik', 'oran', 300, 12000),
      addStep(a, 'geribesleme', 'parcacik'),
      addStep(a, 'renkharita', 'geribesleme'),
      linkStep(a, 'frekans', 'renkharita', 'kay', 0, 0.5),
      addStep(a, 'parlama', 'renkharita'),
      look('#vw'),
    ],
  },
  {
    key: 'p_vj',
    level: 'proje',
    uses: ['isinsahne', 'fraktal', 'karistir', 'kaydirici', 'kaleydo', 'ritim', 'klavye', 'rgb', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('karistir'),
        enter: () =>
          a.fresh(
            [
              ['is', 'isinsahne', 20, 40, {}],
              ['fr', 'fraktal', 20, 260, { hiz: 0.4 }],
              ['kr', 'karistir', 300, 150, { mod: 3 }],
              OUT,
            ],
            [
              ['is', 'kr', 0],
              ['fr', 'kr', 1],
              ['kr', 'o', 0],
            ],
          ),
      },
      addStep(a, 'kaydirici'),
      linkStep(a, 'kaydirici', 'karistir', 'mik', 0, 1),
      addStep(a, 'kaleydo', 'karistir'),
      addStep(a, 'ritim'),
      linkStep(a, 'ritim', 'kaleydo', 'zoom', 1, 1.5),
      addStep(a, 'klavye'),
      linkStep(a, 'klavye', 'isinsahne', 'hiz', 1.2, 6),
      addStep(a, 'rgb', 'kaleydo'),
      look('#vFs'),
    ],
  },
  {
    key: 'p_krom',
    level: 'proje',
    uses: ['yazi', 'malzeme', 'normalharita', 'prizma', 'parlama', 'pozlama', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['yz', 'yazi', 40, 60, { yazi: 'KROM' }], OUT], [['yz', 'o', 0]]),
        addStep(a, 'malzeme', 'yazi'),
      ),
      setStep(a, 'malzeme', 'pah', 14),
      addStep(a, 'normalharita'),
      linkStep(a, 'yazi', 'normalharita', 0),
      setStep(a, 'normalharita', 'yay', 6),
      linkStep(a, 'normalharita', 'malzeme', 1),
      setStep(a, 'malzeme', 'nharita', 1),
      addStep(a, 'prizma', 'malzeme'),
      addStep(a, 'parlama', 'prizma'),
      addStep(a, 'pozlama', 'parlama'),
      setStep(a, 'pozlama', 'esle', 2),
      look('#vw'),
    ],
  },
  {
    key: 'p_anahtar',
    level: 'proje',
    uses: ['isinsahne', 'fraktal', 'gurultu', 'anahtar', 'ritim', 'biriktir', 'gradharita', 'lut', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('anahtar'),
        enter: () =>
          a.fresh(
            [
              ['is', 'isinsahne', 20, 20, {}],
              ['fr', 'fraktal', 20, 220, { hiz: 0.4 }],
              ['gr', 'gurultu', 20, 420, {}],
              ['an', 'anahtar', 300, 200, {}],
              OUT,
            ],
            [
              ['is', 'an', 0],
              ['fr', 'an', 1],
              ['gr', 'an', 2],
              ['an', 'o', 0],
            ],
          ),
      },
      setStep(a, 'anahtar', 'secim', 1),
      addStep(a, 'ritim'),
      addStep(a, 'biriktir'),
      linkStep(a, 'ritim', 'biriktir', 0),
      linkStep(a, 'biriktir', 'anahtar', 'secim', 0, 3),
      setStep(a, 'anahtar', 'gecis', 0.8),
      addStep(a, 'gradharita', 'anahtar'),
      setStep(a, 'gradharita', 'adet', 2),
      addStep(a, 'lut', 'gradharita'),
      look('#vw'),
    ],
  },
  {
    key: 'p_akis',
    level: 'proje',
    uses: ['parcacik', 'geometri', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['pc', 'parcacik', 300, 60, {}], OUT], [['pc', 'o', 0]]),
        setStep(a, 'parcacik', 'hazir', 13),
      ),
      setStep(a, 'parcacik', 'akis', 4),
      addStep(a, 'geometri'),
      setStep(a, 'geometri', 'sek', 2),
      linkStep(a, 'geometri', 'parcacik', 3),
      setStep(a, 'parcacik', 'yayici', 9),
      setStep(a, 'parcacik', 'modelboy', 1.8),
      setStep(a, 'parcacik', 'renkorta', 0.6),
      setStep(a, 'parcacik', 'pgolge', 0.8),
      look('#vw'),
    ],
  },
  {
    key: 'p_projeksiyon',
    level: 'proje',
    uses: ['desen', 'kose', 'glsl', 'cikis'],
    steps: (a) => [
      withScene(() => a.fresh([['ds', 'desen', 20, 60, {}], OUT], [['ds', 'o', 0]]), addStep(a, 'kose', 'desen')),
      setStep(a, 'kose', 'izgara', 1),
      setStep(a, 'kose', 'k4x', 0.15),
      setStep(a, 'kose', 'k3y', 0.82),
      addStep(a, 'glsl', 'desen'),
      setStep(a, 'glsl', 'a', 0.8),
      {
        at: () => a.vis('#cues') ?? a.q('#bMenu'),
        done: () => a.cuesOpen(),
        show: () => a.openCues(),
      },
      { at: '#cues [data-slot="0"]', done: () => a.cues() >= 1, show: () => a.saveCue(0) },
      setStep(a, 'glsl', 'b', 1),
      { at: '#cues [data-slot="1"]', done: () => a.cues() >= 2, show: () => a.saveCue(1) },
      {
        at: '#cues [data-slot="0"]',
        done: () => Number(a.p('glsl', 'b')) < 0.55,
        show: () => a.recallCue(0),
      },
      look('#vw'),
    ],
  },
  {
    key: 'p_mapping',
    level: 'proje',
    uses: ['geometri', 'render', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [
              ['g', 'geometri', 20, 60, { sek: 0, dhiz: 0, renk: '#ffffff', boy: 1.5 }],
              ['r', 'render', 260, 60, { arka: '#000000', yor: 0, aci: 30, yuk: 22, mes: 4.6 }],
              OUT,
            ],
            [
              ['g', 'r', 0],
              ['r', 'o', 0],
            ],
          ),
        setStep(a, 'render', 'kam', 1),
      ),
      {
        at: () => a.q('#panel .row[data-k="kalibre"] button') ?? a.el('render'),
        enter: () => a.select('render'),
        done: () => !!a.vis('#calib'),
        show: () => a.click('#panel .row[data-k="kalibre"] button'),
      },
      {
        at: '#calib g[data-vi]',
        done: () => String(a.p('render', 'pins') ?? '') !== '',
        show: () => a.drag('#calib g[data-vi]', 24, -14),
      },
      look('#calib .cinfo'),
      { at: '#calib .cdone', done: () => !a.vis('#calib'), show: () => a.click('#calib .cdone') },
      setStep(a, 'render', 'mfx', 7),
      setStep(a, 'render', 'mkar', 1),
      setStep(a, 'render', 'mfx', 1),
      look('#vw'),
    ],
  },
  {
    key: 'p_takip',
    level: 'proje',
    uses: ['sekil', 'donustur', 'lfo', 'takip', 'takipv', 'parcacik', 'karistir', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [
              ['s', 'sekil', 20, 40, { sek: 0, boy: 0.22 }],
              ['l', 'lfo', 20, 220, { hiz: 0.15 }],
              ['d', 'donustur', 220, 40, {}],
              ['t', 'takip', 420, 40, {}],
              ['p', 'parcacik', 420, 260, { oran: 1500, eboy: 0.08 }],
              ['m', 'karistir', 620, 40, { mod: 1, mik: 1 }],
              ['o', 'cikis', 820, 40, {}],
            ],
            [
              ['s', 'd', 0],
              ['l', 'd', 'px', -0.6, 0.6],
              ['d', 't', 0],
              ['t', 'm', 0],
              ['p', 'm', 1],
              ['m', 'o', 0],
            ],
          ),
        look(() => a.el('takip')),
      ),
      setStep(a, 'takip', 'gor', 2),
      {
        at: () => a.vis('#fab'),
        // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
        enter: () => a.select(null),
        done: () => a.has('takipv'),
        show: () => a.place('takipv', 420, 440),
      },
      linkStep(a, 'takip', 'takipv', 0),
      linkStep(a, 'takipv', 'parcacik', 'ex', -1.6, 1.6),
      setStep(a, 'takip', 'yum', 0.8),
      look('#vw'),
    ],
  },
  {
    key: 'p_kavisli',
    level: 'proje',
    uses: ['testdesen', 'izgarab', 'cokmaske', 'cikis'],
    steps: (a) => {
      let w0: unknown;
      let m0: unknown;
      return [
        withScene(
          () => a.fresh([['td', 'testdesen', 20, 60, { tip: 2, hucre: 6 }], OUT], [['td', 'o', 0]]),
          addStep(a, 'izgarab', 'testdesen'),
        ),
        {
          at: '#ptsed circle.pt[data-i="4"]',
          enter: () => {
            a.select('izgarab');
            w0 = a.p('izgarab', 'pts');
          },
          done: () => a.p('izgarab', 'pts') !== w0,
          show: () => a.drag('#ptsed circle.pt[data-i="4"]', 30, -20),
        },
        setStep(a, 'izgarab', 'nok', 1),
        setStep(a, 'izgarab', 'hsag', 0.15),
        addStep(a, 'cokmaske', 'izgarab'),
        {
          at: '#ptsed circle.mid[data-mid="0"]',
          enter: () => {
            a.select('cokmaske');
            m0 = a.p('cokmaske', 'pts');
          },
          done: () => a.p('cokmaske', 'pts') !== m0,
          show: () => a.drag('#ptsed circle.mid[data-mid="0"]', 0, 30),
        },
        setStep(a, 'cokmaske', 'yum', 0.02),
        look('#vw'),
      ];
    },
  },
  {
    key: 'p_coklu',
    level: 'proje',
    uses: ['testdesen', 'bolme', 'cikis'],
    steps: (a) => [
      withScene(
        () => a.fresh([['td', 'testdesen', 20, 60, { tip: 2, hucre: 6 }], OUT], [['td', 'o', 0]]),
        addStep(a, 'bolme', 'testdesen'),
      ),
      setStep(a, 'bolme', 'bolgeler', 1),
      {
        at: () => a.vis('#fab'),
        // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
        enter: () => a.select(null),
        done: () => a.count('cikis') >= 2,
        show: () => a.place('cikis', 560, 300),
      },
      {
        at: () => a.vis('#fab'),
        // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
        enter: () => a.select(null),
        done: () => a.count('bolme') >= 2,
        show: () => a.place('bolme', 300, 300),
      },
      linkStep(a, 'testdesen', 'bolme#2', 0),
      linkStep(a, 'bolme#2', 'cikis#2', 0),
      setStep(a, 'bolme#2', 'sira', 2),
      {
        at: () => (a.selected() === 'cikis#2' ? a.q('#panel .row[data-k="gonder"]') : a.el('cikis#2')),
        enter: () => a.select('cikis#2'),
        done: () => a.popOpen(),
        show: () => a.click('#panel .row[data-k="gonder"] button'),
      },
      look(),
    ],
  },
  {
    key: 'p_zaman',
    level: 'proje',
    uses: ['yazi', 'parlama', 'cikis'],
    steps: (a): Step[] => {
      let t0 = 0;
      return [
        {
          at: () => (a.selected() === 'yazi' ? a.q('#panel .row[data-k="boy"] [data-act="key"]') : a.el('yazi')),
          enter: () => {
            a.fresh(
              [
                ['y', 'yazi', 20, 60, { yazi: 'ilmek', font: 3, boy: 0.12 }],
                ['pr', 'parlama', 290, 60, { esik: 0.35, rad: 14, guc: 0.8 }],
                OUT,
              ],
              [
                ['y', 'pr', 0],
                ['pr', 'o', 0],
              ],
            );
            if (a.playing()) a.togglePlay();
            a.time(0);
            a.select('yazi');
          },
          done: () => a.keys('yazi', 'boy') >= 1,
          show: () => a.addKey('yazi', 'boy', 0.12),
        },
        {
          at: () => a.vis('#panel .tlmini input') ?? a.vis('#tl .tlr'),
          done: () => a.time() >= 1.5,
          show: () => a.time(3),
        },
        {
          at: () => a.q('#panel .row[data-k="boy"] input') ?? a.el('yazi'),
          enter: () => a.select('yazi'),
          done: () => a.keys('yazi', 'boy') >= 2,
          show: () => a.addKey('yazi', 'boy', 0.4),
        },
        look('#tl'),
        {
          at: '#tl .kf[data-i="0"]',
          // telefonda ayar sayfası şeridi örter: seçim kalkınca sayfa kapanır
          enter: () => a.select(null),
          done: () => a.popOpen(),
          show: () => a.drag('#tl .kf[data-i="0"]', 0, 0),
        },
        setStep(a, 'yazi', 'zaman', 2),
        {
          at: () => a.q('#panel .row[data-k="ilerleme"] [data-act="key"]') ?? a.el('yazi'),
          enter: () => a.select('yazi'),
          done: () => a.keys('yazi', 'ilerleme') >= 1,
          show: () => a.addKey('yazi', 'ilerleme', 1),
        },
        {
          at: () => a.vis('#panel .tlmini input') ?? a.vis('#tl .tlr'),
          enter: () => a.select('yazi'),
          done: () => a.keys('yazi', 'ilerleme') >= 2,
          show: () => {
            a.time(0);
            a.addKey('yazi', 'ilerleme', 0);
          },
        },
        {
          at: () => a.vis('#tl [data-act="play"]') ?? a.q('#bPlay'),
          enter: () => {
            a.select(null); // telefonda ayar sayfası kapanır, şerit görünür
            if (a.playing()) a.togglePlay();
          },
          done: () => a.playing(),
          show: () => a.togglePlay(),
        },
        {
          // yavaş çekim: zaman, anahtar kareler ve simülasyonlar birlikte yavaşlar
          at: () => a.vis('#tl [data-act="rate"]') ?? a.q('#tl'),
          done: () => a.rate() < 1,
          show: () => void a.rate(0.25),
        },
        {
          // kare kare: duraklatıp bir kare ilerle
          at: () => a.vis('#tl [data-act="fwd"]') ?? a.q('#tl'),
          enter: () => {
            t0 = a.time();
          },
          done: () => !a.playing() && Math.abs(a.time() - t0) > 0.01,
          show: () => a.stepFrame(1),
        },
        {
          at: '#tl',
          enter: () => {
            a.rate(1); // eğitimden sonra normal hız
          },
        },
      ];
    },
  },
  {
    key: 'p_isik',
    level: 'proje',
    uses: ['geometri', 'render', 'lfo', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [
              ['g', 'geometri', 20, 60, { sek: 1, kopya: 6, diz: 1, yay: 3.2, boy: 0.8, cesit: 0.7, dhiz: 0 }],
              ['r', 'render', 290, 60, { gol: 5, mes: 7.5, yor: 8, yuk: 24 }],
              OUT,
            ],
            [
              ['g', 'r', 0],
              ['r', 'o', 0],
            ],
          ),
        setStep(a, 'render', 'golge', 1),
      ),
      setStep(a, 'render', 'zemin', 1),
      setStep(a, 'render', 'isik', -60),
      setStep(a, 'render', 'iyuk', 14),
      setStep(a, 'render', 'gyum', 0.8),
      setStep(a, 'render', 'dguc', 0.5),
      setStep(a, 'render', 'nguc', 3),
      {
        at: () => a.vis('#fab'),
        // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
        enter: () => a.select(null),
        done: () => a.has('lfo'),
        show: () => a.place('lfo', 20, 300),
      },
      linkStep(a, 'lfo', 'render', 'nx', -2.4, 2.4),
      setStep(a, 'render', 'zemin', 2),
      look('#vw'),
    ],
  },
  {
    key: 'p_bukucu',
    level: 'proje',
    uses: ['geometri', 'bukucu', 'render', 'lfo', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [
              ['g', 'geometri', 20, 60, { sek: 1, boy: 1.4, dhiz: 10, renk: '#d9dde6' }],
              ['r', 'render', 290, 60, { gol: 5, metal: 0.9, purus: 0.15, mes: 5.2, yuk: 16, golge: 1, zemin: 1 }],
              OUT,
            ],
            [
              ['g', 'r', 0],
              ['r', 'o', 0],
            ],
          ),
        addStep(a, 'bukucu', 'geometri'),
      ),
      setStep(a, 'bukucu', 'gur', 0.35),
      setStep(a, 'bukucu', 'golc', 3.5),
      setStep(a, 'bukucu', 'sis', 0.12),
      setStep(a, 'geometri', 'sek', 0),
      setStep(a, 'bukucu', 'gur', 0),
      setStep(a, 'bukucu', 'burk', 200),
      setStep(a, 'bukucu', 'pat', 0.8),
      setStep(a, 'bukucu', 'kucul', 0.5),
      {
        at: () => a.vis('#fab'),
        // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
        enter: () => a.select(null),
        done: () => a.has('lfo'),
        show: () => a.place('lfo', 20, 300),
      },
      linkStep(a, 'lfo', 'bukucu', 'pat', 0, 1.2),
      look('#vw'),
    ],
  },
  {
    key: 'p_midiout',
    level: 'proje',
    uses: ['lfo', 'gradyan', 'midiout', 'ritim', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [['l', 'lfo', 20, 240, { hiz: 0.25 }], ['g', 'gradyan', 20, 60, { tip: 2, rep: 2 }], OUT],
            [
              ['g', 'o', 0],
              ['l', 'g', 'ang', 0, 360],
            ],
          ),
        {
          at: () => a.vis('#fab'),
          // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
          enter: () => a.select(null),
          done: () => a.has('midiout'),
          show: () => a.place('midiout', 290, 240),
        },
      ),
      linkStep(a, 'lfo', 'midiout', 'deger', 0, 1),
      setStep(a, 'midiout', 'no', 74),
      {
        at: () => (a.selected() === 'midiout' ? a.q('#panel .row[data-k="bagla"]') : a.el('midiout')),
        enter: () => a.select('midiout'),
      },
      setStep(a, 'midiout', 'tip', 1),
      setStep(a, 'midiout', 'esik', 0.8),
      setStep(a, 'midiout', 'saat', 1),
      setStep(a, 'midiout', 'sbpm', 128),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.has('ritim'),
        show: () => a.place('ritim', 290, 420),
      },
      setStep(a, 'ritim', 'senk', 1),
      look('#vw'),
    ],
  },
  {
    key: 'p_seri',
    level: 'proje',
    uses: ['sekil', 'seri', 'lfo', 'cikis'],
    steps: (a) => [
      withScene(() => a.fresh([['s', 'sekil', 20, 60, { sek: 3, boy: 0.3 }], OUT], [['s', 'o', 0]]), {
        at: () => a.vis('#fab'),
        // telefonda ayar sayfası açıkken + düğmesi gizli: seçim kalkınca sayfa kapanır
        enter: () => a.select(null),
        done: () => a.has('seri'),
        show: () => a.place('seri', 20, 260),
      }),
      {
        at: () => (a.selected() === 'seri' ? a.q('#panel .row[data-k="bagla"]') : a.el('seri')),
        enter: () => a.select('seri'),
      },
      setStep(a, 'seri', 'baud', 0),
      setStep(a, 'seri', 'sutun', 2),
      setStep(a, 'seri', 'ust', 800),
      linkStep(a, 'seri', 'sekil', 'boy', 0.08, 0.6),
      setStep(a, 'seri', 'yum', 0.5),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.count('seri') >= 2,
        show: () => a.place('seri', 290, 260),
      },
      setStep(a, 'seri#2', 'yon', 1),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.has('lfo'),
        show: () => a.place('lfo', 290, 420),
      },
      linkStep(a, 'lfo', 'seri#2', 'deger', 0, 1),
      look('#vw'),
    ],
  },
  {
    key: 'p_ag',
    level: 'proje',
    uses: ['gurultu', 'renkharita', 'osc', 'lfo', 'artnet', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [['n', 'gurultu', 20, 60, { olc: 2.5, spd: 0.4, tip: 1 }], ['r', 'renkharita', 290, 60, { pal: 0 }], OUT],
            [
              ['n', 'r', 0],
              ['r', 'o', 0],
            ],
          ),
        {
          at: () => a.vis('#fab'),
          enter: () => a.select(null),
          done: () => a.has('osc'),
          show: () => a.place('osc', 20, 280),
        },
      ),
      {
        at: () => (a.selected() === 'osc' ? a.q('#panel .row[data-k="kopru"]') : a.el('osc')),
        enter: () => a.select('osc'),
      },
      setStep(a, 'osc', 'kapi', 9000),
      {
        at: () => (a.selected() === 'osc' ? a.q('#panel .row[data-k="ogren"]') : a.el('osc')),
        enter: () => a.select('osc'),
      },
      linkStep(a, 'osc', 'renkharita', 'kay', 0, 1),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.count('osc') >= 2,
        show: () => a.place('osc', 290, 280),
      },
      setStep(a, 'osc#2', 'yon', 1),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.has('lfo'),
        show: () => a.place('lfo', 290, 450),
      },
      linkStep(a, 'lfo', 'osc#2', 'deger', 0, 1),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.has('artnet'),
        show: () => a.place('artnet', 560, 260),
      },
      linkStep(a, 'renkharita', 'artnet', 0),
      setStep(a, 'artnet', 'satir', 1),
      setStep(a, 'artnet', 'sira', 1),
      look(() => a.el('artnet')),
      look('#vw'),
    ],
  },
  {
    key: 'p_dmx',
    level: 'proje',
    uses: ['gradyan', 'yazi', 'karistir', 'parlama', 'dmxal', 'cikis'],
    steps: (a) => [
      withScene(
        () =>
          a.fresh(
            [
              ['g', 'gradyan', 20, 40, { tip: 1, c1: '#3b1a6b', c2: '#05040a', spd: 0.1 }],
              ['y', 'yazi', 20, 200, { yazi: 'DMX', boy: 0.3 }],
              ['k', 'karistir', 290, 100, {}],
              ['p', 'parlama', 560, 100, { esik: 0.3 }],
              ['o', 'cikis', 830, 100, {}],
            ],
            [
              ['g', 'k', 0],
              ['y', 'k', 1],
              ['k', 'p', 0],
              ['p', 'o', 0],
            ],
          ),
        {
          at: () => a.vis('#fab'),
          enter: () => a.select(null),
          done: () => a.has('dmxal'),
          show: () => a.place('dmxal', 290, 330),
        },
      ),
      {
        at: () => (a.selected() === 'dmxal' ? a.q('#panel .row[data-k="kopru"]') : a.el('dmxal')),
        enter: () => a.select('dmxal'),
      },
      setStep(a, 'dmxal', 'proto', 1),
      setStep(a, 'dmxal', 'kanal', 5),
      linkStep(a, 'dmxal', 'parlama', 'guc', 0, 4),
      {
        at: () => a.vis('#fab'),
        enter: () => a.select(null),
        done: () => a.count('dmxal') >= 2,
        show: () => a.place('dmxal', 290, 500),
      },
      setStep(a, 'dmxal#2', 'proto', 1),
      linkStep(a, 'dmxal#2', 'yazi', 'boy', 0.1, 0.6),
      {
        at: () => (a.selected() === 'dmxal#2' ? a.q('#panel .row[data-k="ince"]') : a.el('dmxal#2')),
        enter: () => a.select('dmxal#2'),
      },
      look('#vw'),
    ],
  },
];

/** Bileşen: modülleri tek kutuda topla, ayarlarını seç, kütüphaneye kaydet. */
const COMP_TUT: Tutorial = {
  key: 'p_bilesen',
  level: 'proje',
  comp: true,
  uses: ['desen', 'kaleydo', 'geribesleme', 'cikis'],
  steps: (a): Step[] => {
    let v0: unknown;
    let s0: unknown;
    let l0 = 0;
    return [
      {
        at: () => (a.selected() === 'geribesleme' ? a.q('#panel [data-act="mkcomp"]') : a.el('geribesleme')),
        enter: () => {
          a.fresh(
            [
              ['ds', 'desen', 20, 60, { tip: 2, sik: 7, kal: 0.35, spd: 0.4, c1: '#ff4fd8', c2: '#120626' }],
              ['kl', 'kaleydo', 250, 60, { dil: 6, hiz: 0.15 }],
              ['fb', 'geribesleme', 480, 60, { son: 0.9, zoom: 1.012, don: 0.6, ton: 2 }],
              ['o', 'cikis', 710, 60, {}],
            ],
            [
              ['ds', 'kl', 0],
              ['kl', 'fb', 0],
              ['fb', 'o', 0],
            ],
          );
          a.select('geribesleme');
        },
        done: () => a.picking() || a.comps() > 0,
        show: () => {
          a.select('geribesleme');
          a.click('#panel [data-act="mkcomp"]');
        },
      },
      {
        at: () => a.el('desen'),
        done: () => !a.picking() || !a.picked('desen'),
        show: () => a.pickToggle('desen'),
      },
      {
        at: () => a.q('#cpbar [data-cp="ok"]'),
        done: () => a.comps() > 0,
        show: () => a.click('#cpbar [data-cp="ok"]'),
      },
      {
        at: () => a.q('#panel details.cpp'),
        enter: () => a.selectComp(),
        done: () => a.pubbed('kaleydo', 'dil') && a.pubbed('kaleydo', 'hiz') && a.pubbed('geribesleme', 'son'),
        show: () => {
          a.pub('kaleydo', 'dil');
          a.pub('kaleydo', 'hiz');
          a.pub('geribesleme', 'son');
        },
      },
      {
        at: () => a.q('#panel .cpub .row[data-k="dil"]'),
        enter: () => {
          a.selectComp();
          v0 = a.p('kaleydo', 'dil');
        },
        done: () => a.p('kaleydo', 'dil') !== v0,
        show: () => a.setP('kaleydo', 'dil', 12),
      },
      {
        at: () => a.q('#panel .cpub .row[data-k="son"]'),
        enter: () => {
          s0 = a.p('geribesleme', 'son');
        },
        done: () => a.p('geribesleme', 'son') !== s0,
        show: () => a.setP('geribesleme', 'son', 0.97),
      },
      {
        at: () => a.q('#panel [data-act="copen"]'),
        enter: () => a.selectComp(),
        done: () => a.compOpen(),
        show: () => a.click('#panel [data-act="copen"]'),
      },
      {
        at: () => a.vis('.cframe .cfh'),
        done: () => !a.compOpen(),
        show: () => a.click('.cframe .cexp'),
      },
      {
        at: () => a.q('#panel [data-act="csave"]'),
        enter: () => {
          a.selectComp();
          l0 = a.libComps();
        },
        done: () => a.libComps() > l0,
        show: () => a.click('#panel [data-act="csave"]'),
      },
      {
        at: () => (a.pickerOpen() ? a.q('#pktabs [data-cat="comp"]') : a.vis('#fab')),
        enter: () => a.select(null),
        done: () => !!a.vis('#pkgrid [data-bcomp]'),
        show: () => {
          if (!a.pickerOpen()) a.picker();
          a.click('#pktabs [data-cat="comp"]');
        },
      },
    ];
  },
};

export const TUTORIALS: Tutorial[] = [...BASIC, ...PROJECT, COMP_TUT];

/** Öğren ekranındaki hazır sahneler (galeride küçük görseli olanlardan). */
export const FEATURED = ['map_cube_edges', 'kinetic', 'fireworks', 'cloud_image'] as const;
