import { $, esc } from '../core/dom';
import { emptyBtn, emptyCard } from '../editor/empty';
import { t } from '../core/i18n';
import { G, IDX, S, invalidate } from '../core/state';
import { KEYS, LS } from '../core/storage';
import { ui } from '../core/bus';
import { clamp } from '../core/math';
import type { GraphNode, NumParam } from '../core/types';
import { IC } from '../editor/icons';
import { openPop } from '../editor/popover';
import { toast } from '../editor/toast';
import { nodeName, paramName } from '../editor/labels';
import { defOf } from '../graph/defs';
import { P, tlTime } from '../graph/evaluate';
import { commit } from '../graph/history';
import { RATES, rateLabel, setRate, stepFrame } from './transport';
import { EASES, KEY_EPS, MAX_LEN, MIN_LEN, keyAt, moveKey, sample, setKey, trackId, type Key } from './anim';

/**
 * Zaman çizelgesi: grafiğin altında açılan şerit. Her anahtar kareli ayar bir iz; izde değer eğrisi ve
 * anahtarlar (◆). Cetvele ya da boş ize dokunup sürüklemek zamanı taşır; anahtar sürüklenerek kaydırılır,
 * dokununca yumuşatma menüsü açılır, çift dokunuş siler. Anahtarlar ayar panelindeki ◆ düğmesiyle eklenir.
 */
let rev = 0;
let shown = '';
let shownAnim: unknown = null;
let pickT = -1;

const el = () => $('#tl');
export const tlOpen = (): boolean => !el().hidden;
/** Anahtarlar değişti: şerit bir sonraki karede yeniden çizilir. */
export const animChanged = (): void => {
  rev++;
};

function dropTrack(id: string): void {
  G.anim.tracks = Object.fromEntries(Object.entries(G.anim.tracks).filter(([k]) => k !== id));
}

function numDef(n: GraphNode | undefined, k: string): NumParam | null {
  const p = n ? defOf(n.type).ps.find((q) => q.k === k) : undefined;
  return p && p.t === 'num' ? p : null;
}

export const fmtT = (s: number): string => {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
};

/** Panel ◆: o anda anahtar varsa siler, yoksa o anki değerle ekler. */
export function toggleKey(n: GraphNode, k: string): void {
  const p = numDef(n, k);
  if (!p) return;
  const id = trackId(n.id, k);
  const keys = G.anim.tracks[id] ?? [];
  const now = tlTime();
  const i = keyAt(keys, now);
  if (i >= 0) {
    keys.splice(i, 1);
    if (keys.length) G.anim.tracks[id] = keys;
    else dropTrack(id);
  } else {
    const first = !Object.keys(G.anim.tracks).length;
    G.anim.tracks[id] = setKey(keys, now, P(n, k));
    if (first) {
      toggleTimeline(true);
      toast(t('tl.first_key'), null, null, 7000);
    }
  }
  animChanged();
  commit();
  invalidate();
}

/** Panel kaydırıcısı anahtar kareli bir ayarı değiştirdi: o anki zamana anahtar yazılır (yoksa eklenir). */
export function keyFromSlider(n: GraphNode, k: string, v: number): boolean {
  const id = trackId(n.id, k);
  const keys = G.anim.tracks[id];
  if (!keys?.length) return false;
  G.anim.tracks[id] = setKey(keys, tlTime(), v);
  animChanged();
  return true;
}

/** Ayarın panel ◆ durumu: 0 iz yok, 1 iz var, 2 şu an anahtarda. */
export function keyState(n: GraphNode, k: string): number {
  const keys = G.anim.tracks[trackId(n.id, k)];
  if (!keys?.length) return 0;
  return keyAt(keys, tlTime()) >= 0 ? 2 : 1;
}

/** Zamanı t'ye taşır (oynatma sürüyorsa oradan devam eder). */
export function seekTo(tt: number): void {
  seek(tt);
}
function seek(tt: number): void {
  S.time = clamp(tt, 0, G.anim.len);
  S.timeW = S.time % 1000;
  invalidate();
}

