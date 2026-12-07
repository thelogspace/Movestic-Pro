import { $, COARSE, esc } from '../core/dom';
import { getLang, t } from '../core/i18n';
import { IDX } from '../core/state';
import type { CatKey } from '../core/types';
import { CATS, T, defOf } from '../graph/defs';
import { catName, inputName, nodeDesc, nodeName } from './labels';
import { closePop } from './popover';
import { IC } from './icons';
import { openHelp } from './help';
import { createFrom, type PickCtx } from './actions';

let ctx: PickCtx | null = null;
let cat: 'all' | CatKey = 'all';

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
      const msg =
        c.mode === 'chain'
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
  ];
  $('#pktabs').innerHTML = tabs
    .map(([k, n]) => `<button type="button" data-cat="${k}" aria-pressed="${cat === k}">${esc(n)}</button>`)
    .join('');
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
    h += `<div class="tilew" style="--c:${CATS[d.cat].c}"><button class="tile" type="button" data-type="${k}"><span class="mono">${esc(d.ab)}</span><b>${esc(nodeName(k))}</b><small>${esc(nodeDesc(k))}</small>${d.isNew ? `<i class="new">${esc(t('picker.new'))}</i>` : ''}</button><button class="tilehelp ib sm" type="button" data-help="${k}" title="${esc(t('helpui.btn'))}" aria-label="${esc(`${t('helpui.btn')}: ${nodeName(k)}`)}">${IC.help}</button></div>`;
  }
  $('#pkgrid').innerHTML = h || `<p class="empty">${esc(t('picker.empty', { q }))}</p>`;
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
    }
  });
  $('#pk').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) return closePicker();
    const tg = e.target as HTMLElement;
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
