import { setRate, stepFrame } from '../live/transport';
import { $, esc, hiddenBottom, sideSheet, sideSheetW } from '../core/dom';
import { cuesOpen, recallCue, saveCue, toggleCues } from '../live/cues';
import { keyFromSlider, seekTo, toggleKey } from '../live/timeline';
import { trackId } from '../live/anim';
import { tlTime } from '../graph/evaluate';
import { t, tl } from '../core/i18n';
import { G, IDX, RT, S, invalidate } from '../core/state';
import { ui } from '../core/bus';
import { LS } from '../core/storage';
import { analyserOf } from '../core/audio-bus';
import { defOf } from '../graph/defs';
import { addNode, connect } from '../graph/model';
import { commit } from '../graph/history';
import { serialize, type ProjectFile } from '../graph/project';
import { build } from '../templates/build';
import { loadProject } from '../templates/templates';
import { closePicker, openPicker, pickerOpen } from '../editor/picker';
import { closePop, popOpen } from '../editor/popover';
import { createFrom } from '../editor/actions';
import { centerOn } from '../editor/node-view';
import { IC } from '../editor/icons';
import { exportOpen, openExport } from '../export/export-dialog';
import { TUTORIALS, type Step, type TutApi, type Tutorial } from './tutorials';
import { picking, pickedIds, togglePick } from '../editor/comp-pick';
import { compById, compOf, togglePub } from '../graph/comps';
import { libComps } from '../library/comp-lib';
import { rtcOpen } from '../net/rtc-ui';

/**
 * Eğitim motoru. Uygulamayı kilitlemez: kart ve parlayan çerçeve üstte durur, tıklamalar alttaki
 * arayüze geçer. Adım koşulu sağlanınca kendiliğinden ilerler; "Bana göster" eylemi uygulamaya yaptırır;
 * "Otomatik" bütün eğitimi video gibi kendisi oynatır (kayıt yok, hepsi kod).
 */
const DONE_KEY = 'ilmek.learn';
/** Eğitim öncesi proje: sekme kapanırsa da kaybolmasın diye diske de yazılır. */
const SNAP_KEY = 'ilmek.learn.snap';
const TICK_MS = 150;

export function finishedSet(): Set<string> {
  try {
    const v = JSON.parse(LS.get(DONE_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? v.map(String) : []);
  } catch {
    return new Set();
  }
}
function markDone(key: string): void {
  const s = finishedSet();
  s.add(key);
  LS.set(DONE_KEY, JSON.stringify([...s]));
}

/* ---------- uygulama köprüsü ---------- */
/** Tür belirteci: "bolme" o türün ilk modülü, "bolme#2" ikincisi (çoklu çıkış eğitimi için). */
const specOf = (spec: string): [string, number] => {
  const [type = '', k] = spec.split('#');
  return [type, Math.max(1, Number(k) || 1) - 1];
};
const first = (spec: string) => {
  const [type, i] = specOf(spec);
  return G.nodes.filter((n) => n.type === type)[i];
};
const typeOf = (id: string) => IDX.byId.get(id)?.type;
const isSpec = (id: string, spec: string) => (spec.includes('#') ? first(spec)?.id === id : typeOf(id) === spec);
const visible = (el: Element | null): Element | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
};

