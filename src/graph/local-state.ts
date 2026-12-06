import type { Runtime } from '../core/types';

/** Modüle özel çalışma durumunu ilk kullanımda kurar ve tipli olarak döndürür. */
export function local<T extends object>(rt: Runtime, init: () => T): T {
  if (!rt.s.__ready) {
    Object.assign(rt.s, init());
    rt.s.__ready = true;
  }
  return rt.s as unknown as T;
}
