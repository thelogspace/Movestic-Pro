import { $, esc } from '../core/dom';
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
import { IC } from '../editor/icons';
import { exportOpen, openExport } from '../export/export-dialog';
import { TUTORIALS, type Step, type TutApi, type Tutorial } from './tutorials';

/**
 * Eğitim motoru. Uygulamayı kilitlemez: kart ve parlayan çerçeve üstte durur, tıklamalar alttaki
 * arayüze geçer. Adım koşulu sağlanınca kendiliğinden ilerler; "Bana göster" eylemi uygulamaya yaptırır.
 */
const DONE_KEY = 'ilmek.learn';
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
const first = (type: string) => G.nodes.find((n) => n.type === type);
const typeOf = (id: string) => IDX.byId.get(id)?.type;

const API: TutApi = {
  fresh(nodes, wires) {
    keepSnapshot();
    ui.select(null);
    S.time = 0;
    loadProject(build(nodes, wires));
  },
  el(type, sub) {
    const n = first(type);
    const el = n ? RT.get(n.id)?.el : null;
    if (!el) return null;
    return sub ? el.querySelector(sub) : el;
  },
  has: (type) => !!first(type),
  wired: (a, b, k) =>
    G.wires.some(
      (w) => typeOf(w.a) === a && typeOf(w.b) === b && (k === '*' ? true : k === undefined ? w.k == null : w.k === k),
    ),
  linked: (b, k) => G.wires.some((w) => w.k === k && typeOf(w.b) === b),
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
    ui.select(n ? n.id : null);
  },
  selected: () => (S.sel ? (typeOf(S.sel) ?? null) : null),
  setP(type, k, v) {
    const n = first(type);
    if (!n) return;
    n.p[k] = v;
    const rt = RT.get(n.id);
    const p = defOf(n.type).ps.find((x) => 'k' in x && x.k === k);
    if (rt && p && (p.t === 'sel' || p.t === 'bool')) defOf(n.type).onParam?.(n, rt, k);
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
  exportOpen,
  openExport,
  playing: () => S.playing,
  togglePlay() {
    S.playing = !S.playing;
    ui.updPlay();
    invalidate();
  },
  listening(type) {
    const n = first(type);
    return !!n && !!analyserOf(n.id);
  },
};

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
}
let cur: Run | null = null;

/** Eğitim sahne kurmadan önce kullanıcının projesini saklar (bir kez). */
function keepSnapshot(): void {
  if (cur && !cur.snap) cur.snap = serialize();
}

export const tutorialOn = (): boolean => !!cur;
let onBack: () => void = () => {};
/** Kartın "Öğren'e dön" düğmesi (Öğren ekranı kaydeder). */
export function setLearnReturn(fn: () => void): void {
  onBack = fn;
}

const box = () => $('#tut');
const card = () => $('#tut .tutcard');

function target(s: Step | undefined): Element | null {
  if (!s?.at) return null;
  try {
    const el = typeof s.at === 'string' ? document.querySelector(s.at) : s.at();
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? el : null;
  } catch {
    return null;
  }
}

export function startTutorial(key: string): void {
  const tp = TUTORIALS.find((x) => x.key === key);
  if (!tp) return;
  if (cur) stopTutorial(false);
  $('#tips').hidden = true;
  closePop();
  cur = { tp, steps: tp.steps(API), i: -1, snap: null, timer: 0, adv: 0, end: false, armed: false };
  box().hidden = false;
  go(0);
  cur.timer = window.setInterval(tick, TICK_MS);
}

export function stopTutorial(offerRestore = true): void {
  const r = cur;
  if (!r) return;
  clearInterval(r.timer);
  clearTimeout(r.adv);
  cur = null;
  box().hidden = true;
  const snap = r.snap;
  if (offerRestore && snap)
    ui.toast(
      t('learn.restore_q'),
      t('learn.restore'),
      () => {
        ui.select(null);
        loadProject(snap);
      },
      9000,
    );
}

function go(i: number): void {
  const r = cur;
  if (!r) return;
  clearTimeout(r.adv);
  r.adv = 0;
  if (i >= r.steps.length) return finish();
  r.end = false;
  r.armed = false;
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
}

function finish(): void {
  const r = cur;
  if (!r) return;
  markDone(r.tp.key);
  r.end = true;
  $('#tut .tutring').hidden = true;
  render();
  place(null);
}