const API: TutApi = {
  fresh(nodes, wires) {
    keepSnapshot();
    ui.select(null);
    S.time = 0;
    loadProject({ ...build(nodes, wires), name: cur ? t(`learn.tut.${cur.tp.key}.title`) : '' });
  },
  el(type, sub) {
    const n = first(type);
    const el = n ? RT.get(n.id)?.el : null;
    if (!el) return null;
    return sub ? el.querySelector(sub) : el;
  },
  q: (sel) => document.querySelector(sel),
  vis: (sel) => visible(document.querySelector(sel)),
  has: (type) => !!first(type),
  count: (type) => G.nodes.filter((n) => n.type === specOf(type)[0]).length,
  wired: (a, b, k) =>
    G.wires.some(
      (w) =>
        isSpec(w.a, a) &&
        isSpec(w.b, b) &&
        (k === '*'
          ? true
          : k === undefined
            ? w.k == null
            : typeof k === 'number'
              ? w.k == null && (w.i ?? 0) === k
              : w.k === k),
    ),
  linked: (b, k) => G.wires.some((w) => w.k === k && isSpec(w.b, b)),
  add(type, after) {
    closePicker();
    const src = after ? first(after) : undefined;
    createFrom(type, src ? { mode: 'chain', src: src.id } : { mode: 'free' });
  },
  place(type, x, y) {
    addNode(type, x, y);
    commit();
  },
  link(a, b, slot, lo, hi) {
    const na = first(a);
    const nb = first(b);
    if (na && nb && connect(na.id, nb.id, slot, lo, hi)) {
      commit();
      ui.renderPanel();
    }
  },
  select(type) {
    const n = type ? first(type) : null;
    if ((n?.id ?? null) !== S.sel) ui.select(n ? n.id : null);
  },
  selected() {
    const type = S.sel ? typeOf(S.sel) : undefined;
    if (!type) return null;
    const i = G.nodes.filter((n) => n.type === type).findIndex((n) => n.id === S.sel);
    return i > 0 ? `${type}#${i + 1}` : type;
  },
  kind(type, k) {
    const p = T(specOf(type)[0])?.ps.find((x) => 'k' in x && x.k === k);
    return p?.t ?? null;
  },
  setP(type, k, v) {
    const n = first(type);
    if (!n) return;
    n.p[k] = v;
    const rt = RT.get(n.id);
    const kd = API.kind(type, k);
    if (rt && (kd === 'sel' || kd === 'bool')) defOf(n.type).onParam?.(n, rt, k);
    commit();
    invalidate();
    ui.renderPanel();
  },
  p: (type, k) => first(type)?.p[k],
  picker(after) {
    const src = after ? first(after) : undefined;
    openPicker(src ? { mode: 'chain', src: src.id } : { mode: 'free' });
  },
  pickerOpen,
  popOpen,
  click(sel) {
    document.querySelector<HTMLElement>(sel)?.click();
  },
  drag(sel, dx, dy) {
    const el = document.querySelector(sel);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const ev = (type: string, k: number) =>
      new PointerEvent(type, {
        bubbles: true,
        clientX: x + dx * k,
        clientY: y + dy * k,
        pointerId: 1,
        isPrimary: true,
      });
    el.dispatchEvent(ev('pointerdown', 0));
    for (let i = 1; i <= 6; i++) el.dispatchEvent(ev('pointermove', i / 6));
    el.dispatchEvent(ev('pointerup', 1));
  },
  exportOpen,
  openExport,
  cues: () => G.cues.filter(Boolean).length,
  cuesOpen,
  openCues: () => toggleCues(true),
  saveCue,
  recallCue,
  playing: () => S.playing,
  rate(r) {
    if (r !== undefined) setRate(r);
    return S.rate;
  },
  stepFrame,
  togglePlay() {
    S.playing = !S.playing;
    ui.updPlay();
    invalidate();
  },
  listening(type) {
    const n = first(type);
    return !!n && !!analyserOf(n.id);
  },
  keys(type, k) {
    const n = first(type);
    return n ? (G.anim.tracks[trackId(n.id, k)]?.length ?? 0) : 0;
  },
  time(tt) {
    if (tt !== undefined) seekTo(tt);
    return tlTime();
  },
  addKey(type, k, v) {
    const n = first(type);
    if (!n) return;
    n.p[k] = v;
    if (!keyFromSlider(n, k, v)) toggleKey(n, k);
    else commit();
    invalidate();
    ui.renderPanel();
  },
  comps: () => G.comps.length,
  picking,
  picked: (type) => {
    const n = first(type);
    return !!n && pickedIds().includes(n.id);
  },
  pickToggle(type) {
    const n = first(type);
    if (n) togglePick(n.id);
  },
  compOpen: () => G.comps.some((c) => c.open),
  selectComp() {
    const c = G.comps.at(-1);
    if (c && S.sel !== c.id) ui.select(c.id);
  },
  pubbed: (type, k) => G.comps.some((c) => c.pub.some((p) => p.k === k && isSpec(p.n, type))),
  pub(type, k) {
    const n = first(type);
    const c = n && compOf(n.id);
    if (!n || !c || c.pub.some((p) => p.n === n.id && p.k === k)) return;
    togglePub(c, n.id, k);
    commit();
    ui.renderPanel();
  },
  libComps: () => libComps().length,
  rtcOpen,
};
function T(type: string) {
  try {
    return defOf(type);
  } catch {
    return null;
  }
}

