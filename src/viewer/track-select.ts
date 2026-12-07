import { IDX, RT, S, invalidate } from '../core/state';
import { clamp } from '../core/math';
import { commit } from '../graph/history';
import { ui } from '../core/bus';
import { MODE, trackState } from '../nodes/tracking/tracker';
import { area } from './corner-handles';
import { toggleFullscreen } from './viewer';
import { isMobile } from '../core/dom';

/**
 * Nesne takibi için bölge seçimi: Takip modülünde "Nesneyi seç"e basılınca önizlemenin üstüne bir katman
 * gelir; parmakla ya da fareyle nesnenin çevresine kutu çizilir. Seçili bölge kesik çizgiyle gösterilir.
 */
let box: HTMLDivElement | null = null;
let rect: HTMLDivElement | null = null;
let raf = 0;
let start: [number, number] | null = null;
/** Telefonda seçim için önizleme kendiliğinden tam ekrana alındı mı (bitince geri döner). */
let autoFs = false;

const MODAL = '#learn:not([hidden]),#gal:not([hidden]),#exp:not([hidden]),#pk:not([hidden])';

function build(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'trksel';
  el.innerHTML = '<div class="r"></div>';
  rect = el.querySelector<HTMLDivElement>('.r');
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    start = [e.clientX, e.clientY];
    draw(e.clientX, e.clientY);
  });
  el.addEventListener('pointermove', (e) => {
    if (start) draw(e.clientX, e.clientY);
  });
  const end = (e: PointerEvent) => {
    const s0 = start;
    start = null;
    const n = S.sel ? IDX.byId.get(S.sel) : undefined;
    const rt = n ? RT.get(n.id) : undefined;
    if (!s0 || !n || !rt) return;
    const a = area();
    const nx0 = clamp((Math.min(s0[0], e.clientX) - a.left) / a.width, 0, 1);
    const nx1 = clamp((Math.max(s0[0], e.clientX) - a.left) / a.width, 0, 1);
    const ny0 = clamp(1 - (Math.max(s0[1], e.clientY) - a.top) / a.height, 0, 1);
    const ny1 = clamp(1 - (Math.min(s0[1], e.clientY) - a.top) / a.height, 0, 1);
    if (nx1 - nx0 < 0.02 || ny1 - ny0 < 0.02) {
      // yalnız dokunma: seçimden vazgeç
      trackState(rt).selecting = false;
      ui.renderPanel();
      return;
    }
    n.p.nx = Math.round(((nx0 + nx1) / 2) * 1000) / 1000;
    n.p.ny = Math.round(((ny0 + ny1) / 2) * 1000) / 1000;
    n.p.nw = Math.round((nx1 - nx0) * 1000) / 1000;
    n.p.nh = Math.round((ny1 - ny0) * 1000) / 1000;
    const st = trackState(rt);
    st.selecting = false;
    st.hist = null;
    commit();
    invalidate();
    ui.renderPanel();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', () => (start = null));
  document.body.appendChild(el);
  return el;
}

function draw(x: number, y: number): void {
  if (!rect || !start || !box) return;
  const b = box.getBoundingClientRect();
  rect.style.left = Math.min(start[0], x) - b.left + 'px';
  rect.style.top = Math.min(start[1], y) - b.top + 'px';
  rect.style.width = Math.abs(x - start[0]) + 'px';
  rect.style.height = Math.abs(y - start[1]) + 'px';
  rect.hidden = false;
}

function place(): void {
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  const rt = n ? RT.get(n.id) : undefined;
  if (!box || !n || !rt || n.type !== 'takip' || Number(n.p.tip) !== MODE.object) return stop();
  const on = trackState(rt).selecting && !document.querySelector(MODAL);
  box.hidden = !on;
  const fs = document.body.classList.contains('fs');
  if (on && !fs && isMobile()) {
    autoFs = true;
    toggleFullscreen();
  } else if (!on && autoFs) leaveFs();
  if (on) {
    const a = area();
    Object.assign(box.style, {
      left: a.left + 'px',
      top: a.top + 'px',
      width: a.width + 'px',
      height: a.height + 'px',
    });
    if (!start && rect) rect.hidden = true;
  }
  raf = requestAnimationFrame(place);
}

function leaveFs(): void {
  autoFs = false;
  if (document.body.classList.contains('fs')) toggleFullscreen();
}

function stop(): void {
  if (autoFs) leaveFs();
  cancelAnimationFrame(raf);
  raf = 0;
  start = null;
  if (box) box.hidden = true;
}

/** Seçim değişince çağrılır. */
export function syncTrackSelect(): void {
  const n = S.sel ? IDX.byId.get(S.sel) : undefined;
  if (!n || n.type !== 'takip') return stop();
  box ??= build();
  if (!raf) raf = requestAnimationFrame(place);
}
