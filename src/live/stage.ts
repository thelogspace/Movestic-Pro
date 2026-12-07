import { $, esc } from '../core/dom';
import { fmt } from '../core/format';
import { getLang, t } from '../core/i18n';
import { G, IDX, S, invalidate } from '../core/state';
import { ui } from '../core/bus';
import type { GraphNode, ParamDef } from '../core/types';
import { defOf } from '../graph/defs';
import { P } from '../graph/evaluate';
import { commit } from '../graph/history';
import { MAX_STAGE, STAGE_TYPES } from '../graph/project';
import { IC } from '../editor/icons';
import { nodeName, options, paramName } from '../editor/labels';
import { toast } from '../editor/toast';
import { toggleFullscreen } from '../viewer/viewer';
import { CUE_SLOTS } from './cue-data';
import { recallCue, saveCue } from './cues';
import { keyState } from './timeline';

/**
 * Sahne kipi (performans ekranı): düğüm alanı ve panel gizlenir; büyük önizleme, sahne hafızası ve yalnız
 * seçilen ayarlar büyük denetimlerle kalır. Telefonda VJ yapmak ya da başkasına kumanda vermek için. Ayar
 * listesi projeyle saklanır (G.stage); boşsa "Önerilenleri ekle" her modülün ilk ayarlarını getirir.
 */
let mode: 'play' | 'add' | 'edit' = 'play';
let saveMode = false;
let query = '';

const box = () => $('#stage');
export const stageOpen = (): boolean => document.body.classList.contains('stage');

interface Item {
  n: GraphNode;
  p: ParamDef;
  key: string;
}

/** Listede kalan (modülü ve ayarı hâlâ var olan) ögeler. */
function items(): Item[] {
  const out: Item[] = [];
  for (const key of G.stage) {
    const [id = '', k = ''] = key.split('|');
    const n = IDX.byId.get(id);
    const p = n && defOf(n.type).ps.find((q) => q.k === k);
    if (n && p && STAGE_TYPES.has(p.t)) out.push({ n, p, key });
  }
  return out;
}

const shown = (n: GraphNode, p: ParamDef): boolean => {
  const w = (p as { when?: (q: GraphNode['p']) => boolean }).when;
  return STAGE_TYPES.has(p.t) && (!w || w(n.p));
};