/* ---------- durum ---------- */
interface Run {
  tp: Tutorial;
  steps: Step[];
  i: number;
  snap: ProjectFile | null;
  timer: number;
  adv: number;
  end: boolean;
  /** koşul en az bir kez sağlanmamış olmalı: geri gelinen tamamlanmış adım kendiliğinden geçmez */
  armed: boolean;
  /** otomatik oynatma */
  auto: boolean;
  autoT: number;
  /** bu adımda görünür alana getirilen hedef */
  shown: Element | null;
  /** "Bana göster" sürüyor: çift dokunuşta eylem iki kez yapılmasın. */
  demo: boolean;
  /** Hedef bir kez tam görünür oldu: artık kullanıcı kaydırırsa geri çekilmez. */
  seen: boolean;
}
let cur: Run | null = null;

/** Eğitim sahne kurmadan önce kullanıcının projesini saklar (bir kez; ardışık eğitimlerde ilki korunur). */
function keepSnapshot(): void {
  if (cur && !cur.snap) {
    cur.snap = serialize();
    LS.set(SNAP_KEY, JSON.stringify(cur.snap));
  }
}
function dropSnapshot(): void {
  LS.set(SNAP_KEY, '');
}
function restoreSnapshot(snap: ProjectFile): void {
  dropSnapshot();
  ui.select(null);
  loadProject(snap);
}

export const tutorialOn = (): boolean => !!cur;
let onBack: () => void = () => {};
/** Kartın "Öğren'e dön" düğmesi (Öğren ekranı kaydeder). */
export function setLearnReturn(fn: () => void): void {
  onBack = fn;
}

const box = () => $('#tut');
const card = () => $('#tut .tutcard');

/** Adımın hedefi; kapalı bir ayar grubundaysa grubun başlığı. */
function target(s: Step | undefined): Element | null {
  if (!s?.at) return null;
  try {
    const el = typeof s.at === 'string' ? document.querySelector(s.at) : s.at();
    if (!el) return null;
    // panelin "Daha fazla ayar" bölümü yalnız sadelik içindir: eğitim oradaki bir ayarı gösterirken açılır
    const more = el.closest<HTMLDetailsElement>('details.pmore');
    if (more && !more.open) more.open = true;
    const d = el.closest('details');
    if (d && !d.open && el.tagName !== 'DETAILS') return visible(d.querySelector('summary'));
    return visible(el);
  } catch {
    return null;
  }
}

/** Hedef görünür alanın dışındaysa oraya getirir (modülse düğüm alanını kaydırır, değilse kaydırma kutusunu). */
function reveal(el: Element): void {
  const r = el.getBoundingClientRect();
  const nd = el.closest<HTMLElement>('.nd, .cframe');
  if (nd) {
    const g = $('#graph').getBoundingClientRect();
    const open = document.body.classList.contains('sheet');
    const side = open && sideSheet();
    const sheet = open && !side ? innerHeight * 0.5 : innerHeight;
    const right = side ? innerWidth - sideSheetW() : g.right;
    if (r.left < g.left || r.right > right || r.top < g.top || r.bottom > Math.min(g.bottom, sheet)) {
      // bileşen kutusu ya da çerçevesi: ilk üyesine göre ortalanır
      const n = IDX.byId.get(nd.dataset.id ?? compById(nd.dataset.comp)?.nodes[0] ?? '');
      if (n) centerOn(n);
    }
    return;
  }
  if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
}

