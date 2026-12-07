import { t } from '../core/i18n';
import { G, IDX, S, invalidate } from '../core/state';
import { defOf } from '../graph/defs';
import { removeWire } from '../graph/model';
import { commit, undo } from '../graph/history';
import { compById, setOpen, ungroup, upstream } from '../graph/comps';
import { nodeName } from './labels';
import { openPop, type PopItem } from './popover';
import { openPicker } from './picker';
import { renderPanel, select } from './panel';
import { deleteSelected, duplicate } from './actions';
import { startPick } from './comp-pick';
import { openHelp } from './help';
import { toast } from './toast';
import { compName, fit, toWorld } from './node-view';
import { updViewChip } from '../viewer/viewer';
import { tidyGraph } from './tidy';
import { openSearch } from './search';

/**
 * Bağlam menüleri: dokunmatikte uzun bas, farede sağ tık. Modül, bileşen, kablo ve boş alan için aynı
 * düzende (önce en sık iş, en sonda sil). Panelde ve kısayollarda olan işler burada da bir dokunuşla durur.
 */
const sheet = () => {
  if (innerWidth < 900) document.body.classList.add('sheet');
};

export function nodeMenu(id: string, x: number, y: number): void {
  const n = IDX.byId.get(id);
  if (!n) return;
  const d = defOf(n.type);
  const items: PopItem[] = [
    {
      ic: 'gear',
      label: t('ctx.settings'),
      act: () => {
        select(id);
        sheet();
      },
    },
  ];
  if (d.out && d.out !== 'num')
    items.push({
      ic: 'eye',
      label: t('ctx.view'),
      act: () => {
        select(id);
        S.viewMode = 'sel';
        updViewChip();
        renderPanel();
        invalidate();
      },
    });
  items.push(
    { ic: 'chain', label: t('ctx.chain'), act: () => openPicker({ mode: 'chain', src: id }) },
    { ic: 'copy', label: t('panel.dup'), act: () => duplicate(id) },
    { ic: 'box', label: t('comp.make'), act: () => startPick(upstream(id)) },
    { ic: 'help', label: t('helpui.btn'), act: () => openHelp(n.type) },
    { ic: 'trash', danger: true, label: t('panel.del'), act: () => deleteSelected(id) },
  );
  openPop(x, y, nodeName(n.type), items);
}

export function compMenu(cid: string, x: number, y: number): void {
  const c = compById(cid);
  if (!c) return;
  openPop(x, y, compName(c), [
    {
      ic: 'gear',
      label: t('ctx.settings'),
      act: () => {
        select(c.id);
        sheet();
      },
    },
    {
      ic: 'eye',
      label: t(c.open ? 'ctx.comp_close' : 'ctx.comp_open'),
      act: () => {
        setOpen(c, !c.open);
        commit();
        renderPanel();
      },
    },
    { ic: 'copy', label: t('panel.dup'), act: () => duplicate(c.id) },
    {
      ic: 'unbox',
      label: t('ctx.ungroup'),
      act: () => {
        ungroup(c.id);
        select(null);
        commit();
        toast(t('ctx.ungrouped'), t('common.undo'), undo);
      },
    },
    { ic: 'trash', danger: true, label: t('panel.del'), act: () => deleteSelected(c.id) },
  ]);
}

export function wireMenu(wi: number, x: number, y: number): void {
  const w = G.wires[wi];
  if (!w) return;
  const a = IDX.byId.get(w.a);
  const b = IDX.byId.get(w.b);
  if (!a || !b) return;
  const items: PopItem[] = [];
  if (w.k == null)
    items.push({
      ic: 'plus',
      label: t('ctx.insert'),
      act: () => openPicker({ mode: 'wire', src: w.a, dst: w.b, i: w.i ?? 0, pos: toWorld(x, y) }),
    });
  items.push(
    { ic: 'left', label: t('ctx.goto_src', { name: nodeName(a.type) }), act: () => select(a.id) },
    { ic: 'right', label: t('ctx.goto_dst', { name: nodeName(b.type) }), act: () => select(b.id) },
    {
      ic: 'cut',
      danger: true,
      label: t('ctx.unlink'),
      act: () => {
        removeWire(w);
        commit();
        renderPanel();
        toast(t('toast.unlinked'), t('common.undo'), undo);
      },
    },
  );
  openPop(x, y, `${nodeName(a.type)} → ${nodeName(b.type)}`, items);
}

export function emptyMenu(x: number, y: number): void {
  openPop(x, y, '', [
    { ic: 'plus', label: t('html.picker'), act: () => openPicker({ mode: 'free', pos: toWorld(x, y) }) },
    { ic: 'search', label: t('html.search_all'), act: () => openSearch() },
    { ic: 'tidy', label: t('html.tidy'), act: tidyGraph },
    { ic: 'fit', label: t('html.fit'), act: fit },
  ]);
}

/** Uzun basmayı titreşimle bildirir (destekleyen cihazda). */
export function buzz(): void {
  try {
    navigator.vibrate?.(12);
  } catch {
    /* titreşim yok */
  }
}
