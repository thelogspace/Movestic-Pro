/** localStorage; gizli sekmede ya da kotada sessizce başarısız olur. */
export const LS = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string): void {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* kota dolu ya da erişim yok: kayıt atlanır */
    }
  },
};

export const KEYS = {
  project: 'ilmek.v1',
  tips: 'ilmek.tips',
  lang: 'ilmek.lang',
  export: 'ilmek.export',
  outFit: 'ilmek.outfit',
  cueTime: 'ilmek.cuetime',
  tlOpen: 'ilmek.tlopen',
  comps: 'ilmek.comps',
} as const;