function rowHTML({ n, p, key }: Item): string {
  const label = `<span class="stl"><b>${esc(paramName(n.type, p.k))}</b><small>${esc(nodeName(n.type))}</small></span>`;
  const del =
    mode === 'edit'
      ? `<button class="ib sm" type="button" data-del="${esc(key)}" aria-label="${esc(t('stage.remove'))}">${IC.x}</button>`
      : '';
  const v = n.p[p.k];
  let ctl = '';
  if (p.t === 'num') {
    const bound = IDX.paramWire.has(n.id + '|' + p.k) || !!keyState(n, p.k);
    const cur = bound ? P(n, p.k) : Number(v);
    ctl = bound
      ? `<span class="stbound">${esc(t('stage.bound'))}</span><output>${fmt(cur, p.step)}</output>`
      : `<input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${cur}" aria-label="${esc(paramName(n.type, p.k))}"><output>${fmt(cur, p.step)}</output>`;
  } else if (p.t === 'bool') {
    ctl = `<input class="tog" type="checkbox"${Number(v) ? ' checked' : ''} aria-label="${esc(paramName(n.type, p.k))}">`;
  } else if (p.t === 'sel') {
    const o = options(n.type, p.k);
    const c = Number(v);
    ctl =
      o.length <= 4 && o.join('').length <= 28
        ? `<div class="seg">${o.map((x, i) => `<button type="button" data-v="${i}" aria-pressed="${c === i}">${esc(x)}</button>`).join('')}</div>`
        : `<select aria-label="${esc(paramName(n.type, p.k))}">${o.map((x, i) => `<option value="${i}"${c === i ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  } else if (p.t === 'col') {
    ctl = `<input type="color" value="${esc(String(v))}" aria-label="${esc(paramName(n.type, p.k))}">`;
  }
  return `<div class="strow st-${p.t}" data-key="${esc(key)}">${label}<div class="stc">${ctl}</div>${del}</div>`;
}

function cuesHTML(): string {
  const slots = Array.from({ length: CUE_SLOTS }, (_, i) => {
    const has = !!G.cues[i];
    return `<button type="button" data-slot="${i}" class="${has ? 'has' : ''}" aria-label="${esc(
      t(has ? (saveMode ? 'cues.overwrite' : 'cues.recall') : 'cues.empty', { n: i + 1 }),
    )}">${i + 1}</button>`;
  }).join('');
  return `<section class="stsec"><h4>${esc(t('menu.cues'))}<button type="button" class="chip" data-act="save" aria-pressed="${saveMode}">${esc(
    t('cues.save'),
  )}</button></h4><div class="stcues">${slots}</div></section>`;
}

/** Ekleme listesi: projedeki bütün modüllerin gösterilebilen ayarları (arama ile). */
function addHTML(): string {
  const lang = getLang();
  const q = query.trim().toLocaleLowerCase(lang);
  let h = `<input class="stq" type="search" value="${esc(query)}" placeholder="${esc(t('stage.search'))}" aria-label="${esc(t('stage.search'))}">`;
  let any = false;
  for (const n of G.nodes) {
    const d = defOf(n.type);
    const ps = d.ps.filter(
      (p) =>
        shown(n, p) &&
        (!q || `${paramName(n.type, p.k)} ${nodeName(n.type)} ${n.id}`.toLocaleLowerCase(lang).includes(q)),
    );
    if (!ps.length) continue;
    any = true;
    h += `<div class="stgrp"><h5>${esc(nodeName(n.type))} <small>${esc(n.id)}</small></h5><div class="stchips">${ps
      .map((p) => {
        const key = n.id + '|' + p.k;
        return `<button type="button" class="chip" data-tog="${esc(key)}" aria-pressed="${G.stage.includes(key)}">${esc(paramName(n.type, p.k))}</button>`;
      })
      .join('')}</div></div>`;
  }
  if (!any) h += `<p class="stempty">${esc(t('stage.no_match'))}</p>`;
  return h;
}

function render(): void {
  const el = box();
  const list = items();
  const head = `<div class="sthd"><b>${esc(t('stage.title'))}</b><span class="sp"></span><button class="ib" type="button" data-act="play" aria-label="${esc(t('html.play'))}">${S.playing ? IC.pause : IC.play}</button><button class="ib" type="button" data-act="fs" aria-label="${esc(
    t('html.fullscreen'),
  )}">${IC.full}</button><button class="chip" type="button" data-act="x">${esc(t('stage.exit'))}</button></div>`;
  let body: string;
  if (mode === 'add') {
    body = `<section class="stsec"><h4>${esc(t('stage.add_title'))}<button type="button" class="chip on" data-act="done">${esc(
      t('stage.done'),
    )}</button></h4>${addHTML()}</section>`;
  } else {
    body = cuesHTML();
    body += `<section class="stsec"><h4>${esc(t('stage.settings'))}${
      list.length
        ? `<button type="button" class="chip" data-act="edit" aria-pressed="${mode === 'edit'}">${esc(t('stage.edit'))}</button>`
        : ''
    }</h4>`;
    if (list.length) body += list.map(rowHTML).join('');
    else
      body += `<div class="stempty"><p>${esc(t('stage.empty'))}</p><button type="button" class="pri" data-act="suggest">${esc(
        t('stage.suggest'),
      )}</button></div>`;
    body += `<button type="button" class="stadd" data-act="add">${IC.plus} ${esc(t('stage.add'))}</button></section>`;
  }
  el.innerHTML = head + `<div class="stbody">${body}</div>`;
  if (mode === 'add') {
    const qi = el.querySelector<HTMLInputElement>('.stq');
    qi?.addEventListener('input', () => {
      query = qi.value;
      const pos = qi.selectionStart;
      render();
      const n = box().querySelector<HTMLInputElement>('.stq');
      n?.focus();
      if (pos != null) n?.setSelectionRange(pos, pos);
    });
  }
}

/** Her modülün ilk (temel) ayarlarından öneri: modül başına en çok iki sayı, toplam 12. */
function suggest(): void {
  const add: string[] = [];
  for (const n of G.nodes) {
    if (n.type === 'cikis') continue;
    const ps = defOf(n.type)
      .ps.filter((p) => p.t === 'num' && shown(n, p))
      .slice(0, 2);
    for (const p of ps) if (add.length < 12) add.push(n.id + '|' + p.k);
  }
  if (!add.length) return toast(t('stage.nothing'));
  G.stage = [...G.stage, ...add.filter((k) => !G.stage.includes(k))].slice(0, MAX_STAGE);
  commit();
  render();
}

export function openStage(): void {
  mode = 'play';
  saveMode = false;
  query = '';
  document.body.classList.add('stage');
  document.body.classList.remove('sheet', 'tall');
  box().hidden = false;
  render();
  ui.onResolution(); // önizleme yeni boyutuna uysun
}

export function closeStage(): void {
  if (!stageOpen()) return;
  document.body.classList.remove('stage');
  box().hidden = true;
  if (document.body.classList.contains('fs')) toggleFullscreen();
  ui.renderPanel();
  ui.onResolution();
}

/** Dışarıdan bir değişiklik (yükleme, geri al, sahne çağırma) olunca listeyi tazeler. */
export function syncStage(): void {
  if (stageOpen() && mode !== 'add') render();
}

function nodeOf(el: Element): { n: GraphNode; p: ParamDef } | null {
  const key = el.closest<HTMLElement>('[data-key]')?.dataset.key ?? '';
  const [id = '', k = ''] = key.split('|');
  const n = IDX.byId.get(id);
  const p = n && defOf(n.type).ps.find((q) => q.k === k);
  return n && p ? { n, p } : null;
}

export function initStage(): void {
  const el = document.createElement('div');
  el.id = 'stage';
  el.hidden = true;
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', t('stage.title'));
  document.body.appendChild(el);
  el.addEventListener('input', (e) => {
    const tg = e.target as HTMLInputElement;
    const m = nodeOf(tg);
    if (!m) return;
    const { n, p } = m;
    if (p.t === 'num' && tg.type === 'range') {
      n.p[p.k] = Number(tg.value);
      const o = tg.parentElement?.querySelector('output');
      if (o) o.textContent = fmt(Number(tg.value), p.step);
    } else if (p.t === 'col') n.p[p.k] = tg.value;
    else return;
    invalidate();
  });
  el.addEventListener('change', (e) => {
    const tg = e.target as HTMLInputElement | HTMLSelectElement;
    const m = nodeOf(tg);
    if (!m) return;
    const { n, p } = m;
    if (p.t === 'bool') n.p[p.k] = (tg as HTMLInputElement).checked ? 1 : 0;
    else if (p.t === 'sel') n.p[p.k] = Number(tg.value);
    invalidate();
    commit();
  });
  el.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    const b = tg.closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.slot !== undefined) {
      const i = Number(b.dataset.slot);
      if (saveMode || !G.cues[i]) {
        saveCue(i);
        saveMode = false;
      } else recallCue(i);
      return render();
    }
    if (b.dataset.v !== undefined) {
      const m = nodeOf(b);
      if (!m) return;
      m.n.p[m.p.k] = Number(b.dataset.v);
      invalidate();
      commit();
      return render();
    }
    if (b.dataset.tog) {
      const k = b.dataset.tog;
      if (G.stage.includes(k)) G.stage = G.stage.filter((x) => x !== k);
      else if (G.stage.length < MAX_STAGE) G.stage = [...G.stage, k];
      else toast(t('stage.full', { n: MAX_STAGE }));
      commit();
      b.setAttribute('aria-pressed', String(G.stage.includes(k)));
      return;
    }
    if (b.dataset.del) {
      G.stage = G.stage.filter((x) => x !== b.dataset.del);
      commit();
      return render();
    }
    const act = b.dataset.act;
    if (act === 'x') return closeStage();
    if (act === 'fs') return toggleFullscreen();
    if (act === 'play') {
      S.playing = !S.playing;
      ui.updPlay();
      invalidate();
    } else if (act === 'save') saveMode = !saveMode;
    else if (act === 'edit') mode = mode === 'edit' ? 'play' : 'edit';
    else if (act === 'add') {
      mode = 'add';
      query = '';
    } else if (act === 'done') mode = 'play';
    else if (act === 'suggest') return suggest();
    render();
  });
}
