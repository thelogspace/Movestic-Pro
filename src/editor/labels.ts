import { has, t, tl } from '../core/i18n';
import type { CatKey } from '../core/types';

/** Modül/ayar etiketleri: önce modüle özel anahtar, yoksa paylaşılan (kamera vb.). */
const pk = (type: string, k: string) => (has(`nodes.${type}.p.${k}`) ? `nodes.${type}.p.${k}` : `shared.p.${k}`);
const ok = (type: string, k: string) => (has(`nodes.${type}.o.${k}`) ? `nodes.${type}.o.${k}` : `shared.o.${k}`);

export const nodeName = (type: string): string => t(`nodes.${type}.name`);
export const nodeDesc = (type: string): string => t(`nodes.${type}.desc`);
export const paramName = (type: string, k: string): string => t(pk(type, k));
export const paramHelp = (type: string, k: string): string | null => {
  const key = `nodes.${type}.h.${k}`;
  return has(key) ? t(key) : has(`shared.h.${k}`) ? t(`shared.h.${k}`) : null;
};
export const options = (type: string, k: string): string[] => tl(ok(type, k));
export const inputName = (type: string, i: number): string => tl(`nodes.${type}.in`)[i] ?? '';
export const groupName = (k: string): string => t(`groups.${k}`);
export const catName = (c: CatKey): string => t(`cats.${c}`);
export const portName = (p: string): string => t(`ports.${p}`);
