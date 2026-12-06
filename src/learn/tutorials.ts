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
  has(type: string): boolean;
  /** a türünden b türüne kablo (k: ayar anahtarı; verilmezse görüntü girişleri). */
  wired(a: string, b: string, k?: string): boolean;
  /** b türünün k ayarına herhangi bir şey bağlı mı. */
  linked(b: string, k: string): boolean;
  /** Modül ekler: after verilirse onun arkasına zincirler, yoksa boş yere koyar. */
  add(type: string, after?: string): void;
  /** Belirli yere modül koyar (bağlamadan). */
  place(type: string, x: number, y: number): void;
  link(a: string, b: string, slot: number | string, lo?: number, hi?: number): void;
  select(type: string | null): void;
  selected(): string | null;
  setP(type: string, k: string, v: number | string): void;
  p(type: string, k: string): unknown;
  picker(after?: string): void;
  pickerOpen(): boolean;
  popOpen(): boolean;
  click(sel: string): void;
  exportOpen(): boolean;
  openExport(): void;
  playing(): boolean;
  togglePlay(): void;
  /** Ses modülü çalıyor mu (çözümleyicisi var mı). */
  listening(type: string): boolean;
}

export interface Step {
  /** Parlayan çerçevenin gösterdiği yer: seçici ya da öğe bulan işlev. Yoksa kart ortada durur. */
  at?: string | (() => Element | null | undefined);
  /** Adım açılınca bir kez çalışır. */
  enter?: () => void;
  /** true olunca adım kendiliğinden geçer. */
  done?: () => boolean;
  /** "Bana göster": eylemi uygulama yapar. */
  show?: () => void;
}

export interface Tutorial {
  key: string;
  /** Kullandığı modül türleri (testte kayıt defteriyle karşılaştırılır). */
  uses: string[];
  steps: (a: TutApi) => Step[];
}

const OUT: TNode = ['o', 'cikis', 520, 60, {}];