/** carry: bir önceki eğitimden geçiliyor; ilk saklanan proje ve otomatik oynatma korunur. */
export function startTutorial(key: string, carry = false): void {
  const tp = TUTORIALS.find((x) => x.key === key);
  if (!tp) return;
  const keepSnap = carry ? (cur?.snap ?? null) : null;
  const auto = carry && !!cur?.auto;
  if (cur) stopTutorial(false, !!keepSnap);
  $('#tips').hidden = true;
  closePop();
  cur = {
    tp,
    steps: tp.steps(API),
    i: -1,
    snap: keepSnap,
    timer: 0,
    adv: 0,
    end: false,
    armed: false,
    auto,
    autoT: 0,
    shown: null,
    demo: false,
    seen: false,
  };
  if (keepSnap) LS.set(SNAP_KEY, JSON.stringify(keepSnap));
  box().hidden = false;
  go(0);
  cur.timer = window.setInterval(tick, TICK_MS);
}

export function stopTutorial(offerRestore = true, keepDisk = false): void {
  const r = cur;
  if (!r) return;
  clearInterval(r.timer);
  clearTimeout(r.adv);
  clearTimeout(r.autoT);
  cur = null;
  box().hidden = true;
  $('#tut .tuthand').hidden = true;
  const snap = r.snap;
  if (!keepDisk) dropSnapshot(); // diskteki kopya yalnızca eğitim sürerken gerekir (sekme kapanırsa)
  if (offerRestore && snap) ui.toast(t('learn.restore_q'), t('learn.restore'), () => restoreSnapshot(snap), 9000);
}

function go(i: number): void {
  const r = cur;
  if (!r) return;
  clearTimeout(r.adv);
  clearTimeout(r.autoT);
  r.adv = 0;
  if (i >= r.steps.length) return finish();
  r.end = false;
  r.armed = false;
  r.shown = null;
  lastRect = '';
  r.i = Math.max(0, i);
  const s = r.steps[r.i];
  try {
    s?.enter?.();
  } catch {
    /* adım hazırlığı başarısız: kart yine de gösterilir */
  }
  render();
  tick();
  if (r.auto) scheduleAuto();
}

/** Otomatik oynatma: okuma süresi kadar bekler; eylemli adımda "Bana göster"i, değilse İleri'yi çalıştırır. */
function scheduleAuto(): void {
  const r = cur;
  if (!r || r.end) return;
  const i = r.i;
  const s = r.steps[i];
  const text = tl(`learn.tut.${r.tp.key}.steps`)[i] ?? '';
  const read = Math.min(9000, 1800 + text.replace(/<[^>]+>/g, '').length * 38);
  r.autoT = window.setTimeout(() => {
    if (cur !== r || r.i !== i || !r.auto) return;
    const waiting = !!s?.done && !safeDone(s);
    if (waiting && s?.show) demo();
    else if (!waiting) go(i + 1);
    // eylemsiz bekleyen adım (ör. mikrofon izni): kullanıcıyı bekler
  }, read);
}

function safeDone(s: Step): boolean {
  try {
    return !!s.done?.();
  } catch {
    return false;
  }
}

function finish(): void {
  const r = cur;
  if (!r) return;
  markDone(r.tp.key);
  r.end = true;
  $('#tut .tutring').hidden = true;
  render();
  place(null);
  if (r.auto) {
    const next = TUTORIALS[TUTORIALS.indexOf(r.tp) + 1];
    if (next && next.level === r.tp.level) r.autoT = window.setTimeout(() => cur === r && startNext(next.key), 2600);
  }
}

const startNext = (key: string): void => startTutorial(key, true);

