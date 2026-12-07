import type { CatKey, NodeDef } from '../core/types';

/**
 * Modül tanım tablosu. Bilerek bağımlılıksız: düğüm modülleri evaluate.ts'yi, evaluate.ts bu dosyayı içe aktarır;
 * tabloyu registry.ts doldurur (main.ts onu en başta yükler). Böylece içe aktarma döngüsü oluşmaz.
 */
export const T: Record<string, NodeDef> = {};

/** Kategori renkleri; sıra seçicideki sekme sırasıdır. */
export const CATS: Record<CatKey, { c: string }> = {
  src: { c: '#ff7a59' },
  txt: { c: '#ffb38a' },
  pt: { c: '#9be36b' },
  fx: { c: '#f4c542' },
  col: { c: '#c79bff' },
  mat: { c: '#d9b38c' },
  d3: { c: '#4fc1c9' },
  num: { c: '#e58fd0' },
  trk: { c: '#6fa8ff' },
  out: { c: '#ece2cf' },
};

export function defOf(type: string): NodeDef {
  const d = T[type];
  if (!d) throw new Error('unknown node type: ' + type);
  return d;
}
