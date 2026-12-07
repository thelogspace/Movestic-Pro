import { $, esc } from '../core/dom';
import { t } from '../core/i18n';
import { G, IDX, RT } from '../core/state';
import { compOf, createComp, MAX_COMP_NODES } from '../graph/comps';
import { commit, undo } from '../graph/history';
import { toast } from './toast';
import { select } from './panel';

/**
 * Bileşen için modül seçme kipi. Modüllere dokunmak seçer / bırakır (seçili modül ve onu besleyen zincir
 * hazır seçili gelir); üstteki çubuktan "Bileşen yap" ya da "Vazgeç". Fare ve dokunmatikte aynı çalışır.
 */
let picked: Set<string> | null = null;
let bar: HTMLElement | null = null;

export const picking = (): boolean => picked !== null;
export const pickedIds = (): string[] => [...(picked ?? [])];

function ensureBar(): HTMLElement {
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'cpbar';
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  $('#graph').appendChild(bar);
  // çubuktaki dokunuşlar grafiğe geçmesin
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  bar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (b?.dataset.cp === 'ok') finishPick();
    else if (b?.dataset.cp === 'x') endPick();
  });
  return bar;
}

function paint(): void {
  const set = picked;
  for (const [id, rt] of RT) {
    rt.el?.classList.toggle('pk', !!set?.has(id));
    rt.el?.classList.toggle('taken', !!set && !!compOf(id));
  }
  const b = ensureBar();
  b.hidden = !set;
  if (!set) return;
  b.innerHTML = `<span>${esc(t('comp.pick_n', { n: set.size }))}</span><button type="button" data-cp="x" class="sec">${esc(
    t('common.cancel'),
  )}</button><button type="button" data-cp="ok"${set.size ? '' : ' disabled'}>${esc(t('comp.make'))}</button>`;
}

/** Seçme kipini açar; seed hazır seçili modüllerdir. */
export function startPick(seed: string[] = []): void {
  select(null);
  picked = new Set(seed.filter((id) => IDX.byId.has(id) && !compOf(id)).slice(0, MAX_COMP_NODES));
  document.body.classList.add('cpick');
  paint();
  if (!seed.length) toast(t('comp.pick_hint'), null, null, 4500);
}

export function togglePick(id: string): void {
  if (!picked) return;
  if (compOf(id)) return toast(t('comp.taken'));
  if (picked.has(id)) picked.delete(id);
  else if (picked.size < MAX_COMP_NODES) picked.add(id);
  paint();
}

export function endPick(): void {
  picked = null;
  document.body.classList.remove('cpick');
  paint();
}

function finishPick(): void {
  const ids = pickedIds();
  endPick();
  const c = createComp(ids, t('comp.default', { n: G.comps.length + 1 }));
  if (!c) return;
  commit();
  select(c.id);
  toast(t('comp.made', { n: c.nodes.length }), t('common.undo'), undo, 5000);
}