function render(): void {
  const r = cur;
  if (!r) return;
  const k = r.tp.key;
  const idx = TUTORIALS.indexOf(r.tp);
  const name = t(`learn.tut.${k}.title`);
  const c = card();
  const autoBtn = `<button class="ib sm" type="button" data-act="auto" aria-pressed="${r.auto}" title="${esc(t('learn.auto'))}" aria-label="${esc(t('learn.auto'))}">${r.auto ? IC.pause : IC.play}</button>`;
  const close = `<button class="ib sm" type="button" data-act="x" aria-label="${esc(t('common.close'))}">${IC.x}</button>`;
  if (r.end) {
    const next = TUTORIALS[idx + 1];
    c.innerHTML =
      `<div class="tuth"><small>${esc(t('learn.done_badge'))}</small>${close}</div>` +
      `<b class="tutt">${IC.check} ${esc(name)}</b><p class="tutp">${esc(t('learn.done_text'))}</p>` +
      `<div class="tutb">` +
      (r.snap ? `<button class="chip" type="button" data-act="restore">${esc(t('learn.restore'))}</button>` : '') +
      `<button class="chip" type="button" data-act="hub">${esc(t('learn.back_hub'))}</button><span class="sp"></span>` +
      (next
        ? `<button class="pri" type="button" data-act="next-tut" data-k="${next.key}">${esc(t('learn.next_tut'))} →</button>`
        : '') +
      `</div>`;
    return;
  }
  const s = r.steps[r.i];
  const texts = tl(`learn.tut.${k}.steps`);
  const waiting = !!s?.done && !safeDone(s);
  const last = r.i === r.steps.length - 1;
  const dots = r.steps.map((_, j) => `<i class="${j < r.i ? 'ok' : j === r.i ? 'on' : ''}"></i>`).join('');
  c.innerHTML =
    `<div class="tuth"><small>${esc(t('learn.badge', { n: idx + 1, total: TUTORIALS.length }))} · ${esc(name)}</small>${autoBtn}${close}</div>` +
    `<p class="tutp">${texts[r.i] ?? ''}</p><div class="tutdots" aria-label="${esc(t('learn.step_of', { n: r.i + 1, total: r.steps.length }))}">${dots}<small>${r.i + 1}/${r.steps.length}</small></div>` +
    `<div class="tutb">` +
    // iş zaten yapıldıysa "Bana göster" gizlenir (aynı modül iki kez eklenmesin)
    (s?.show && (waiting || !s.done)
      ? `<button class="chip show" type="button" data-act="show">${IC.play} ${esc(t('learn.show'))}</button>`
      : '') +
    `<span class="sp"></span>` +
    (r.i > 0 ? `<button class="chip" type="button" data-act="back">${esc(t('learn.back'))}</button>` : '') +
    `<button class="${waiting ? 'chip' : 'pri'}" type="button" data-act="next">${esc(
      t(last ? 'learn.finish' : waiting ? 'learn.skip' : 'learn.next'),
    )}</button></div>`;
  c.dataset.wait = String(waiting);
}

/** Görünür öğenin dikdörtgeni (gizliyse null). */
function rectOf(sel: string): DOMRect | null {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.hidden) return null;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight ? r : null;
}

/**
 * Kartı en az şeyi örten yere koyar. Yükseklik değişince (uzun adım metni) yeniden yerleşir, ekrandan taşmaz. Engeller ağırlıklıdır: hedef ve açık menü kesinlikle örtülmez;
 * mobil alt sayfa, büyük önizleme, bildirim ve + düğmesi mümkünse örtülmez.
 */
