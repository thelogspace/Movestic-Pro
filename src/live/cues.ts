import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { G, invalidate } from '../core/state';
import { KEYS, LS } from '../core/storage';
import { ui } from '../core/bus';
import { IC } from '../editor/icons';
import { toast } from '../editor/toast';
import { defOf } from '../graph/defs';
import { commit } from '../graph/history';
import { CUE_SLOTS, ease, morph, snapshot } from './cue-data';

/**
 * Sahne hafızası çubuğu: 8 yuva. Boş yuvaya dokun → o anki ayarlar kaydedilir; dolu yuvaya dokun → sahne
 * seçilen geçiş süresiyle (anında … 4 sn) yumuşakça gelir. "Kaydet" açıkken dolu yuvanın üstüne yazılır.
 * Çubuk açıkken klavye: 1–8 çağır, Shift + 1–8 kaydet. Sahneler projeyle birlikte kaydedilir; geri alınabilir.
 */
const TIMES = [0, 0.5, 1, 2, 4] as const;
let timeI = Math.min(Number(LS.get(KEYS.cueTime) ?? 2) | 0, TIMES.length - 1);
let saveMode = false;
let active = -1;
let anim = 0;

const bar = () => $('#cues');
export const cuesOpen = (): boolean => !bar().hidden;

function render(): void {
  const el = bar();
  if (active >= 0 && !G.cues[active]) active = -1; // proje değişti (yükleme, geri al)
  const slots = Array.from({ length: CUE_SLOTS }, (_, i) => {
    const has = !!G.cues[i];
    const cls = [has ? 'has' : '', i === active ? 'on' : ''].join(' ').trim();
    const tip = has ? t(saveMode ? 'cues.overwrite' : 'cues.recall', { n: i + 1 }) : t('cues.empty', { n: i + 1 });
    return `<button type="button" data-slot="${i}" class="${cls}" title="${esc(tip)}" aria-label="${esc(tip)}">${i + 1}</button>`;
  }).join('');
  const hint = G.cues.some(Boolean) ? '' : `<p class="chint">${esc(t('cues.hint'))}</p>`;
  el.innerHTML = `${hint}<div class="cslots">${slots}</div><div class="ctools"><button type="button" class="chip" data-act="save" aria-pressed="${saveMode}">${esc(
    t('cues.save'),
  )}</button><button type="button" class="chip" data-act="time" title="${esc(t('cues.time_title'))}">${esc(
    t('cues.time', { s: TIMES[timeI] ?? 0 }),
  )}</button><button type="button" class="ib sm" data-act="x" aria-label="${esc(t('common.close'))}">${IC.x}</button></div>`;
}

export function saveCue(i: number): void {
  if (i < 0 || i >= CUE_SLOTS) return;
  while (G.cues.length < CUE_SLOTS) G.cues.push(null);
  G.cues[i] = snapshot(G.nodes, (k) => defOf(k));
  active = i;
  saveMode = false;
  commit();
  if (cuesOpen()) render();
  else toast(t('cues.saved', { n: i + 1 })); // çubuk açıkken dolan yuva yeterli geri bildirim
}

export function recallCue(i: number): void {
  const cue = G.cues[i];
  if (!cue) return;
  cancelAnimationFrame(anim);
  active = i;
  if (cuesOpen()) render();
  const dur = (TIMES[timeI] ?? 0) * 1000;
  const from = new Map(G.nodes.map((n) => [n.id, { ...n.p }]));
  const t0 = performance.now();
  const frame = () => {
    const k = dur > 0 ? ease((performance.now() - t0) / dur) : 1;
    for (const n of G.nodes) {
      const to = cue[n.id];
      const a = from.get(n.id);
      if (to && a) Object.assign(n.p, morph(a, to, defOf(n.type).ps, k));
    }
    invalidate();
    if (k < 1) anim = requestAnimationFrame(frame);
    else {
      anim = 0;
      commit();
      ui.renderPanel();
    }
  };
  frame();
}

export function toggleCues(open = !cuesOpen()): void {
  bar().hidden = !open;
  document.body.classList.toggle('cues', open); // bildirimler çubuğun üstüne çıkar
  if (open) render();
}

export function initCues(): void {
  const el = document.createElement('div');
  el.id = 'cues';
  el.hidden = true;
  el.setAttribute('role', 'toolbar');
  el.setAttribute('aria-label', t('menu.cues'));
  $('#graph').appendChild(el);
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.slot !== undefined) {
      const i = Number(b.dataset.slot);
      return saveMode || !G.cues[i] ? saveCue(i) : recallCue(i);
    }
    const act = b.dataset.act;
    if (act === 'x') return toggleCues(false);
    if (act === 'save') saveMode = !saveMode;
    else if (act === 'time') {
      timeI = (timeI + 1) % TIMES.length;
      LS.set(KEYS.cueTime, String(timeI));
    }
    render();
  });
  addEventListener('keydown', (e) => {
    if (!cuesOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target as HTMLElement;
    if (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable) return;
    const m = /^Digit([1-8])$/.exec(e.code);
    if (!m) return;
    e.preventDefault();
    const i = Number(m[1]) - 1;
    if (e.shiftKey) saveCue(i);
    else recallCue(i);
  });
}
