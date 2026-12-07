import { t } from '../core/i18n';
import { G, IDX } from '../core/state';
import { commit, undo } from '../graph/history';
import { compLay, drawWires, fit, lay, posNode } from './node-view';
import { toast } from './toast';
import { layout, type Unit } from './tidy-layout';

/**
 * Modülleri düzenle: grafiği soldan sağa akış sırasına dizer (katmanlı yerleşim). Her modül ya da bileşen bir
 * birimdir (bileşen üyeleri birlikte taşınır). Katman = kaynaktan en uzun yol; yalnız başka birimi besleyen
 * kaynaklar (LFO, ses …) beslediklerinin hemen soluna çekilir. Katman içi sıra, komşuların sırasına göre
 * (ağırlık merkezi) iki kez düzeltilir. Geri alınabilir; hareket kısa bir geçişle gösterilir.
 */
let anim = 0;

export function tidyGraph(): void {
  if (G.nodes.length < 2) return;
  const unitOf = new Map<string, string>();
  const units: Unit[] = [];
  const members = new Map<string, string[]>();
  for (const c of G.comps) {
    const ns = c.nodes.map((id) => IDX.byId.get(id)).filter((n) => !!n);
    if (!ns.length) continue;
    let w: number;
    let h: number;
    const x = Math.min(...ns.map((n) => n.x));
    const y = Math.min(...ns.map((n) => n.y));
    if (c.open) {
      w = Math.max(...ns.map((n) => n.x + lay(n.type).w)) - x;
      h = Math.max(...ns.map((n) => n.y + lay(n.type).h)) - y + 30;
    } else {
      const L = compLay(c);
      w = L.w;
      h = L.h;
    }
    const uid = 'c:' + c.id;
    units.push({ id: uid, w, h, x, y });
    members.set(uid, c.nodes);
    for (const id of c.nodes) unitOf.set(id, uid);
  }
  for (const n of G.nodes) {
    if (unitOf.has(n.id)) continue;
    const L = lay(n.type);
    units.push({ id: n.id, w: L.w, h: L.h, x: n.x, y: n.y });
    members.set(n.id, [n.id]);
    unitOf.set(n.id, n.id);
  }
  const edges = G.wires.map((w) => ({ a: unitOf.get(w.a) ?? w.a, b: unitOf.get(w.b) ?? w.b }));
  const to = layout(units, edges);
  // her üyenin başlangıç ve hedef konumu
  const moves: { id: string; fx: number; fy: number; tx: number; ty: number }[] = [];
  for (const u of units) {
    const p = to.get(u.id);
    if (!p) continue;
    const dx = p[0] - u.x;
    const dy = p[1] - u.y;
    for (const id of members.get(u.id) ?? []) {
      const n = IDX.byId.get(id);
      if (n) moves.push({ id, fx: n.x, fy: n.y, tx: n.x + dx, ty: n.y + dy });
    }
  }
  cancelAnimationFrame(anim);
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / 260);
    const e = 1 - (1 - k) ** 3;
    for (const m of moves) {
      const n = IDX.byId.get(m.id);
      if (!n) continue;
      n.x = Math.round(m.fx + (m.tx - m.fx) * e);
      n.y = Math.round(m.fy + (m.ty - m.fy) * e);
      posNode(n);
    }
    drawWires();
    if (k < 1) anim = requestAnimationFrame(step);
    else {
      commit();
      fit();
      toast(t('toast.tidied'), t('common.undo'), undo);
    }
  };
  step();
}