function place(rect: DOMRect | null): void {
  const c = card();
  const W = innerWidth;
  const H = innerHeight - hiddenBottom(); // görev çubuğunun arkasında kalan kısım sayılmaz
  const cw = Math.min(380, W - 24);
  const ch = c.offsetHeight || 190;
  const top = 64;
  const mobile = W < 900;
  const sheet = mobile && document.body.classList.contains('sheet') ? rectOf('#panel') : null;
  const spots: [number, number][] = [
    [16, H - ch - 16],
    [16, top],
    [W - cw - 16, H - ch - 16],
    [W - cw - 16, top],
    [(W - cw) / 2, H - ch - 16],
    [(W - cw) / 2, top],
  ];
  // alt sayfa açıksa: hemen üstü
  if (sheet && sheet.top - ch - 8 >= top) spots.unshift([(W - cw) / 2, sheet.top - ch - 8]);
  const vw = document.querySelector('#vw.big') ? 30 : 2;
  const obs: [DOMRect | null, number, number][] = [
    [rect, 1000, 12],
    [rectOf('#pop'), 400, 6],
    [sheet, 6, 0],
    [rectOf('#vw'), vw, 4],
    [rectOf('#toast'), 3, 4],
    [rectOf('#fab'), 12, 4],
    [rectOf('#cues'), 20, 6],
    [rectOf('#pins'), 0, 0],
  ];
  const cost = ([x, y]: [number, number]): number => {
    let sum = 0;
    for (const [o, w, pad] of obs) {
      if (!o) continue;
      const ox = Math.min(x + cw, o.right + pad) - Math.max(x, o.left - pad);
      const oy = Math.min(y + ch, o.bottom + pad) - Math.max(y, o.top - pad);
      if (ox > 0 && oy > 0) sum += ox * oy * w;
    }
    return sum;
  };
  let best = spots[0] as [number, number];
  let bc = Infinity;
  for (const p of spots) {
    const k = cost(p);
    if (k < bc - 1) {
      bc = k;
      best = p;
    }
  }
  c.style.width = cw + 'px';
  c.style.left = Math.max(8, best[0]) + 'px';
  c.style.top = Math.max(8, Math.min(H - ch - 8, best[1])) + 'px';
}

/** Engellerin durumu: değişince kart yeniden yerleşir (menü açıldı, alt sayfa büyüdü, önizleme büyüdü…). */
const layoutKey = (): string => {
  const b = document.body.classList;
  return `${b.contains('sheet') ? 1 : 0}${b.contains('tall') ? 1 : 0}${rectOf('#pop') ? 1 : 0}${rectOf('#toast') ? 1 : 0}${document.querySelector('#vw.big') ? 1 : 0}${innerWidth}x${innerHeight}|${card().offsetHeight}`;
};

let lastRect = '';
function tick(): void {
  const r = cur;
  if (!r || r.end) return;
  const s = r.steps[r.i];
  const el = target(s);
  const ring = $('#tut .tutring');
  if (el && el !== r.shown) {
    r.shown = el;
    // mobilde hedef alt sayfada değilse sayfayı indir: düğüm alanı ve hedef görünsün (seçim korunur)
    const open = document.body.classList.contains('sheet');
    if (innerWidth < 900 && !el.closest('#panel') && open) document.body.classList.remove('sheet', 'tall');
    // hedef ayar satırıysa ve sayfa daha önce indirildiyse yeniden aç
    if (innerWidth < 900 && el.closest('#panel') && !open && S.sel) document.body.classList.add('sheet');
    r.seen = false;
  }
  // hedef görünür olana dek getir: alt sayfa açılırken ilk deneme ıskalayabilir (sayfa içinde aşağıda kalan ayar)
  if (el && !r.seen) {
    const q = el.getBoundingClientRect();
    if (q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth) r.seen = true;
    else reveal(el);
  }
  const rect = el?.getBoundingClientRect() ?? null;
  const inCard = !!el && card().contains(el);
  if (rect) {
    const key = `${rect.left | 0},${rect.top | 0},${rect.width | 0},${rect.height | 0},${layoutKey()}`;
    if (key !== lastRect || ring.hidden) {
      lastRect = key;
      ring.hidden = false;
      ring.style.left = rect.left - 6 + 'px';
      ring.style.top = rect.top - 6 + 'px';
      ring.style.width = rect.width + 12 + 'px';
      ring.style.height = rect.height + 12 + 'px';
      if (!inCard) place(rect); // kartın kendi düğmeleri gösteriliyorsa kart yerinde kalır
    }
  } else if (!ring.hidden || lastRect !== 'none' + layoutKey()) {
    ring.hidden = true;
    lastRect = 'none' + layoutKey();
    place(null);
  }
  if (s?.done && !r.adv) {
    const ok = safeDone(s);
    if (!ok) {
      r.armed = true;
      if (card().dataset.wait === 'false') render();
    } else if (r.armed) {
      card().dataset.wait = 'false';
      card().classList.add('ok');
      card().querySelector('[data-act="show"]')?.remove(); // iş yapıldı: ikinci kez eklenmesin
      const i = r.i;
      r.adv = window.setTimeout(() => {
        card().classList.remove('ok');
        if (cur === r && r.i === i) go(i + 1);
      }, 650);
    }
  }
}

