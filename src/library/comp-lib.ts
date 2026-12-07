import { KEYS, LS } from '../core/storage';
import type { Comp } from '../core/types';
import { snapshot, validSnap, type CompSnap } from '../graph/comps';

/**
 * Kullanıcının kaydettiği bileşenler (yalnız bu cihazda, localStorage). Her kayıt konumdan bağımsız bir tariftir;
 * modül seçicinin "Bileşenler" sekmesinden istenen projeye yeniden eklenir.
 */
export interface LibComp {
  id: string;
  at: number;
  s: CompSnap;
}

export const MAX_LIB = 60;

export function libComps(): LibComp[] {
  try {
    const raw: unknown = JSON.parse(LS.get(KEYS.comps) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (x): x is LibComp =>
        !!x && typeof x === 'object' && typeof (x as LibComp).id === 'string' && validSnap((x as LibComp).s),
    );
  } catch {
    return [];
  }
}

function write(list: LibComp[]): boolean {
  const v = JSON.stringify(list);
  LS.set(KEYS.comps, v);
  return LS.get(KEYS.comps) === v; // kota dolduysa kayıt tutmaz
}

/** Bileşeni kütüphaneye ekler; aynı adlı kayıt varsa yerine yazar. En yeni başta. */
export function saveCompToLib(c: Comp): boolean {
  const s = snapshot(c);
  if (!s.nodes.length) return false;
  const list = libComps().filter((x) => x.s.name !== s.name || !s.name);
  list.unshift({ id: 'u' + Date.now().toString(36), at: Date.now(), s });
  return write(list.slice(0, MAX_LIB));
}

export function removeLibComp(id: string): void {
  write(libComps().filter((x) => x.id !== id));
}