function render(): void {
  const r = cur;
  if (!r) return;
  const k = r.tp.key;
  const idx = TUTORIALS.indexOf(r.tp);
  const name = t(`learn.tut.${k}.title`);
  const c = card();
  if (r.end) {
    const next = TUTORIALS[idx + 1];
    c.innerHTML =
      `<div class="tuth"><small>${esc(t('learn.done_badge'))}</small><button class="ib sm" type="button" data-act="x" aria-label="${esc(t('common.close'))}">${IC.x}</button></div>` +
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
  const waiting = !!s?.done && !s.done();
  const last = r.i === r.steps.length - 1;
  const dots = r.steps.map((_, j) => `<i class="${j < r.i ? 'ok' : j === r.i ? 'on' : ''}"></i>`).join('');
  c.innerHTML =
    `<div class="tuth"><small>${esc(t('learn.badge', { n: idx + 1, total: TUTORIALS.length }))} · ${esc(name)}</small><button class="ib sm" type="button" data-act="x" aria-label="${esc(t('common.close'))}">${IC.x}</button></div>` +
    `<p class="tutp">${texts[r.i] ?? ''}</p><div class="tutdots" aria-label="${esc(t('learn.step_of', { n: r.i + 1, total: r.steps.length }))}">${dots}</div>` +
    `<div class="tutb">` +
    (s?.show
      ? `<button class="chip show" type="button" data-act="show">${IC.play} ${esc(t('learn.show'))}</button>`
      : '') +
    `<span class="sp"></span>` +
    (r.i > 0 ? `<button class="chip" type="button" data-act="back">${esc(t('learn.back'))}</button>` : '') +
    `<button class="${waiting ? 'chip' : 'pri'}" type="button" data-act="next">${esc(
      t(last ? 'learn.finish' : waiting ? 'learn.skip' : 'learn.next'),
    )}</button></div>`;
  c.dataset.wait = String(waiting);
}

/** Kartı hedefle çakışmayan köşeye koyar; dar ekranda üstte ya da altta tam genişlik. */
function place(rect: DOMRect | null): void {
  const c = card();
  const W = innerWidth;
  const H = innerHeight;
  const cw = Math.min(360, W - 24);
  const ch = c.offsetHeight || 180;
  const spots: [number, number][] = [
    [16, H - ch - 16],
    [16, 64],
    [W - cw - 16, H - ch - 16],
    [W - cw - 16, 64],
    [(W - cw) / 2, H - ch - 16],
  ];
  let best = spots[0] as [number, number];
  if (rect) {
    const pad = 12;
    const hit = ([x, y]: [number, number]) =>
      !(x + cw < rect.left - pad || x > rect.right + pad || y + ch < rect.top - pad || y > rect.bottom + pad);
    best = spots.find((p) => !hit(p)) ?? best;
  }
  c.style.width = cw + 'px';
  c.style.left = Math.max(8, best[0]) + 'px';
  c.style.top = Math.max(8, best[1]) + 'px';
}

let lastRect = '';
function tick(): void {
  const r = cur;
  if (!r || r.end) return;
  const s = r.steps[r.i];
  const el = target(s);
  const ring = $('#tut .tutring');
  const rect = el?.getBoundingClientRect() ?? null;
  if (rect) {
    const key = `${rect.left | 0},${rect.top | 0},${rect.width | 0},${rect.height | 0}`;
    if (key !== lastRect || ring.hidden) {
      lastRect = key;
      ring.hidden = false;
      ring.style.left = rect.left - 6 + 'px';
      ring.style.top = rect.top - 6 + 'px';
      ring.style.width = rect.width + 12 + 'px';
      ring.style.height = rect.height + 12 + 'px';
      place(rect);
    }
  } else if (!ring.hidden || !lastRect) {
    ring.hidden = true;
    lastRect = 'none';
    place(null);
  }
  if (s?.done && !r.adv) {
    let ok: boolean;
    try {
      ok = s.done();
    } catch {
      ok = false;
    }
    if (!ok) r.armed = true;
    else if (r.armed) {
      card().dataset.wait = 'false';
      card().classList.add('ok');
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
  if (!r || !s?.show) return;
  const hand = $('#tut .tuthand');
  const from = $('#tut [data-act="show"]').getBoundingClientRect();
  const el = target(s);
  const to = el?.getBoundingClientRect();
  const run = () => {
    try {
      s.show?.();
    } catch {
      /* eylem yapılamadı: kullanıcı elle devam eder */
    }
    hand.hidden = true;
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
    if (a === 'x') stopTutorial(true);
    else if (a === 'next') go(r.i + 1);
    else if (a === 'back') go(r.i - 1);
    else if (a === 'show') demo();
    else if (a === 'next-tut') startTutorial(b.dataset.k ?? '');
    else if (a === 'hub') {
      stopTutorial(true);
      onBack();
    } else if (a === 'restore') {
      const snap = r.snap;
      stopTutorial(false);
      if (snap) {
        ui.select(null);
        loadProject(snap);
      }
    }
  });
  addEventListener('resize', () => {
    lastRect = '';
    if (cur) tick();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cur && !pickerOpen() && !popOpen() && !exportOpen()) stopTutorial(true);
  });
}
