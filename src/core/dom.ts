/** Seçiciyle eleman bulur; yoksa açık bir hata verir (sessiz null yerine). */
export function $<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Element not found: ${sel}`);
  return el;
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ESC[c] ?? c);

/** null/undefined olmayan değeri garanti eder. */
export function must<T>(v: T | null | undefined, what: string): T {
  if (v === null || v === undefined) throw new Error(`Missing: ${what}`);
  return v;
}

export const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
export const isMobile = (): boolean => innerWidth < 900;
/** Yatay telefon: ayar sayfası alttan değil sağdan açılır (CSS'teki medya sorgusuyla aynı koşul). */
export const sideSheet = (): boolean => isMobile() && innerWidth > innerHeight && innerHeight <= 560;
/** Sağdan açılan sayfanın genişliği (CSS: min(380px, 52vw)). */
export const sideSheetW = (): number => Math.min(380, innerWidth * 0.52);