/** "Bana göster": işaretçi hedefe gider, eylem uygulanır. */
function demo(): void {
  const r = cur;
  const s = r?.steps[r.i];
  if (!r || !s?.show || r.demo) return;
  r.demo = true;
  const hand = $('#tut .tuthand');
  const from = (card().querySelector('[data-act="show"]') ?? card()).getBoundingClientRect();
  const el = target(s);
  const to = el?.getBoundingClientRect();
  const run = () => {
    try {
      s.show?.();
    } catch {
      /* eylem yapılamadı: kullanıcı elle devam eder */
    }
    hand.hidden = true;
    r.demo = false;
    tick();
  };
  if (!to || matchMedia('(prefers-reduced-motion: reduce)').matches) return run();
  hand.hidden = false;
  hand.style.transition = 'none';
  hand.style.transform = `translate(${from.left + from.width / 2}px,${from.top + from.height / 2}px)`;
  void hand.offsetWidth;
  hand.style.transition = 'transform .55s cubic-bezier(.3,.7,.2,1)';
  hand.style.transform = `translate(${to.left + to.width / 2}px,${to.top + to.height / 2}px)`;
  setTimeout(() => {
    hand.classList.add('tap');
    setTimeout(() => {
      hand.classList.remove('tap');
      run();
    }, 220);
  }, 560);
}

/** Açılışta: eğitim sırasında sekme kapandıysa önceki projeyi geri yüklemeyi önerir. */
function offerSavedRestore(): void {
  const raw = LS.get(SNAP_KEY);
  if (!raw) return;
  try {
    const snap = JSON.parse(raw) as ProjectFile;
    dropSnapshot();
    if (!snap || !Array.isArray(snap.nodes)) return;
    ui.toast(t('learn.restore_q'), t('learn.restore'), () => restoreSnapshot(snap), 12000);
  } catch {
    dropSnapshot();
  }
}

export function initTutor(): void {
  const el = document.createElement('div');
  el.id = 'tut';
  el.hidden = true;
  el.innerHTML = `<div class="tutring" hidden></div><div class="tuthand" hidden></div><div class="tutcard" role="dialog" aria-live="polite"></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    const r = cur;
    if (!b || !r) return;
    const a = b.dataset.act;
    if (a !== 'auto' && a !== 'show') {
      r.auto = false; // elle gezinme otomatik oynatmayı durdurur
      clearTimeout(r.autoT);
    }
    if (a === 'x') stopTutorial(true);
    else if (a === 'next') go(r.i + 1);
    else if (a === 'back') go(r.i - 1);
    else if (a === 'show') demo();
    else if (a === 'auto') {
      r.auto = !r.auto;
      clearTimeout(r.autoT);
      render();
      if (r.auto) scheduleAuto();
    } else if (a === 'next-tut') startNext(b.dataset.k ?? '');
    else if (a === 'hub') {
      stopTutorial(true);
      onBack();
    } else if (a === 'restore') {
      const snap = r.snap;
      stopTutorial(false);
      if (snap) restoreSnapshot(snap);
    }
  });
  addEventListener('resize', () => {
    lastRect = '';
    if (cur) tick();
  });
  // yakalama evresinde: Esc önce açık seçiciyi / menüyü kapatsın, eğitimi değil
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && cur && !pickerOpen() && !popOpen() && !exportOpen()) stopTutorial(true);
    },
    true,
  );
  setTimeout(offerSavedRestore, 1200);
}
