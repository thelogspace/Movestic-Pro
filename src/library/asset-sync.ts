import { G, IDX, RT, invalidate } from '../core/state';
import { ui } from '../core/bus';
import { defOf } from '../graph/defs';
import { ASSET_ID, loadAsset, storeAsset } from './assets';

/**
 * Proje açılınca / geri alınca / modül çoğaltılınca: dosya ayarında saklı özet olup dosyası henüz
 * yüklenmemiş modüllere dosya depodan okunup verilir.
 */
export function syncAssets(): void {
  for (const n of G.nodes) {
    const d = defOf(n.type);
    if (!d.onFile) continue;
    const rt = RT.get(n.id);
    if (!rt) continue;
    for (const q of d.ps) {
      if (q.t !== 'file') continue;
      const id = n.p[q.k];
      const key = 'asset:' + q.k;
      if (typeof id !== 'string' || !ASSET_ID.test(id) || rt.s[key] === id) continue;
      rt.s[key] = id;
      void loadAsset(id).then((f) => {
        const cur = IDX.byId.get(n.id);
        if (!f || !cur || RT.get(n.id) !== rt || rt.s[key] !== id) return;
        d.onFile?.(cur, rt, f);
        ui.renderPanel();
        invalidate();
      });
    }
  }
}

/** Açık projenin kullandığı dosyalar (depo temizlenirken korunur). */
export function projectAssets(): Set<string> {
  const s = new Set<string>();
  for (const n of G.nodes) for (const v of Object.values(n.p)) if (typeof v === 'string' && ASSET_ID.test(v)) s.add(v);
  return s;
}

/** Panelden seçilen dosyayı saklar ve özetini modüle yazar; bitince `done` çağrılır. */
export function keepFile(nodeId: string, k: string, f: File, done: () => void): void {
  void storeAsset(f, projectAssets()).then((id) => {
    const n = IDX.byId.get(nodeId);
    const rt = RT.get(nodeId);
    if (id && n && rt) {
      n.p[k] = id;
      rt.s['asset:' + k] = id;
    }
    done();
  });
}
