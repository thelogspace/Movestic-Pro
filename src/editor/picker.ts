import { $, COARSE, esc } from '../core/dom';
import { getLang, t } from '../core/i18n';
import { IDX } from '../core/state';
import type { CatKey } from '../core/types';
import { CATS, T, defOf } from '../graph/defs';
import { catName, inputName, nodeDesc, nodeName } from './labels';
import { closePop } from './popover';
import { IC } from './icons';
import { openHelp } from './help';
import { createFrom, insertComp, type PickCtx } from './actions';
import { COMP_C } from './node-view';
import { BUILTIN_COMPS } from '../library/comp-builtin';
import { libComps, removeLibComp } from '../library/comp-lib';
import { toast } from './toast';
import { NODE_THUMBS } from './node-thumbs';
import { emptyBtn, emptyCard } from './empty';
import { openSearch } from './search';
import { ui } from '../core/bus';

let ctx: PickCtx | null = null;
let cat: 'all' | 'comp' | CatKey = 'all';

export function openPicker(c?: PickCtx): void {
  closePop();
  ctx = c ?? { mode: 'free' };
  cat = 'all';
  $<HTMLInputElement>('#pkq').value = '';
  renderPicker();
  $('#pk').hidden = false;
  if (!COARSE) setTimeout(() => $<HTMLInputElement>('#pkq').focus(), 20);
}

export function closePicker(): void {
  $('#pk').hidden = true;
  ctx = null;
}
export const pickerOpen = (): boolean => !$('#pk').hidden;

/** Bağlam (kaynak/hedef) ile uyumlu modüller. */
function compatible(type: string): boolean {
  const c = ctx;
  if (!c || c.mode === 'free') return true;
  const d = defOf(type);
  if (c.mode === 'wire') {
    const s = IDX.byId.get(c.src);
    const tp = s && defOf(s.type).out;
    return !!tp && d.out === tp && d.ins.some((i) => i.t === tp);
  }
  if (c.mode === 'to') {
    const dn = IDX.byId.get(c.dst);
    return !!dn && d.out === defOf(dn.type).ins[c.i]?.t;
  }
  const s = IDX.byId.get(c.src);
  if (!s) return true;
  const so = defOf(s.type).out;
  if (so === 'num') return d.ps.some((p) => p.t === 'num') || d.ins.some((i) => i.t === 'num');
  return d.ins.some((i) => i.t === so);
}

function renderPicker(): void {
  const lang = getLang();
  const q = $<HTMLInputElement>('#pkq').value.trim().toLocaleLowerCase(lang);
  const c = ctx;
  let head = '';
  if (c && c.mode !== 'free') {
    const ref = IDX.byId.get('src' in c ? c.src : c.dst);
    if (ref) {
      const nm = `<b>${esc(nodeName(ref.type))}</b> <small>${esc(ref.id)}</small>`;
      const dstN = c.mode === 'wire' ? IDX.byId.get(c.dst) : undefined;
      const msg =
        c.mode === 'wire'
          ? t('picker.wire', { a: nm, b: `<b>${esc(nodeName(dstN?.type ?? ''))}</b>` })
          : c.mode === 'chain'
            ? t('picker.chain', { name: nm })
            : c.mode === 'from'
              ? t('picker.from', { name: nm })
              : t('picker.to', { name: nm, input: esc(inputName(ref.type, c.i)) });
      head = `<span>${msg}</span><button class="chip" type="button" data-free>${esc(t('picker.free'))}</button>`;
    }
  }
  const cx = $('#pkctx');
  cx.innerHTML = head;
  cx.hidden = !head;
  const tabs: [string, string][] = [
    ['all', t('picker.all')],
    ...(Object.keys(CATS) as CatKey[]).map((k): [string, string] => [k, catName(k)]),
    ['comp', t('picker.comps')],
  ];
  $('#pktabs').innerHTML = tabs
    .map(([k, n]) => `<button type="button" data-cat="${k}" aria-pressed="${cat === k}">${esc(n)}</button>`)
    .join('');
  if (cat === 'comp') {
    $('#pkgrid').innerHTML = compsHTML(q, lang);
    return;
  }
  const order = Object.keys(CATS);
  const list = Object.keys(T)
    .filter((k) => {
      const d = T[k];
      if (!d || !compatible(k) || (cat !== 'all' && d.cat !== cat)) return false;
      return !q || (nodeName(k) + ' ' + nodeDesc(k) + ' ' + k).toLocaleLowerCase(lang).includes(q);
    })
    .sort((a, b) => order.indexOf(defOf(a).cat) - order.indexOf(defOf(b).cat));
  let h = '';
  let last = '';
  const grouped = cat === 'all' && !q;
  for (const k of list) {
    const d = defOf(k);
    if (grouped && d.cat !== last) {
      last = d.cat;
      h += `<div class="pkcat">${esc(catName(d.cat))}</div>`;
    }
    // "?" ayrı düğme (düğme içinde düğme olmaz): modülü eklemeden önce ne işe yaradığını okumak için
    h += `<div class="tilew" style="--c:${CATS[d.cat].c}"><button class="tile" type="button" data-type="${k}">${thumbHTML(k, d.ab)}<b>${esc(nodeName(k))}</b><small>${esc(nodeDesc(k))}</small>${d.isNew ? `<i class="new">${esc(t('picker.new'))}</i>` : ''}</button><button class="tilehelp ib sm" type="button" data-help="${k}" title="${esc(t('helpui.btn'))}" aria-label="${esc(`${t('helpui.btn')}: ${nodeName(k)}`)}">${IC.help}</button></div>`;
  }
  $('#pkgrid').innerHTML =
    h ||
    `<div class="pkfull">${emptyCard(t('picker.empty', { q }), t('picker.empty_sub'), emptyBtn(`data-sall="${esc(q)}"`, t('picker.search_all'), true))}</div>`;
}