export const TUTORIALS: Tutorial[] = [
  {
    key: 'nasil',
    uses: [],
    steps: (a) => {
      let p0 = false;
      return [
        {},
        { at: '#bPlay', enter: () => (p0 = a.playing()), done: () => a.playing() !== p0, show: a.togglePlay },
        { at: '#bPlay', done: () => a.playing() === p0, show: a.togglePlay },
        { at: '#tut .tutb' },
        { at: '#bTpl' },
      ];
    },
  },
  {
    key: 'ilk',
    uses: ['cikis', 'gurultu'],
    steps: (a) => [
      {
        at: '#fab',
        enter: () => a.fresh([OUT], []),
        done: () => a.pickerOpen() || a.has('gurultu'),
        show: () => a.picker(),
      },
      { at: '#pkgrid [data-type="gurultu"]', done: () => a.has('gurultu'), show: () => a.add('gurultu') },
      {
        at: () => a.el('gurultu', '.pout'),
        done: () => a.wired('gurultu', 'cikis'),
        show: () => a.link('gurultu', 'cikis', 0),
      },
      { at: '#vw' },
      { at: () => a.el('cikis') },
    ],
  },
  {
    key: 'baglanti',
    uses: ['gurultu', 'renkharita', 'lfo', 'geometri', 'render', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('renkharita', '.pin'),
        enter: () =>
          a.fresh(
            [
              ['gr', 'gurultu', 40, 60, {}],
              ['rh', 'renkharita', 280, 60, { pal: 2 }],
              ['lf', 'lfo', 40, 300, { hiz: 0.15 }],
              ['ge', 'geometri', 40, 470, {}],
              ['rn', 'render', 280, 470, {}],
              OUT,
            ],
            [
              ['gr', 'rh', 0],
              ['rh', 'o', 0],
              ['ge', 'rn', 0],
            ],
          ),
      },
      { at: () => a.el('geometri', '.pout') },
      { at: () => a.el('lfo', '.pout') },
      {
        at: () => a.el('lfo', '.pout'),
        done: () => a.wired('lfo', 'gurultu', '*'),
        show: () => a.link('lfo', 'gurultu', 'olc', 2, 9),
      },
      { at: () => a.el('gurultu', '.pp') ?? a.el('gurultu') },
      { at: '#wg' },
    ],
  },
  {
    key: 'ayar',
    uses: ['gurultu', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('gurultu'),
        enter: () => a.fresh([['gr', 'gurultu', 200, 60, {}], OUT], [['gr', 'o', 0]]),
        done: () => a.selected() === 'gurultu',
        show: () => a.select('gurultu'),
      },
      {
        at: '#panel .row[data-k="olc"]',
        enter: () => a.select('gurultu'),
        done: () => Number(a.p('gurultu', 'olc')) !== 4,
        show: () => a.setP('gurultu', 'olc', 10),
      },
      {
        at: '#panel .row[data-k="tip"]',
        done: () => Number(a.p('gurultu', 'tip') ?? 0) !== 0,
        show: () => a.setP('gurultu', 'tip', 2),
      },
      { at: '#panel .row[data-k="olc"] output' },
      { at: '#panel [data-act="defaults"]' },
      { at: '#panel [data-act="view"]' },
    ],
  },
  {
    key: 'canlandir',
    uses: ['sekil', 'lfo', 'cikis'],
    steps: (a) => [
      {
        at: '#panel .row[data-k="boy"] [data-act="link"]',
        enter: () => {
          a.fresh([['sk', 'sekil', 200, 60, { sek: 2 }], OUT], [['sk', 'o', 0]]);
          a.select('sekil');
        },
        done: () => a.popOpen() || a.linked('sekil', 'boy'),
        show: () => a.click('#panel .row[data-k="boy"] [data-act="link"]'),
      },
      {
        at: '#pop',
        done: () => a.linked('sekil', 'boy'),
        show: () => {
          a.place('lfo', 0, 300);
          a.link('lfo', 'sekil', 'boy', 0.2, 0.9);
          a.select('sekil');
        },
      },
      { at: '#panel .row[data-k="boy"] .lk2' },
      { at: () => a.el('lfo') ?? a.el('sekil', '.pp') },
      { at: '#vw' },
    ],
  },
  {
    key: 'zincir',
    uses: ['sekil', 'parlama', 'geribesleme', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('sekil', '.chain'),
        enter: () => {
          a.fresh([['sk', 'sekil', 60, 60, { sek: 1, cizgi: 1, don: 20 }], OUT], [['sk', 'o', 0]]);
          a.select('sekil');
        },
        done: () => a.pickerOpen() || a.has('parlama'),
        show: () => a.picker('sekil'),
      },
      { at: '#pkgrid [data-type="parlama"]', done: () => a.has('parlama'), show: () => a.add('parlama', 'sekil') },
      {
        at: () => a.el('parlama', '.chain') ?? a.el('parlama'),
        done: () => a.has('geribesleme'),
        show: () => a.add('geribesleme', 'parlama'),
      },
      { at: '#vw' },
      { at: () => a.el('parlama') },
    ],
  },
  {
    key: 'ses',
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
              ['kr', 'karistir', 280, 60, { mod: 1, mik: 1 }],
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
        at: () => a.el('sekil'),
        done: () => a.linked('sekil', 'boy'),
        show: () => {
          a.place('frekans', 20, 520);
          a.setP('frekans', 'mod', 1);
          a.link('ses', 'frekans', 0);
          a.link('frekans', 'sekil', 'boy', 0.25, 0.75);
        },
      },
      { at: () => a.el('frekans') ?? a.el('ses') },
      { at: '#bExport' },
    ],
  },
  {
    key: 'parcacik',
    uses: ['parcacik', 'cikis'],
    steps: (a) => [
      {
        at: () => a.el('parcacik'),
        enter: () => {
          a.fresh([['pc', 'parcacik', 200, 60, {}], OUT], [['pc', 'o', 0]]);
          a.select('parcacik');
        },
      },
      {
        at: '#panel details[data-g="iz"]',
        enter: () => a.select('parcacik'),
        done: () => Number(a.p('parcacik', 'iz')) === 1,
        show: () => a.setP('parcacik', 'iz', 1),
      },
      {
        at: '#panel details[data-g="alt"]',
        done: () => Number(a.p('parcacik', 'altmod')) === 2,
        show: () => a.setP('parcacik', 'altmod', 2),
      },
      { at: '#vw' },
      { at: '#bTpl' },
    ],
  },
  {
    key: 'canli',
    uses: ['klavye', 'midi', 'ritim'],
    steps: () => [{ at: '#vFs' }, { at: '#vOut' }, { at: '#vRec' }, { at: '#fab' }, { at: '#tcode' }],
  },
  {
    key: 'kaydet',
    uses: [],
    steps: (a) => [
      { at: '#bMenu' },
      { at: '#bExport', done: a.exportOpen, show: a.openExport },
      { at: '#exp [data-k="mode"]' },
      { at: '#exp [data-k="q"]' },
      { at: '#exp .expbody' },
    ],
  },
];

/** Öğren ekranındaki hazır sahneler (galeride küçük görseli olanlardan). */
export const FEATURED = ['kinetic', 'fireworks', 'gyroid', 'cloud_image'] as const;