interface Row {
  id: string;
  n: GraphNode;
  k: string;
  p: NumParam;
  keys: Key[];
}
function rows(): Row[] {
  const out: Row[] = [];
  for (const [id, keys] of Object.entries(G.anim.tracks)) {
    const bar = id.indexOf('|');
    const n = IDX.byId.get(id.slice(0, bar));
    const k = id.slice(bar + 1);
    const p = numDef(n, k);
    if (n && p && keys.length) out.push({ id, n, k, p, keys });
  }
  return out;
}

/** İzdeki değer eğrisi (0–100 genişlik, 0–28 yükseklik). */
function curvePath(r: Row): string {
  const L = G.anim.len;
  const span = r.p.max - r.p.min || 1;
  const pts: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const tt = (i / 80) * L;
    const y = 26 - ((sample(r.keys, tt) - r.p.min) / span) * 24;
    pts.push(`${((i / 80) * 100).toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

function render(): void {
  const L = G.anim.len;
  const rs = rows();
  const ticks: string[] = [];
  const step = L <= 4 ? 0.5 : L <= 12 ? 1 : L <= 40 ? 5 : L <= 120 ? 10 : 30;
  for (let s = 0; s <= L + 1e-6; s += step)
    ticks.push(`<span style="left:${(s / L) * 100}%">${Number.isInteger(s) ? s : s.toFixed(1)}</span>`);
  const mode = t(`tl.mode${G.anim.mode}`);
  const body = rs.length
    ? rs
        .map(
          (r) =>
            `<div class="tlrow" data-id="${esc(r.id)}"><button type="button" class="tln" data-node="${esc(r.n.id)}" title="${esc(
              `${nodeName(r.n.type)} · ${paramName(r.n.type, r.k)}`,
            )}"><b>${esc(paramName(r.n.type, r.k))}</b><small>${esc(nodeName(r.n.type))}</small></button><div class="tll"><svg viewBox="0 0 100 28" preserveAspectRatio="none"><polyline points="${curvePath(
              r,
            )}"/></svg>${r.keys
              .map(
                (k, i) =>
                  `<button type="button" class="kf e${k.e}" data-i="${i}" style="left:${(Math.min(k.t, L) / L) * 100}%"${
                    k.t > L ? ' data-out="1"' : ''
                  } aria-label="${esc(t('tl.key_at', { t: fmtT(k.t) }))}"></button>`,
              )
              .join('')}</div></div>`,
        )
        .join('')
    : emptyCard(t('tl.empty_title'), t('tl.empty').replace(/<[^>]+>/g, ''), emptyBtn('data-act="tut"', t('empty.how')));
  const ib = (act: string, key: string, ic: string) =>
    `<button type="button" class="ib sm" data-act="${act}" title="${esc(t(key))}" aria-label="${esc(t(key))}">${ic}</button>`;
  el().innerHTML = `<div class="tlh"><div class="tltr">${ib('start', 'tl.start', IC.restart)}${ib('back', 'tl.back', IC.fback)}${ib(
    'play',
    S.playing ? 'tl.pause' : 'tl.play',
    S.playing ? IC.pause : IC.play,
  )}${ib('fwd', 'tl.fwd', IC.ffwd)}</div><output class="tlt">0:00.0</output><button type="button" class="chip tlrate" data-act="rate" data-pop title="${esc(
    t('tl.rate_title'),
  )}">${esc(rateLabel())}</button><div class="tlopts"><button type="button" class="chip" data-act="len" title="${esc(
    t('tl.len_title'),
  )}">${esc(t('tl.len', { s: +L.toFixed(2) }))}</button><button type="button" class="chip" data-act="mode">${esc(
    mode,
  )}</button></div><button type="button" class="ib sm" data-act="x" aria-label="${esc(t('common.close'))}">${IC.x}</button></div><div class="tlb"><div class="tlrow tlruler"><span></span><div class="tlr">${ticks.join(
    '',
  )}</div></div>${body}</div><div class="tlph"></div>`;
  shown = `${rev}|${L}|${G.anim.mode}`;
  shownAnim = G.anim;
  shownPlay = '';
}

/** Oynat / duraklat düğmesi ve hız etiketi (yalnız değişince yazılır). */
let shownPlay = '';
function tickTransport(box: HTMLElement): void {
  const key = `${S.playing}|${S.rate}`;
  if (key === shownPlay) return;
  shownPlay = key;
  const b = box.querySelector<HTMLElement>('[data-act="play"]');
  if (b) {
    b.innerHTML = S.playing ? IC.pause : IC.play;
    const lb = t(S.playing ? 'tl.pause' : 'tl.play');
    b.title = lb;
    b.setAttribute('aria-label', lb);
  }
  const r = box.querySelector<HTMLElement>('[data-act="rate"]');
  if (r) {
    r.textContent = rateLabel();
    r.classList.toggle('on', S.rate !== 1);
  }
}

function rateMenu(b: HTMLElement): void {
  const r = b.getBoundingClientRect();
  openPop(
    r.left - 20,
    r.top - 330,
    t('tl.rate_title'),
    [...RATES].reverse().map((x) => ({
      label: (S.rate === x ? '● ' : '') + rateLabel(x),
      sub: t(x === 1 ? 'tl.rate_normal' : x < 1 ? 'tl.rate_slow' : 'tl.rate_fast'),
      act: () => {
        setRate(x);
        tickTransport(el());
      },
    })),
  );
}

/** Her karede: anahtarlar değiştiyse yeniden çizer, oynatma çizgisini ve zamanı günceller. */
export function tlTick(): void {
  if (!tlOpen()) return;
  if (shownAnim !== G.anim || shown !== `${rev}|${G.anim.len}|${G.anim.mode}`) render();
  const now = tlTime();
  const box = el();
  box.style.setProperty('--ph', String(clamp(now / G.anim.len, 0, 1)));
  const o = box.querySelector('.tlt');
  if (o) o.textContent = fmtT(now);
  tickTransport(box);
}

export function toggleTimeline(open = !tlOpen()): void {
  el().hidden = !open;
  document.body.classList.toggle('tlon', open);
  LS.set(KEYS.tlOpen, open ? '1' : '0');
  if (open) render();
  ui.fit();
}

function laneT(lane: HTMLElement, x: number): number {
  const r = lane.getBoundingClientRect();
  return clamp((x - r.left) / r.width, 0, 1) * G.anim.len;
}

/** Zamanı sürükleyerek taşıma (cetvel ya da boş iz). */
function scrub(e: PointerEvent, lane: HTMLElement): void {
  e.preventDefault();
  seek(laneT(lane, e.clientX));
  const mv = (ev: PointerEvent) => seek(laneT(lane, ev.clientX));
  const up = () => {
    removeEventListener('pointermove', mv);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
  };
  addEventListener('pointermove', mv);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

/** Anahtar sürükleme; hiç kımıldamadıysa dokunuş: yumuşatma menüsü (çift dokunuş siler). */
function dragKey(e: PointerEvent, b: HTMLElement): void {
  e.preventDefault();
  e.stopPropagation();
  const row = b.closest<HTMLElement>('.tlrow');
  const lane = b.closest<HTMLElement>('.tll');
  const id = row?.dataset.id ?? '';
  const keys = G.anim.tracks[id];
  if (!keys || !lane) return;
  let i = Number(b.dataset.i);
  const k0 = keys[i];
  if (!k0) return;
  const x0 = e.clientX;
  const t0 = k0.t;
  let moved = false;
  const mv = (ev: PointerEvent) => {
    if (!moved && Math.abs(ev.clientX - x0) < 6) return;
    moved = true;
    const r = lane.getBoundingClientRect();
    let tt = t0 + ((ev.clientX - x0) / r.width) * G.anim.len;
    // oynatma çizgisine ve 0.1 sn'ye yapışır
    const now = tlTime();
    tt = Math.abs(tt - now) < (G.anim.len * 8) / r.width ? now : Math.round(tt * 10) / 10;
    i = moveKey(keys, i, clamp(tt, 0, G.anim.len));
    b.style.left = `${((keys[i]?.t ?? 0) / G.anim.len) * 100}%`;
    b.dataset.i = String(i);
    invalidate();
  };
  const up = () => {
    removeEventListener('pointermove', mv);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    if (moved) {
      // aynı yere düşen iki anahtar birleşir (sürüklenen kalır)
      const k = keys[i];
      if (k)
        for (let j = keys.length - 1; j >= 0; j--)
          if (j !== i && Math.abs((keys[j] as Key).t - k.t) < KEY_EPS / 2) keys.splice(j, 1);
      animChanged();
      commit();
      return;
    }
    const now = performance.now();
    if (now - pickT < 350) {
      pickT = -1;
      deleteKey(id, i);
      return;
    }
    pickT = now;
    keyMenu(id, i, b);
  };
  addEventListener('pointermove', mv);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

function deleteKey(id: string, i: number): void {
  const keys = G.anim.tracks[id];
  if (!keys) return;
  keys.splice(i, 1);
  if (!keys.length) dropTrack(id);
  animChanged();
  commit();
  invalidate();
  ui.renderPanel();
}

function keyMenu(id: string, i: number, b: HTMLElement): void {
  const keys = G.anim.tracks[id];
  const k = keys?.[i];
  if (!keys || !k) return;
  const r = b.getBoundingClientRect();
  const set = (e: number) => () => {
    k.e = e;
    animChanged();
    commit();
    invalidate();
  };
  const last = i === keys.length - 1;
  openPop(r.left - 100, r.top - 280, t('tl.key_at', { t: fmtT(k.t) }), [
    ...(last
      ? [{ sep: t('tl.last_key') }]
      : Array.from({ length: EASES }, (_, e) => ({
          label: (k.e === e ? '● ' : '') + t(`tl.ease${e}`),
          sub: t(`tl.ease${e}_sub`),
          act: set(e),
        }))),
    { sep: ' ' },
    { label: t('tl.goto'), act: () => seek(k.t) },
    { label: t('tl.delete'), act: () => deleteKey(id, i) },
  ]);
}

function askLen(): void {
  const v = prompt(t('tl.len_prompt'), String(+G.anim.len.toFixed(2)));
  if (v === null) return;
  const x = parseFloat(v.replace(',', '.'));
  if (!Number.isFinite(x)) return;
  G.anim.len = clamp(x, MIN_LEN, MAX_LEN);
  animChanged();
  commit();
  invalidate();
}

export function initTimeline(): void {
  const box = document.createElement('div');
  box.id = 'tl';
  box.hidden = true;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', t('tl.title'));
  $('#graph').appendChild(box);
  // şeritteki dokunuşlar grafiğe geçmez (seçimi kaldırmaz, sahneyi kaydırmaz / yakınlaştırmaz)
  for (const ev of ['pointerdown', 'click', 'dblclick', 'wheel', 'contextmenu', 'touchstart'] as const)
    box.addEventListener(ev, (e) => e.stopPropagation(), { passive: ev === 'wheel' || ev === 'touchstart' });
  box.addEventListener('pointerdown', (e) => {
    const tg = e.target as HTMLElement;
    const kf = tg.closest<HTMLElement>('button.kf');
    if (kf) return dragKey(e, kf);
    const lane = tg.closest<HTMLElement>('.tll, .tlr');
    if (lane) scrub(e, lane);
  });
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b || b.classList.contains('kf')) return;
    if (b.dataset.node) return ui.select(b.dataset.node);
    const act = b.dataset.act;
    if (act === 'tut') return ui.startTut('p_zaman');
    if (act === 'x') toggleTimeline(false);
    else if (act === 'start') seek(0);
    else if (act === 'play') {
      S.playing = !S.playing;
      ui.updPlay();
      invalidate();
    } else if (act === 'back') stepFrame(-1);
    else if (act === 'fwd') stepFrame(1);
    else if (act === 'rate') rateMenu(b);
    else if (act === 'len') askLen();
    else if (act === 'mode') {
      G.anim.mode = (G.anim.mode + 1) % 3;
      animChanged();
      commit();
      invalidate();
    }
    tickTransport(el()); // düğme hemen güncellensin (bir sonraki çizimi beklemeden)
  });
  if (LS.get(KEYS.tlOpen) === '1') toggleTimeline(true);
}