/** Modülün küçük görseli (yoksa kısaltması): ismi bilmeden görüntüsünden seçilir. */
function thumbHTML(k: string, ab: string): string {
  const img = NODE_THUMBS[k];
  return img
    ? `<span class="tth" style="background-image:url(${img})"><span class="mono">${esc(ab)}</span></span>`
    : `<span class="tth none"><span class="mono">${esc(ab)}</span></span>`;
}

/** "Bileşenler" sekmesi: hazır bileşenler ve bu cihazda kaydedilenler (silinebilir). */
function compsHTML(q: string, lang: string): string {
  const hit = (s: string) => !q || s.toLocaleLowerCase(lang).includes(q);
  const tile = (attr: string, name: string, desc: string, del = '') =>
    `<div class="tilew" style="--c:${COMP_C}"><button class="tile" type="button" ${attr}><span class="mono">Bl</span><b>${esc(name)}</b><small>${esc(desc)}</small></button>${del}</div>`;
  let h = `<p class="pkhint">${esc(t('comp.picker_hint'))}</p><div class="pkcat">${esc(t('comp.builtin'))}</div>`;
  for (const b of BUILTIN_COMPS) {
    const name = t(`comp.bi.${b.key}.name`);
    const desc = t(`comp.bi.${b.key}.desc`);
    if (hit(name + ' ' + desc)) h += tile(`data-bcomp="${b.key}"`, name, desc);
  }
  h += `<div class="pkcat">${esc(t('comp.mine'))}</div>`;
  const mine = libComps().filter((x) => hit(x.s.name));
  if (!mine.length)
    h += `<div class="pkfull">${emptyCard(t('comp.lib_empty_title'), t('comp.lib_empty'), emptyBtn('data-tut="p_bilesen"', t('empty.how')))}</div>`;
  for (const x of mine)
    h += tile(
      `data-ucomp="${esc(x.id)}"`,
      x.s.name || t('comp.unnamed'),
      t('comp.count', { n: x.s.nodes.length }),
      `<button class="tilehelp ib sm" type="button" data-ucdel="${esc(x.id)}" title="${esc(t('comp.lib_del'))}" aria-label="${esc(`${t('comp.lib_del')}: ${x.s.name}`)}">${IC.trash}</button>`,
    );
  return h;
}

function pickComp(el: HTMLElement): void {
  const c = ctx ?? { mode: 'free' as const };
  const b = BUILTIN_COMPS.find((x) => x.key === el.dataset.bcomp);
  const u = libComps().find((x) => x.id === el.dataset.ucomp);
  const snap = b ? { ...b.s, name: t(`comp.bi.${b.key}.name`) } : u?.s;
  closePicker();
  if (snap) insertComp(snap, c);
}

function pick(type: string): void {
  const c = ctx ?? { mode: 'free' as const };
  closePicker();
  createFrom(type, c);
}

export function initPicker(): void {
  $('#pkq').addEventListener('input', renderPicker);
  $('#pkq').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const tile = $('#pkgrid').querySelector<HTMLElement>('.tile');
      if (tile?.dataset.type) pick(tile.dataset.type);
      else if (tile) pickComp(tile);
    }
  });
  $('#pk').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) return closePicker();
    const tg = e.target as HTMLElement;
    const del = tg.closest<HTMLElement>('[data-ucdel]');
    if (del) {
      const x = libComps().find((y) => y.id === del.dataset.ucdel);
      removeLibComp(del.dataset.ucdel ?? '');
      if (x) toast(t('comp.lib_deleted', { name: x.s.name || t('comp.unnamed') }));
      return renderPicker();
    }
    const tu = tg.closest<HTMLElement>('[data-tut]');
    if (tu?.dataset.tut) {
      closePicker();
      return ui.startTut(tu.dataset.tut);
    }
    const sa = tg.closest<HTMLElement>('[data-sall]');
    if (sa) {
      closePicker();
      return openSearch(sa.dataset.sall ?? '');
    }
    const ct = tg.closest<HTMLElement>('[data-bcomp],[data-ucomp]');
    if (ct) return pickComp(ct);
    const hb = tg.closest<HTMLElement>('[data-help]');
    if (hb?.dataset.help) return openHelp(hb.dataset.help);
    const tile = tg.closest<HTMLElement>('[data-type]');
    if (tile?.dataset.type) return pick(tile.dataset.type);
    const c = tg.closest<HTMLElement>('[data-cat]');
    if (c) {
      cat = (c.dataset.cat ?? 'all') as typeof cat;
      renderPicker();
      return;
    }
    if (tg.closest('[data-free]')) {
      ctx = { mode: 'free', pos: ctx?.pos };
      renderPicker();
      return;
    }
    if (tg.closest('#pkx')) closePicker();
  });
}
